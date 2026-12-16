/* ---- fork: one settings tab, drawn by Obsidian from definitions -----------------------------------------------------
 * The plugin has a single tab in Settings. getSettingDefinitions() returns a short main page (read-only, base folder,
 * Detect) and a page per module under Sections; Obsidian draws them and searches them. A module that has converted
 * gives settingItems() (local keys; settings-defs.js prefixes them with the module id and routes the values back). */
const SECTION_LABEL = { 'neon-deck': 'Dashboard', 'neon-tasks': 'Tasks', 'neon-tickets': 'Projects', 'neon-research': 'Research', 'neon-time': 'Time', 'neon-write': 'Theme', 'neon-people': 'People' };
/** One short sentence for each section's Use row. */
const SECTION_USE = {
  'neon-deck': 'The home page: cards, shortcuts and the look of everything.',
  'neon-tasks': 'Your tasks from across the vault, by day, project and tag.',
  'neon-tickets': 'Projects, planning boards, calendars and timelines.',
  'neon-research': 'Research notes, sources and the sections you keep for them.',
  'neon-time': 'Time recording and timesheets from your notes.',
  'neon-write': 'The theme in your notes: fonts, tables, dividers and the pattern.',
  'neon-people': 'Who is due for contact, dates coming up, and the People tab.',
};
const SECTION_HELP = { 'neon-deck': 'dashboard', 'neon-tasks': 'tasks', 'neon-tickets': 'projects', 'neon-research': 'research', 'neon-time': 'time', 'neon-write': 'theme', 'neon-people': 'people' };

class NeonModulesTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
    // Obsidian finds a plugin's settings by the plugin's own id
    this.id = plugin.manifest.id;
    this.name = plugin.manifest.name;
  }
  getSettingDefinitions() {
    const p = this.plugin;
    return [
      { name: 'Read-only', desc: 'Only reads your vault; features that would write show a notice instead.', control: { type: 'toggle', key: 'kernel.readOnly' } },
      { name: 'Base folder', desc: 'Where the plugin keeps its own notes when a location is empty; empty means the vault root.', control: { type: 'folder', key: 'kernel.baseFolder' } },
      { name: 'Detect settings from my vault', desc: 'Fills in folders, tags and templates from your notes; your notes are not changed.', action: () => new DetectModal(p, () => this.update()).open() },
      { type: 'group', heading: 'Sections', items: NEON_MODULES.map((m) => this.sectionPage(m)) },
      { type: 'group', heading: 'Start-up', items: [this.startupPage()] },
      { name: 'Version', render: (s) => versionLine(s.infoEl, p.manifest.name) },
    ];
  }
  /** Why a module that is switched on is not running; '' when it runs (or is off). One short sentence, no full stop. */
  notRunning(id) {
    const p = this.plugin;
    if (!p.isOn(id)) return '';
    if (p.safeMode()) return 'Not running: safe mode is on';
    const why = p.failed && p.failed.get(id);
    if (why) return `Not running: ${String(why).replace(/\s+/g, ' ').replace(/[.!?]+$/, '').slice(0, 90)}`;
    if (!p.modules.has(id)) return 'Not running: it did not start';
    return '';
  }
  /** The Sections list entry's value: Off, Safe mode, Not running, or nothing while it runs. */
  sectionState(id) {
    const p = this.plugin;
    if (!p.isOn(id)) return 'Off';
    if (p.safeMode()) return 'Safe mode';
    return this.notRunning(id) ? 'Not running' : '';
  }
  /** The page of one module: its switch, its settings, its help. */
  sectionPage(m) {
    const p = this.plugin;
    if (m.id === 'neon-write') return this.themePage(m);
    const label = SECTION_LABEL[m.id] || m.name;
    const on = p.isOn(m.id);
    const child = p.modules.get(m.id);
    const items = [{ name: `Use ${label}`, desc: (on && this.notRunning(m.id) ? `${this.notRunning(m.id)}.` : '') || SECTION_USE[m.id] || m.desc, control: { type: 'toggle', key: `kernel.on.${m.id}` } }];
    // a module sets its settings in onload(): until then it has no items
    if (on && child && child.settings) {
      const own = typeof child.settingItems === 'function' ? child.settingItems() : null;
      if (own && own.length) items.push(...settingsPrefix(own, m.id));
    }
    const topic = (child && child.helpTopic) || SECTION_HELP[m.id];
    if (topic) items.push({ name: `Help for ${label}`, action: () => new HelpModal(p.app, topic).open() });
    return {
      type: 'page',
      name: label,
      displayValue: () => this.sectionState(m.id),
      status: () => (this.sectionState(m.id) && p.isOn(m.id) ? 'warning' : null),
      visible: () => !(NEON_MOBILE.on && DESKTOP_ONLY_MODULES.has(m.id)),
      items,
    };
  }
  /**
   * The Theme page takes items from two modules, each prefixed by its own id: the Dashboard's palette and pattern
   * (while the Dashboard runs) and, under In notes, the Use switch and Write's items (desktop only, while Write runs).
   * The page shows on every device: palettes are set per device kind.
   */
  themePage(m) {
    const p = this.plugin;
    const label = SECTION_LABEL[m.id] || m.name;
    const loaded = (c) => (c && c.settings ? c : null); // a module has no items until its onload() has set its settings
    const deck = p.isOn('neon-deck') ? loaded(p.modules.get('neon-deck')) : null;
    const write = p.isOn(m.id) ? loaded(p.modules.get(m.id)) : null;
    const deckOn = p.isOn('neon-deck');
    const items = [];
    if (deck && typeof deck.themeItems === 'function') items.push({ type: 'group', heading: 'Palette and pattern', items: settingsPrefix(deck.themeItems(), 'neon-deck') });
    else if (!deckOn) items.push({ name: 'Palette and pattern', desc: 'These need the Dashboard: turn it on under Sections.' });
    const why = NEON_MOBILE.on && DESKTOP_ONLY_MODULES.has(m.id) ? 'Desktop only.' : p.isOn(m.id) && this.notRunning(m.id) ? `${this.notRunning(m.id)}.` : '';
    const notes = [{ name: 'Use theme in notes', desc: why || SECTION_USE[m.id], control: { type: 'toggle', key: `kernel.on.${m.id}` } }];
    if (write && typeof write.settingItems === 'function') notes.push(...settingsPrefix(write.settingItems(), m.id));
    items.push({ type: 'group', heading: 'In notes', visible: () => !(NEON_MOBILE.on && DESKTOP_ONLY_MODULES.has(m.id)), items: notes });
    items.push({ name: `Help for ${label}`, action: () => new HelpModal(p.app, SECTION_HELP[m.id]).open() });
    return { type: 'page', name: label, displayValue: () => '', items };
  }
  startupPage() {
    const p = this.plugin;
    const clear = (key) => (setting) => setting.addButton((b) => b.setButtonText('Clear').onClick(() => (p.setLocal(key, null), this.update())));
    return {
      type: 'page',
      name: 'Start-up and safe mode',
      items: [
        { name: 'Safe mode on this device', desc: 'Starts with every module off, on this device only.', control: { type: 'toggle', key: 'kernel.safeMode' } },
        { name: 'Last unfinished start', visible: () => !!p.local('stoppedAt'), render: (s) => (s.setName('Last unfinished start stopped during').setDesc(p.local('stoppedAt') || ''), clear('stoppedAt')(s)) },
        { name: 'Last start-up', render: (s) => s.setName('Last start-up on this device').setDesc(p.local('timing') || 'Not recorded yet.') },
        { name: 'Last start-up error', visible: () => !!p.local('error'), render: (s) => (s.setName('Last start-up error on this device').setDesc(p.local('error') || ''), clear('error')(s)) },
      ],
    };
  }
  getControlValue(key) {
    const p = this.plugin;
    const r = settingsRoute(key);
    if (!r) return undefined;
    if (r.owner === 'kernel') {
      if (r.key === 'readOnly') return p.state.readOnly !== false;
      if (r.key === 'baseFolder') return p.state.baseFolder || '';
      if (r.key === 'safeMode') return p.safeMode();
      if (r.key.startsWith('on.')) return p.isOn(r.key.slice(3));
      return undefined;
    }
    const child = p.modules.get(r.owner);
    // a module whose value is not simply settings[key] (the Dashboard's look, kept per device kind) answers itself
    if (child && typeof child.getSettingValue === 'function') {
      const own = child.getSettingValue(r.key);
      if (own !== undefined) return own;
    }
    return child && child.settings ? child.settings[r.key] : undefined;
  }
  async setControlValue(key, value) {
    const p = this.plugin;
    const r = settingsRoute(key);
    if (!r) return;
    if (r.owner === 'kernel') {
      if (r.key === 'readOnly') await p.setReadOnly(!!value);
      else if (r.key === 'baseFolder') await p.setBaseFolder(value || '');
      else if (r.key === 'safeMode') await p.setSafe(!!value);
      else if (r.key.startsWith('on.')) {
        await p.setOn(r.key.slice(3), !!value);
        this.update();
      }
      return;
    }
    const child = p.modules.get(r.owner);
    if (!child) return; // the module is not running: nothing to save
    // setSettingValue(key, value) returns true when the module stored (and saved) the value itself
    const own = typeof child.setSettingValue === 'function' ? await child.setSettingValue(r.key, value) : false;
    if (own !== true) {
      child.settings[r.key] = value;
      await child.saveSettings();
    }
    if (typeof child.onSettingChanged === 'function') {
      try {
        await child.onSettingChanged(r.key, value);
      } catch (e) {
        console.error(`${appName()}: setting ${r.key}`, e);
      }
    }
  }
}

/** First start: where may the plugin keep what it makes for itself? */
class BaseFolderModal extends Modal {
  constructor(plugin) {
    super(plugin.app);
    this.plugin = plugin;
  }
  onOpen() {
    const p = this.plugin;
    this.modalEl.addClass('nd-modal');
    this.titleEl.setText(`${p.manifest.name}: base folder`);
    const c = this.contentEl;
    c.createEl('p', { text: 'The plugin can keep the notes it makes for itself (projects without a customer, saved weeks, time logs, the Todo note, the pin board) in one folder of your choice. Nothing is created until you use a feature that needs it, and every location can be changed later in the settings.' });
    const input = c.createEl('input', { cls: 'nd-input', attr: { type: 'text', placeholder: 'e.g. 2.Resources (empty: the vault root)' } });
    input.style.width = '100%';
    if (PathSuggestBase) new PathSuggest(this.app, input, 'folder');
    const row = c.createDiv('modal-button-container');
    button(row, { text: 'Use the vault root', onClick: () => this.save('') });
    button(row, { text: 'Use this folder', cls: 'mod-cta', onClick: () => this.save(input.value) });
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault(); // or the button behind the dialog gets the Enter too
      this.save(input.value);
    });
    window.setTimeout(() => input.focus(), 20);
  }
  async save(v) {
    await this.plugin.setBaseFolder(v);
    this.saved = true;
    new Notice(`${appName()} base folder: ${this.plugin.state.baseFolder || 'the vault root'}`);
    this.close();
  }
  onClose() {
    this.contentEl.empty();
    // closed without choosing: ask again next start
  }
}
