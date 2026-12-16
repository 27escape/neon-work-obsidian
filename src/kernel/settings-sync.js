/* ---- Settings changed on another device (1.11) -------------------------------------------------------------------
 * Each module's settings file (data.json in the plugin's folder, or in the module's subfolder) syncs with the vault.
 * A device that still has the old settings in memory used to write them back on its next save, undoing what another
 * device had changed (a tablet's layout, say, undone by the desktop saving its time log). Now:
 *  - before a save, the file is read; if it changed since this device last read or wrote it, the two are merged
 *    setting by setting (nested objects too): what this device changed wins, the rest comes from the file;
 *  - every 30 s, when Obsidian's window comes back into focus, and when Obsidian reports the main settings file
 *    changed, each module's file is checked the same way and the other device's changes are taken into memory; the
 *    module is then told (onExternalSettingsChange), so the Dashboard redraws its layout and look.
 * Pure merge (tested); the file work goes through Obsidian's adapter. */

const settingsClone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const settingsSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const settingsIsObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

/** A three-way merge (pure): base (what this device last read or wrote), ours (in memory now), theirs (the file).
 *  Where ours differs from base, ours wins; else theirs. Plain objects are merged key by key; arrays and values whole. */
function settingsMerge(base, ours, theirs) {
  if (settingsSame(ours, base)) return settingsClone(theirs);
  if (settingsSame(theirs, base) || settingsSame(theirs, ours)) return settingsClone(ours);
  if (!settingsIsObj(base) || !settingsIsObj(ours) || !settingsIsObj(theirs)) return settingsClone(ours);
  const out = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)])) {
    const v = settingsMerge(base[k], ours[k], theirs[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}
/** Make target's keys and values those of source, keeping the same object (modules hold on to their settings). */
function settingsAssign(target, source) {
  for (const k of Object.keys(target)) if (!(k in source)) delete target[k];
  Object.assign(target, source);
  return target;
}

/** One module's settings file: what this device last read or wrote, to tell another device's change from its own. */
class SettingsSync {
  constructor(adapter, file) {
    this.adapter = adapter;
    this.file = file;
    this.base = undefined;
    this.mtime = 0;
  }
  async disk() {
    try {
      if (!(await this.adapter.exists(this.file))) return { data: undefined, mtime: 0 };
      const st = await this.adapter.stat(this.file);
      return { data: JSON.parse(await this.adapter.read(this.file)), mtime: (st && st.mtime) || 0 };
    } catch (e) {
      return null; // half-written by a sync, say: try again next time
    }
  }
  loaded(data) {
    this.base = settingsClone(data);
    this.adapter.stat(this.file).then((st) => (this.mtime = (st && st.mtime) || 0), () => {});
    return data;
  }
  /** Before writing data: merge in another device's changes (data is changed in place). */
  async beforeSave(data) {
    if (this.base !== undefined && settingsIsObj(data)) {
      const d = await this.disk();
      if (d && d.data !== undefined && !settingsSame(d.data, this.base)) settingsAssign(data, settingsMerge(this.base, data, d.data));
    }
    this.base = settingsClone(data);
    return data;
  }
  async afterSave() {
    try {
      const st = await this.adapter.stat(this.file);
      this.mtime = (st && st.mtime) || 0;
    } catch (e) {
      /* checked again later */
    }
  }
  /** The file changed on another device? Take its changes into settings (in place). Returns true when it did. */
  async check(settings) {
    if (this.base === undefined || !settingsIsObj(settings)) return false;
    let st = null;
    try {
      st = await this.adapter.stat(this.file);
    } catch (e) {
      return false;
    }
    if (!st || st.mtime === this.mtime) return false;
    const d = await this.disk();
    if (!d || d.data === undefined) return false;
    this.mtime = d.mtime;
    if (settingsSame(d.data, this.base)) return false;
    settingsAssign(settings, settingsMerge(this.base, settings, d.data));
    this.base = settingsClone(d.data); // unsaved changes of ours still differ from it, so they win on our next save
    return true;
  }
}

Object.assign(NeonMother.prototype, {
  /** Wrap a module's loadData / saveData so its settings file is merged, not overwritten (called before it loads). */
  hookSettingsSync(child, dir) {
    const sync = new SettingsSync(this.app.vault.adapter, normalizePath(`${dir}/data.json`));
    child.neonSettingsSync = sync;
    const load = child.loadData.bind(child);
    const save = child.saveData.bind(child);
    child.loadData = async () => sync.loaded(await load());
    child.saveData = async (data) => {
      await sync.beforeSave(data);
      const r = await save(data);
      await sync.afterSave();
      return r;
    };
  },
  /** Check every running module's settings file for another device's changes. */
  async checkSettings() {
    if (this.checking) return;
    this.checking = true;
    try {
      for (const [id, child] of this.modules) {
        const sync = child.neonSettingsSync;
        if (!sync || !child.settings) continue;
        if (await sync.check(child.settings)) {
          console.info(`${appName()}: settings for ${SECTION_LABEL[id] || id} changed on another device: taken in`);
          try {
            if (child.onExternalSettingsChange) await child.onExternalSettingsChange();
          } catch (e) {
            console.error(`${appName()}: ${id} settings reload`, e);
          }
          this.redrawSettings(); // an open Settings page shows the new values
        }
      }
    } finally {
      this.checking = false;
    }
  },
  /** Obsidian: the main settings file (the Dashboard's) changed outside this device. */
  onExternalSettingsChange() {
    return this.checkSettings();
  },
  watchSettings() {
    this.registerInterval(window.setInterval(() => this.checkSettings(), 30 * 1000));
    this.registerDomEvent(window, 'focus', () => this.checkSettings());
  },
});
