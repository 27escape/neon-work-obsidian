/* ---- Per device (1.11): the dashboard's layout and the look (palette, pattern) ------------------------------------
 * Each can be set for a device type (desktop, tablet, phone: synced with the vault, so every phone shares the phone
 * one) or for this device only (kept on the device, not synced: for someone with two phones set up differently).
 * Which one applies: this device's own, if it has one; else its type's; else the desktop's (a type not set up yet
 * looks like the desktop, as before 1.11). Changing it on a tablet or phone gives that type its own copy the first
 * time. Settings: theme / pattern and dashRows / dashHidden are the desktop's (as before), lookByKind and dashByKind
 * hold the tablet's and phone's; this device's are in Obsidian's per-device storage (neon-work-look, neon-work-layout).
 * Light or dark is Obsidian's own Base colour scheme: "Adapt to system" lets each device follow its own system. */

const DEVICE_KINDS = ['desktop', 'tablet', 'phone'];
const DEVICE_PLURAL = { desktop: 'desktops', tablet: 'tablets', phone: 'phones' };
/** This device's type, from Obsidian's platform (decided at start-up). */
const deviceKind = (m = NEON_MOBILE) => (m.phone ? 'phone' : m.tablet ? 'tablet' : 'desktop');

/**
 * Which setting applies (pure): local (this device's, or null), byKind ({ tablet, phone }), base (the desktop's).
 * → { value, from: 'device' | 'kind' | 'desktop' } — 'kind' is the type's own (the desktop's own, on a desktop);
 * 'desktop' means a tablet or phone borrowing the desktop's.
 */
function devicePick(base, byKind, local, kind) {
  if (local != null) return { value: local, from: 'device' };
  if (kind === 'desktop') return { value: base, from: 'kind' };
  if (byKind && byKind[kind] != null) return { value: byKind[kind], from: 'kind' };
  return { value: base, from: 'desktop' };
}

const lookClean = (l) => {
  if (!l || typeof l !== 'object') return null;
  const theme = OLD_THEMES[l.theme] || l.theme;
  const pattern = OLD_PATTERNS[l.pattern] || l.pattern;
  return { theme: THEMES.includes(theme) ? theme : 'harbour', pattern: pattern === 'auto' || PATTERNS.includes(pattern) ? pattern : 'auto' };
};

Object.assign(NeonDeck.prototype, {
  deviceKind() {
    return deviceKind();
  },
  devLocal(key) {
    try {
      const v = this.app.loadLocalStorage && this.app.loadLocalStorage(`neon-work-${key}`);
      return v && typeof v === 'object' ? v : null;
    } catch (e) {
      return null;
    }
  },
  setDevLocal(key, value) {
    try {
      if (this.app.saveLocalStorage) this.app.saveLocalStorage(`neon-work-${key}`, value == null ? null : value);
    } catch (e) {
      /* not kept on this device: fine */
    }
  },

  /** Another device changed these settings and they are now in memory (src/kernel/settings-sync.js): show them. */
  async onExternalSettingsChange() {
    setIgnoredTags(this.settings.excludeTags);
    this._ex = null;
    await this.afterLookChange();
    this.app.workspace.trigger('neon-deck:slots-changed'); // the dashboards lay their cards out again
  },

  /* the look ------------------------------------------------------------------------------------------------------ */
  lookPick() {
    const s = this.settings;
    return devicePick({ theme: s.theme, pattern: s.pattern }, s.lookByKind, lookClean(this.devLocal('look')), this.deviceKind());
  },
  /** The palette and pattern this device shows: { theme, pattern }. */
  look() {
    return this.lookPick().value;
  },
  /** Change the look where it applies: this device's own, this type's (made the first time), or the desktop's. */
  async writeLook(patch) {
    const s = this.settings;
    const pick = this.lookPick();
    const next = { ...pick.value, ...patch };
    if (pick.from === 'device') this.setDevLocal('look', next);
    else if (this.deviceKind() === 'desktop') Object.assign(s, patch);
    else s.lookByKind = { ...(s.lookByKind || {}), [this.deviceKind()]: next };
    await this.saveSettings();
  },
  /** This device only: on keeps a copy of the look on this device; off goes back to the device type's. */
  async setLookDeviceOnly(on) {
    this.setDevLocal('look', on ? this.look() : null);
    await this.afterLookChange();
  },
  /** A tablet or phone goes back to the desktop's look. */
  async useDesktopLook() {
    const s = this.settings;
    s.lookByKind = { ...(s.lookByKind || {}), [this.deviceKind()]: null };
    await this.saveSettings();
    await this.afterLookChange();
  },
  async afterLookChange() {
    this.applyLook();
    this.app.workspace.trigger('css-change');
    this.emitLook();
  },

  /* the dashboard's layout ------------------------------------------------------------------------------------------ */
  /** A tablet held upright (its portrait layout); false on other devices. */
  tabletPortrait() {
    return this.deviceKind() === 'tablet' && window.innerHeight > window.innerWidth;
  },
  layoutPick() {
    if (this.deviceKind() === 'tablet') return this.tabletPick();
    const s = this.settings;
    const local = this.devLocal('layout');
    const kinds = s.dashByKind || {};
    const own = (x) => (x && Array.isArray(x.rows) ? x.rows : null);
    return devicePick(null, { tablet: own(kinds.tablet), phone: own(kinds.phone) }, local && own(local), this.deviceKind());
  },
  /** Save rows where they apply: this device, this type (made the first time), or the desktop's (dash-edit.js). */
  /** A tablet: a layout for each orientation. One not set up yet takes a copy of the other, kept from then on; with
   *  neither, the desktop's (in portrait with rows of 3 or 4 cut into rows of 2, dash-edit.js). */
  tabletPick() {
    const s = this.settings;
    const portrait = this.tabletPortrait();
    const field = portrait ? 'portrait' : 'rows';
    const local = this.devLocal('layout');
    const mine = dashTabletSlot(local, portrait);
    if (local && mine) {
      if (mine.copied) this.setDevLocal('layout', JSON.parse(JSON.stringify({ ...local, [field]: mine.rows })));
      return { value: mine.rows, from: 'device', portrait };
    }
    const entry = (s.dashByKind || {}).tablet;
    const type = dashTabletSlot(entry, portrait);
    if (type) {
      if (type.copied) {
        s.dashByKind = { ...s.dashByKind, tablet: JSON.parse(JSON.stringify({ ...entry, [field]: type.rows })) };
        this.saveSettings().catch((e) => console.error(`${appName()} – Dashboard: layout`, e));
      }
      return { value: type.rows, from: 'kind', portrait };
    }
    return { value: null, from: 'desktop', portrait };
  },
  /** This device only: on keeps what is shown on this device (a tablet: both orientations, as they are now —
   *  other: what the other orientation shows); off goes back to the device type's. */
  setLayoutDeviceOnly(on, rows, other = null) {
    const portrait = this.tabletPortrait();
    const field = portrait ? 'portrait' : 'rows';
    const keep = { [field]: rows };
    if (this.deviceKind() === 'tablet' && other) keep[portrait ? 'rows' : 'portrait'] = other;
    this.setDevLocal('layout', on ? JSON.parse(JSON.stringify(keep)) : null);
  },
  /** A tablet or phone goes back to the desktop's layout (a tablet: both orientations). */
  async useDesktopLayout() {
    this.settings.dashByKind = { ...(this.settings.dashByKind || {}), [this.deviceKind()]: null };
    await this.saveSettings();
  },
  /** other (a tablet): what the other orientation shows now. A tablet's first layout keeps it, so changing one
   *  orientation leaves the other as it was (bug in 1.11.0-beta: the other then copied the changed one). */
  async writeLayout(rows, desktopSave, other = null) {
    const s = this.settings;
    const pick = this.layoutPick();
    if (this.deviceKind() === 'tablet') {
      const field = pick.portrait ? 'portrait' : 'rows';
      const otherField = pick.portrait ? 'rows' : 'portrait';
      const fill = (entry) => {
        const next = { ...(entry || {}), [field]: rows };
        if (!Array.isArray(next[otherField]) && other) next[otherField] = other;
        return JSON.parse(JSON.stringify(next)); // two orientations, two copies
      };
      if (pick.from === 'device') this.setDevLocal('layout', fill(this.devLocal('layout')));
      else {
        s.dashByKind = { ...(s.dashByKind || {}), tablet: fill((s.dashByKind || {}).tablet) };
        await this.saveSettings();
      }
      return;
    }
    if (pick.from === 'device') this.setDevLocal('layout', { rows });
    else if (this.deviceKind() === 'desktop') return desktopSave(rows);
    else {
      s.dashByKind = { ...(s.dashByKind || {}), [this.deviceKind()]: { rows } };
      await this.saveSettings();
    }
  },
});
