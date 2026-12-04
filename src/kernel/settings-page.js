/* ---- fork: one settings page ----------------------------------------------------
 * The plugin has a single page in Settings. Each module's own settings tab is drawn into it, so the modules keep their
 * code; they no longer add pages of their own to the sidebar. fork 1.6: the page is split into folding groups on three
 * levels with a search across all of them (settings-groups.js), and Basic starts with Detect settings (detect.js). */
const SECTION_LABEL = { 'neon-deck': 'Dashboard', 'neon-tasks': 'Tasks', 'neon-tickets': 'Projects', 'neon-research': 'Research', 'neon-time': 'Time', 'neon-write': 'Write' };

class NeonModulesTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
    // Obsidian finds a plugin's settings by the plugin's own id
    this.id = plugin.manifest.id;
    this.name = plugin.manifest.name;
    this.query = '';
  }
  /** fork 1.6: the page has three levels (Basic, Customize, Advanced), folding groups and a search (settings-groups.js). */
  display() {
    const p = this.plugin;
    const el = this.containerEl;
    const scroll = el.scrollTop; // a module redrawing its settings shouldn't jump the page
    el.empty();
    el.addClass('nd-settings', 'nd-settings-page');
    let level = p.local('setLevel') || 'basic'; // per device, as the page you were on is
    if (!SETTINGS_LEVELS.some(([k]) => k === level)) level = 'basic';
    const open = p.local('setOpen') || {};
    // header: search and the three levels
    const head = el.createDiv('nd-set-head');
    const search = head.createEl('input', { cls: 'nd-set-search', attr: { type: 'search', placeholder: 'Search settings', 'aria-label': 'Search settings' } });
    search.value = this.query;
    const levels = pills(head, SETTINGS_LEVELS.map(([k, l]) => [k, l]), level, (v) => (p.setLocal('setLevel', v), this.display()));
    levels.el.addClass('nd-set-levels');
    const hint = el.createDiv({ cls: 'setting-item-description nd-set-hint', text: SETTINGS_LEVELS.find(([k]) => k === level)[2] });
    // Basic: the three things worth doing first
    const first = level === 'basic' ? el.createDiv('nd-set-first') : null;
    if (first) {
      first.createDiv({ cls: 'nd-set-first-head', text: 'Do this first' });
      new Setting(first)
        .setName('1. Detect settings from my vault')
        .setDesc('Fills in your groups folder, project tag, task tag, templates and inbox from your notes. You choose what to use; your notes are never changed.')
        .addButton((b) => b.setButtonText('Detect').onClick(() => new DetectModal(p, () => this.display()).open()));
      new Setting(first)
        .setName('2. Base folder')
        .setDesc('Where the plugin keeps what it makes for itself when a location is left empty: Projects (without a customer), Reviews, Time Log, the Todo note, the pin board and graph bridges. Empty: the vault root.')
        .addText((t) => suggestPaths(p.app, t.setPlaceholder('e.g. 2.Resources').setValue(p.state.baseFolder || '').onChange(debounce((v) => p.setBaseFolder(v), 500, true)), 'folder'));
      new Setting(first)
        .setName('3. Read-only')
        .setDesc('On: the plugin only reads your vault. It never creates, changes, moves, renames or deletes notes, folders or images; features that would write show a notice instead. Its own settings are still saved. Editing commands you run in the note you are typing in (Insert table, divider, sub-title, page break) still work, like typing.')
        .addToggle((t) => t.setValue(p.state.readOnly !== false).onChange((v) => p.setReadOnly(v)));
    }
    // every group from every level, so the search can find any setting
    const groups = [];
    const kernel = createDiv();
    this.modulesPart(kernel);
    const startup = createDiv();
    this.startupPart(startup);
    groups.push({ key: 'kernel:Modules', title: 'Modules', nodes: [...kernel.children] }, { key: 'kernel:Start-up and safe mode', title: 'Start-up and safe mode', nodes: [...startup.children] });
    const off = [];
    for (const m of NEON_MODULES) {
      const label = SECTION_LABEL[m.id] || m.name;
      const tab = p.moduleTabs.get(m.id);
      if (!p.modules.has(m.id) || !tab) {
        off.push(label);
        continue;
      }
      // the module's own tab draws into a box of its own; when it redraws itself, the whole page redraws
      const src = createDiv();
      tab.containerEl = src;
      tab.display = () => this.display();
      try {
        Object.getPrototypeOf(tab).display.call(tab);
      } catch (e) {
        console.error(`${appName()}: ${m.id} settings`, e);
        src.createEl('p', { text: `The ${label} settings could not be shown. Details in the console.` });
      }
      for (const g of settingsSplit(src)) groups.push({ key: `${m.id}:${g.title}`, title: g.title && g.title !== label ? `${label} · ${g.title}` : label, nodes: g.nodes });
    }
    const wraps = [];
    for (const g of groups) {
      const [lv, ic, summary] = settingsGroupInfo(g.key);
      const wrap = el.createDiv({ cls: 'nd-sg', attr: { 'data-level': lv, 'data-key': g.key } });
      const isOpen = open[g.key] !== undefined ? open[g.key] : lv === 'basic';
      const hd = wrap.createEl('button', { cls: 'nd-sgh', attr: { 'aria-expanded': String(isOpen) } });
      icon(hd, 'chevron-right', 'nd-sg-chev');
      icon(hd, ic, 'nd-sg-icon');
      hd.createSpan({ cls: 'nd-sg-title', text: g.title });
      if (summary) hd.createSpan({ cls: 'nd-sg-sum', text: summary });
      const body = wrap.createDiv('nd-sgb');
      for (const n of g.nodes) body.appendChild(n);
      wrap.toggleClass('is-open', isOpen);
      hd.addEventListener('click', () => {
        const now = !wrap.hasClass('is-open');
        wrap.toggleClass('is-open', now);
        hd.setAttr('aria-expanded', String(now));
        p.setLocal('setOpen', Object.assign({}, p.local('setOpen') || {}, { [g.key]: now }));
      });
      wraps.push(wrap);
    }
    const offNote = off.length ? el.createDiv({ cls: 'setting-item-description nd-set-off', text: `Off: ${off.join(', ')}. Switch ${off.length === 1 ? 'it' : 'them'} on under Basic → Modules to see ${off.length === 1 ? 'its' : 'their'} settings.` }) : null;
    versionLine(el, p.manifest.name); // once, at the foot of the page
    // levels and search: a search shows matching settings from every level, in open groups
    const show = () => {
      const q = search.value.trim();
      this.query = q;
      if (first) {
        // Do this first: searchable too (base folder, read-only)
        let shown = 0;
        for (const it of first.querySelectorAll('.setting-item')) {
          const hit = !q || settingsMatch(it.textContent, q);
          it.toggleClass('nd-hide', !hit);
          if (hit) shown++;
        }
        first.toggleClass('nd-hide', !shown);
      }
      hint.toggleClass('nd-hide', !!q);
      if (offNote) offNote.toggleClass('nd-hide', !!q || level !== 'more');
      for (const w of wraps) {
        const items = [...w.querySelectorAll('.nd-sgb > *')];
        let hits = 0;
        for (const it of items) {
          const hit = !q || settingsMatch(it.textContent, q);
          it.toggleClass('nd-hide', !hit);
          if (hit) hits++;
        }
        const k = w.getAttr('data-key');
        if (q) {
          w.toggleClass('nd-hide', !hits || !settingsMatch(w.textContent, q));
          w.toggleClass('is-open', hits > 0);
        } else {
          w.toggleClass('nd-hide', w.getAttr('data-level') !== level);
          const o = (p.local('setOpen') || {})[k];
          w.toggleClass('is-open', o !== undefined ? o : w.getAttr('data-level') === 'basic');
        }
      }
    };
    search.addEventListener('input', show);
    show();
    el.scrollTop = scroll;
    if (this.query) window.setTimeout(() => search.focus(), 0);
    if (p.pendingSetting) window.setTimeout(() => this.jump(), 0);
  }
  /** Open the group holding a setting (p.pendingSetting = { key, name }), scroll to the setting and flash it. */
  jump() {
    const p = this.plugin;
    const want = p.pendingSetting;
    p.pendingSetting = null;
    if (!want) return;
    const [lv] = settingsGroupInfo(want.key);
    if ((p.local('setLevel') || 'basic') !== lv) {
      p.setLocal('setLevel', lv);
      p.pendingSetting = want;
      return this.display();
    }
    const wrap = [...this.containerEl.querySelectorAll('.nd-sg')].find((w) => w.getAttr('data-key') === want.key);
    if (!wrap) return;
    wrap.addClass('is-open');
    const name = String(want.name || '').toLowerCase();
    const target = (name && [...wrap.querySelectorAll('.setting-item')].find((s) => (s.querySelector('.setting-item-name') || s).textContent.toLowerCase().includes(name))) || wrap;
    target.scrollIntoView({ block: 'center' });
    target.addClass('nd-flash');
    window.setTimeout(() => target.removeClass('nd-flash'), 2000);
  }
  modulesPart(el) {
    const p = this.plugin;
    for (const m of NEON_MODULES) {
      const why = p.failed.get(m.id);
      const desktopOnly = NEON_MOBILE.on && DESKTOP_ONLY_MODULES.has(m.id);
      const state = desktopOnly ? 'desktop only' : p.modules.has(m.id) ? 'running' : why ? `stopped: ${why}` : p.safeMode() ? 'off (safe mode)' : 'off';
      new Setting(el)
        .setName(SECTION_LABEL[m.id] || m.name)
        .setDesc(`${m.desc} · ${state}`)
        .addToggle((t) =>
          t
            .setValue(p.isOn(m.id))
            .setDisabled(desktopOnly)
            .onChange(async (v) => {
              await p.setOn(m.id, v);
              this.display();
            }),
        );
    }
  }
  startupPart(el) {
    const p = this.plugin;
    new Setting(el)
      .setName('Safe mode on this device')
      .setDesc('Start with every module off, on this device only. Turns on by itself if the plugin twice in a row did not finish starting here.')
      .addToggle((t) => t.setValue(p.safeMode()).onChange((v) => p.setSafe(v)));
    const stopped = p.local('stoppedAt');
    if (stopped) new Setting(el).setName('Last unfinished start on this device stopped during').setDesc(stopped).addButton((b) => b.setButtonText('Clear').onClick(() => (p.setLocal('stoppedAt', null), this.display())));
    const timing = p.local('timing');
    new Setting(el).setName('Last start-up on this device').setDesc(timing || 'Not recorded yet.');
    const err = p.local('error');
    if (err)
      new Setting(el)
        .setName('Last start-up error on this device')
        .setDesc(err)
        .addButton((b) => b.setButtonText('Clear').onClick(() => (p.setLocal('error', null), this.display())));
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
    input.addEventListener('keydown', (e) => e.key === 'Enter' && !e.isComposing && this.save(input.value));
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
