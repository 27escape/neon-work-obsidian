/* ------------------------------------------------------------------ */
/* Plugin                                                              */
/* ------------------------------------------------------------------ */

class NeonDeck extends Plugin {
  async onload() {
    await this.loadSettings();
    this.wordCache = new Map();
    this.lookListeners = new Set();
    this.widgets = new Map();
    this.captures = new Map();
    this.facts = new Map();
    this.activity = new Map(); // id -> () => [{ t, kind, text, src, status?, open? }] (Recently done log)
    this.actions = new Map();
    this.weekLines = new Map();
    this.excludes = new Map();
    // fork: templates folders (core Templates, Templater) are left out of stats, tasks and projects
    this.tplFolders = [];
    this.excludes.set('templates', () => (this.settings.excludeTemplates ? this.tplFolders : []));
    this.excludes.set('archive', () => (this.settings.excludeArchive ? this.app.vault.getRoot().children.filter((c) => c instanceof TFolder && /archive/i.test(c.name)).map((c) => c.path) : []));
    this.readTemplateFolders();
    // fork: customers as categories — read now and whenever a folder changes under the customers folder
    const cats = debounce(() => (refreshCategories(this.app), this.emitLook && this.emitLook()), 500, true);
    this.app.workspace.onLayoutReady(() => refreshCategories(this.app));
    const isFolderEv = (f, old) => f instanceof TFolder || (old && !String(old).endsWith('.md'));
    this.registerEvent(this.app.vault.on('create', (f) => isFolderEv(f) && cats()));
    this.registerEvent(this.app.vault.on('delete', (f) => isFolderEv(f) && cats()));
    this.registerEvent(this.app.vault.on('rename', (f, old) => isFolderEv(f, old) && cats()));
    this.services = new Map();
    this.dragging = null;
    this.api = this.buildApi();
    this.initIsland();
    this.applyLook();

    this.registerView(VIEW_DASH, (leaf) => new DashboardView(leaf, this));
    this.registerView(VIEW_INBOX, (leaf) => new InboxView(leaf, this)); // fork
    this.registerView(VIEW_WEEK, (leaf) => new WeekView(leaf, this)); // 1.8
    this.registerView(VIEW_CARDS, (leaf) => new CardsView(leaf, this));
    this.registerView(VIEW_GRAPH, (leaf) => new GraphView(leaf, this));
    for (const [v, d] of [[VIEW_DASH, 'dashboard'], [VIEW_CARDS, 'cards'], [VIEW_GRAPH, 'graph'], [VIEW_INBOX, 'inbox']]) this.registerHoverLinkSource(v, { display: `${appName()} ${d}`, defaultMod: true });

    this.addRibbonIcon('layout-dashboard', `${appName()} dashboard`, () => this.activate(VIEW_DASH, 'tab'));
    if (!NEON_MOBILE.on) {
      // fork: the card explorer and the graph are desktop-only (heavy on a phone)
      this.addRibbonIcon('layout-grid', 'Card explorer', () => this.activate(VIEW_CARDS, 'tab'));
      this.addRibbonIcon('waypoints', 'Note graph', () => this.openGraph('notes'));
    }

    const cmds = [
      ['open-dashboard', 'Open dashboard', () => this.activate(VIEW_DASH, 'tab')],
      ['open-inbox', 'Open the Inbox tab', () => this.activate(VIEW_INBOX, 'tab')], // fork
      ['open-cards', 'Open card explorer (tab)', () => this.activate(VIEW_CARDS, 'tab')],
      ['open-cards-sidebar', 'Open card explorer (sidebar)', () => this.activate(VIEW_CARDS, 'left')],
      ['open-graph', 'Open note graph', () => this.openGraph('notes')],
      ['graph-active-note', 'Note graph of active note', () => this.openGraph('notes', 'note')],
      ['open-today', 'Open today’s daily note', () => this.openToday()],
      ['next-theme', 'Next theme', () => this.setLook({ theme: THEMES[(THEMES.indexOf(this.look().theme) + 1) % THEMES.length] }, true)],
      ['next-pattern', 'Next pattern', () => this.setLook({ pattern: PATTERNS[(PATTERNS.indexOf(this.activePattern()) + 1) % PATTERNS.length] }, true)],
      ['weekly-review', 'Open This week', () => this.openWeek()], // 1.8: the view, not a note (the id is kept)
      ['open-help', 'Open help', () => this.openHelp()], // 1.16 (help-actions.js)
      ['show-release-notes', 'Show release notes', () => this.openReleaseNotes()],
    ];
    const desktopOnly = new Set(['open-cards', 'open-cards-sidebar', 'open-graph', 'graph-active-note']); // fork: not on mobile
    for (const [id, name, callback] of cmds) if (!(NEON_MOBILE.on && desktopOnly.has(id))) this.addCommand({ id, name, callback });
    // hidden while the Tasks module is on: it brings its own New note command
    this.addCommand({
      id: 'new-note',
      name: 'New note',
      checkCallback: (checking) => {
        if (this.services.has('newNote')) return false;
        if (!checking) this.newNote(this.currentFolder());
        return true;
      },
    });
    this.addCommand({
      id: 'quick-capture',
      name: 'Quick capture',
      // popout windows keep the dialog; the main window uses the island's input line
      callback: () => (activeDocument !== document ? new QuickCaptureModal(this).open() : this.openIsland({ focus: true })),
    });
    this.addCommand({ id: 'toggle-pin-board', name: 'Toggle pin board', callback: () => this.toggleIsland() });
    this.registerEvent(this.app.workspace.on('neon:notes-seen', () => this.markNotesSeen())); // 1.16 (help-actions.js)

    // last, so Alt+1..4 stay Task, Global task, Ticket, Time entry as in the spec
    this.addSettingTab(new NeonSettingTab(this.app, this));
    this.registerEvent(
      this.app.workspace.on('file-open', (f) => {
        if (!f) return;
        this.lastFile = f;
        this.markSeen(f.path, true);
      }),
    );
    this.registerEvent(
      this.app.vault.on('rename', (f, old) => {
        this.wordCache.delete(old);
        const seen = this.settings.seen;
        if (seen[old]) {
          seen[f.path] = seen[old];
          delete seen[old];
          this.saveSoon();
        }
        if (f instanceof TFolder) this.renamePins(old, f.path);
      }),
    );
    this.registerEvent(
      this.app.vault.on('delete', (f) => {
        if (this.settings.seen[f.path]) {
          delete this.settings.seen[f.path];
          this.saveSoon();
        }
      }),
    );
    this.registerDomEvent(window, 'focus', () => this.emitLook());
    this.app.workspace.onLayoutReady(() => this.onReady());
  }

  onunload() {
    if (this._saveSoon) (this._saveSoon.cancel(), this.saveSettings()); // don't lose the last 4 s of changes
    document.body.removeClass('nd-themed', ...THEMES.map((x) => `nd-theme-${x}`));
    this.app.workspace.trigger('neon-deck:core-unloaded');
  }

  async loadSettings() {
    const raw = (await this.loadData()) || {};
    this.settings = Object.assign({}, DEFAULT_SETTINGS, raw);
    // 1.16: a fresh install has nothing new to show. Saved by the settingsVersion < 3 step below (empty data has no
    // settingsVersion); test/release-notes-dot.test.mjs fails if that ever stops.
    if (!Object.keys(raw).length) this.settings.notesSeen = ND_VERSION;
    setIgnoredTags(this.settings.excludeTags); // fork
    const s = this.settings;
    if (!Array.isArray(s.pinnedFolders)) s.pinnedFolders = [];
    if (!s.folderColors || typeof s.folderColors !== 'object') s.folderColors = {};
    for (const [k, v] of Object.entries(s.folderColors)) if (!FOLDER_COLOR_RE.test(String(v))) delete s.folderColors[k];
    if (!s.seen || typeof s.seen !== 'object') s.seen = {};
    if ((raw.settingsVersion || 0) < 3) {
      // 1.2 -> 1.3: style "intensity" becomes a theme; glass/random are gone
      s.theme = raw.intensity === 'calm' ? 'moss' : 'ember';
      this.legacy = Object.assign({}, raw);
      for (const k of OLD_KEYS) delete s[k];
      s.settingsVersion = 3;
      await this.saveData(s);
    }
    // 1.6.6: the sidebar sorts by the `created` property by default (item 25); moved once
    if ((s.sortRule || 0) < 1) {
      if (s.cardSort === 'modified') s.cardSort = 'created-prop';
      s.sortRule = 1;
    }
    if (OLD_THEMES[s.theme]) {
      s.theme = OLD_THEMES[s.theme]; // fork 1.6: the Neon Deck themes became Neon Work's own palettes
      await this.saveData(s);
    }
    if (!THEMES.includes(s.theme)) s.theme = 'harbour';
    if (OLD_PATTERNS[s.pattern]) s.pattern = OLD_PATTERNS[s.pattern]; // fork 1.6: Topo became Contours
    if (s.pattern !== 'auto' && !PATTERNS.includes(s.pattern)) s.pattern = 'auto'; // the other Neon Deck patterns: the palette's again
    // 1.11: the tablet's and phone's own look and layout (device.js)
    for (const key of ['lookByKind', 'dashByKind']) {
      const v = s[key] && typeof s[key] === 'object' ? s[key] : {};
      s[key] = { tablet: v.tablet || null, phone: v.phone || null };
    }
    for (const k of ['tablet', 'phone']) s.lookByKind[k] = lookClean(s.lookByKind[k]);
    // fork 1.6: no strength (always subtle) and no motion; a pattern switched off becomes the pattern None
    if ('patternStrength' in s || 'patternMotion' in s) {
      if (s.patternStrength === 'off') s.pattern = 'none';
      delete s.patternStrength;
      delete s.patternMotion;
      await this.saveData(s);
    }
    // fork: Neon's own daily-note settings start as the core Daily notes plugin's (used only while it is off)
    if (!s.dailySeeded) {
      await readDailyOpts(this.app);
      if (dailyCache && (dailyCache.folder || dailyCache.format || dailyCache.template)) {
        if (!s.dailyFolder) s.dailyFolder = (dailyCache.folder || '').trim();
        if (!s.dailyFormat || s.dailyFormat === 'YYYY-MM-DD') s.dailyFormat = (dailyCache.format || '').trim() || 'YYYY-MM-DD';
        if (!s.dailyTemplate) s.dailyTemplate = (dailyCache.template || '').trim();
        s.dailySeeded = true;
        await this.saveData(s);
      }
    }
    this.applyDailyFallback();
    // fork: earlier fork builds saved Neon/… paths; unused ones now follow the base folder
    if (dropOldDefaults(this.app, s, { reviewFolder: 'Neon/Reviews', pinBoardPath: 'Neon/Pin board.md', pinnedFolder: 'Neon/Pinned', bridgeFolder: 'Neon/Bridges', inboxPath: 'Neon/Inbox.md' })) await this.saveData(s);
  }
  /** fork: Neon's own daily-note settings, used while the core Daily notes plugin is off. */
  applyDailyFallback() {
    const s = this.settings;
    Object.assign(NEON_DAILY_FALLBACK, { folder: s.dailyFolder || '', format: s.dailyFormat || 'YYYY-MM-DD', template: s.dailyTemplate || '' });
  }
  /** fork: the templates folders of the core Templates plugin and of Templater (read only). */
  async readTemplateFolders() {
    const read = (p) => this.app.vault.adapter.read(normalizePath(p)).then((t) => JSON.parse(t), () => null);
    const dir = this.app.vault.configDir;
    const [core, tp] = await Promise.all([read(`${dir}/templates.json`), read(`${dir}/plugins/templater-obsidian/data.json`)]);
    this.tplFolders = [core && core.folder, tp && tp.templates_folder].filter((x) => typeof x === 'string' && x.trim() && x.trim() !== '/').map((x) => normalizePath(x.trim()));
    this._ex = null;
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
  saveSoon() {
    if (!this._saveSoon) this._saveSoon = debounce(() => this.saveSettings(), 4000, true);
    this._saveSoon();
  }

  /* API for the Tasks, Projects and Time modules --------------------------- */
  buildApi() {
    const p = this;
    const changed = (ev) => p.app.workspace.trigger(ev);
    return {
      version: ND_VERSION,
      registerWidget(def) {
        p.widgets.set(def.id, def);
        changed('neon-deck:slots-changed');
      },
      unregisterWidget(id) {
        if (p.widgets.delete(id)) changed('neon-deck:slots-changed');
      },
      registerCapture(def) {
        p.registerCapture(def);
        changed('neon-deck:captures-changed');
      },
      unregisterCapture(id) {
        if (p.captures.delete(id)) changed('neon-deck:captures-changed');
      },
      registerFacts(id, fn) {
        p.facts.set(id, fn);
        changed('neon-deck:facts-changed');
      },
      unregisterFacts(id) {
        p.facts.delete(id);
      },
      factsChanged: () => changed('neon-deck:facts-changed'),
      /** Recently done: a module offers its log (ticked tasks, tickets set to Done/Waiting); the Deck only merges and draws */
      registerActivity(id, fn) {
        p.activity.set(id, fn);
        changed('neon-deck:activity-changed');
      },
      unregisterActivity(id) {
        if (p.activity.delete(id)) changed('neon-deck:activity-changed');
      },
      activityChanged: () => changed('neon-deck:activity-changed'),
      registerAction(def) {
        p.actions.set(def.id, def);
        changed('neon-deck:slots-changed');
      },
      unregisterAction(id) {
        if (p.actions.delete(id)) changed('neon-deck:slots-changed');
      },
      registerWeekLine(id, fn) {
        p.weekLines.set(id, fn);
      },
      unregisterWeekLine(id) {
        p.weekLines.delete(id);
      },
      registerExcluded(id, fn) {
        p.excludes.set(id, fn);
      },
      unregisterExcluded(id) {
        p.excludes.delete(id);
      },
      /** named services, e.g. 'newNote' from Tasks, 'newTicket' from Projects */
      provide(name, fn) {
        p.services.set(name, fn);
      },
      unprovide(name) {
        p.services.delete(name);
      },
      service: (name) => p.services.get(name) || null,
      openFile: (f, e, line) => openFile(p.app, f, e, line),
      bindFileMouse: (el, f, view) => p.bindFileMouse(el, f, view),
      /** the live dashboard pattern behind any element; returns { kick, destroy } */
      mountPattern: (host, scroller, cardSel) => new PatternLayer(p, host, scroller, cardSel),
      fileMenu: (f, e, extra) => p.fileMenu(f, e, extra),
      onLook: (fn) => p.onLook(fn),
      theme: () => p.look().theme,
    };
  }
  registerCapture(def) {
    this.captures.set(def.id, def);
  }
  captureTargets() {
    return [...this.captures.values()].sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
  }


  /* look: theme + pattern -------------------------------------------------- */
  activePattern() {
    const s = this.look(); // 1.11: this device's look (device.js)
    return s.pattern === 'auto' ? THEME_PATTERN[s.theme] || 'none' : s.pattern;
  }
  applyLook() {
    const b = document.body;
    b.addClass('nd-themed');
    const theme = this.look().theme;
    for (const t of THEMES) b.toggleClass(`nd-theme-${t}`, theme === t);
  }
  async setLook(patch, notify) {
    await this.writeLook(patch); // 1.11: this device's, its type's or the desktop's (device.js)
    await this.afterLookChange();
    if (notify) new Notice(`${THEME_LABEL[this.look().theme]} · ${PATTERN_LABEL[this.activePattern()]}`);
  }
  onLook(fn) {
    this.lookListeners.add(fn);
    return () => this.lookListeners.delete(fn);
  }
  emitLook() {
    for (const fn of this.lookListeners) fn();
  }

}
