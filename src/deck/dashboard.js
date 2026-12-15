/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

// the layout (rows, 1.8) is in dash-layout.js, editing it in dash-edit.js
/** Smallest grid height: the row minimums in styles-dashboard.css (150 + 150 + 290 + 140) plus 3 gaps of 14. */
const DASH_GRID_MIN = 480; // 1.8: rows have their own minimums (dash-layout.js); below this the page scrolls
/** The hero buttons' labels on phones and tablets (1.15.1): a line break keeps them narrow. */
const DASH_MOBILE_LABELS = { 'New note': 'New\nnote', 'This week': 'This\nweek', 'Edit layout': 'Edit' };
/** How the hero buttons are drawn (pure): 'full' on a desktop; on phones and tablets 'icons' (the default) or 'short'. */
const dashMobileButtons = (mobile, setting) => (!mobile ? 'full' : setting === 'short' ? 'short' : 'icons');

class DashboardView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.navigation = true; // part of the main pane's Back / Forward history
    this.plugin = plugin;
    this.dataToken = 0;
    this.slotCards = new Map();
    // last numbers shown, so tiles count from there when a value changes
    this.prevNums = new Map();
  }
  getViewType() {
    return VIEW_DASH;
  }
  getDisplayText() {
    return 'Dashboard';
  }
  getIcon() {
    return 'layout-dashboard';
  }

  async onOpen() {
    addHelpAction(this, () => dashHelpKey(notesDot(ND_VERSION, this.plugin.settings.notesSeen))); // fork: the ? (src/shared/help.js); 1.16: What's new first after an update
    if (neonMother) neonMother.step('opening the dashboard'); // fork: start-up trace
    const root = this.contentEl;
    root.empty();
    root.addClass('nd-root', 'nd-dash', 'nd-pattern-host');
    this.scroller = root.createDiv('nd-dash-scroll');
    const inner = this.scroller.createDiv('nd-dash-inner');
    this.buildHero(inner);
    // the ticker is the pin board's resting form: it swells into the Dynamic Island
    this.tickerEl = inner.createDiv({ cls: 'nd-ticker', attr: { role: 'button', tabindex: '0', 'aria-label': 'Open pin board' } });
    this.tickerEl.addEventListener('click', () => this.plugin.toggleIsland());
    this.tickerEl.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), this.plugin.toggleIsland()));
    this.grid = inner.createDiv('nd-dash-grid is-entering');
    window.setTimeout(() => this.grid && this.grid.removeClass('is-entering'), 900);
    // fork: Vault pulse and Totals are one Stats card: the work figures, then the vault's, in one grid of tiles
    this.stats = this.place(widget(this.grid, 'nd-w-stats', 'Stats', 'activity', 'totals so far · hover a number for this month'), 'pulse');
    const statsGrid = this.stats.body.createDiv('nd-stats');
    this.totals = { body: statsGrid.createDiv('nd-tiles nd-stats-part') };
    this.pulseEl = statsGrid.createDiv('nd-tiles nd-stats-part');
    this.recent = this.place(widget(this.grid, 'nd-w-recent', 'Recently done', 'history'), 'recent');
    button(this.recent.actions, { icon: 'files', cls: 'nd-icon-btn', title: 'Recently touched files', onClick: () => new FileListModal(this.plugin, (this.lastData?.md || []).slice().sort((a, b) => b.stat.mtime - a.stat.mtime), 'Recently touched files').open() });
    this.heat = this.place(widget(this.grid, 'nd-w-heat', 'Activity', 'flame'), 'activity');
    this.heat.body.addClass('nd-act');
    this.footEl = inner.createDiv('nd-dash-foot');
    this.mountSlots();

    this.pattern = new PatternLayer(this.plugin, root, this.scroller, '.nd-card, .nd-hero');
    this.register(() => this.pattern && this.pattern.destroy());
    const ro = new ResizeObserver(() => this.onResize());
    ro.observe(root);
    ro.observe(this.heroEl); // the hero wraps to more lines on narrow widths
    this.register(() => ro.disconnect());

    // Vault changes re-render only while the dashboard is visible; a hidden tab catches up when shown.
    const refresh = debounce(() => {
      if (this.contentEl.offsetParent) this.renderData();
      else this.stale = true;
    }, 1200, true);
    this.registerEvent(
      this.app.workspace.on('active-leaf-change', (leaf) => {
        if (leaf === this.leaf) this.maybeShowNotes(); // 1.16: What's new after an update (help-actions.js)
        if (leaf === this.leaf && this.stale) {
          this.stale = false;
          this.renderData();
        }
      }),
    );
    this.registerEvent(this.app.vault.on('create', refresh));
    this.registerEvent(this.app.vault.on('delete', refresh));
    this.registerEvent(this.app.vault.on('rename', refresh));
    this.registerEvent(this.app.metadataCache.on('changed', refresh));
    this.registerEvent(this.app.workspace.on('neon-deck:slots-changed', () => this.mountSlots()));
    // Task, Ticket, Time… buttons arrive as the other Neon plugins load
    // a module offered new activity (ticks, ticket changes) or started late: the log and the Activity calendar both follow
    this.registerEvent(this.app.workspace.on('neon-deck:activity-changed', debounce(() => this.lastData && (this.renderRecent(this.lastData), this.renderHeat(this.lastData)), 200, true)));
    this.registerEvent(
      this.app.workspace.on(
        'neon-deck:facts-changed',
        debounce(() => (this.renderTicker(), this.renderTotals()), 500, true),
      ),
    );
    // the ticker stands still and swaps to the next few facts every 10 s
    this.registerInterval(window.setInterval(() => this.nextTicker(), 10000));
    this.register(this.plugin.onLook(() => this.syncLook()));
    this.renderData();
    this.syncLook();
    // 1.16: after an update, What's new opens once the workspace is ready and this dashboard is in view
    this.app.workspace.onLayoutReady(() => window.setTimeout(() => this.maybeShowNotes(), 800));
  }
  async onClose() {
    for (const inst of this.slotCards.values()) this.destroySlot(inst);
    this.slotCards.clear();
  }

  /** Show a number in el, counting from what this tile showed last (0 the first time). */
  countTo(el, key, n, fmt) {
    const from = this.prevNums.has(key) ? this.prevNums.get(key) : 0;
    this.prevNums.set(key, n);
    countUp(el, from, n, fmt || ((x) => Math.round(x).toLocaleString()), from ? 500 : 900);
  }
  place(card, area) {
    card.w.addClass(`nd-area-${area}`);
    card.w.dataset.area = area;
    return card;
  }
  onResize() {
    const w = this.contentEl.clientWidth;
    // phones: one column below 600px (portrait), two up to 1100px (landscape). Tablets (1.11): the rows, as on the
    // desktop, in either orientation (their own layout for each), one column only below 600px (a split screen).
    // Desktop: one column below 880px.
    const one = NEON_MOBILE.on ? w < 600 : w < 880;
    const two = NEON_MOBILE.phone && !one && w < 1100;
    this.grid.toggleClass('is-narrow', one || two);
    this.grid.toggleClass('is-two', two);
    // a tablet turned: the other orientation's layout
    const portrait = this.plugin.tabletPortrait();
    if (this.portrait !== undefined && portrait !== this.portrait && this.slotCards && this.slotCards.size) {
      this.portrait = portrait;
      this.applyLayout();
      if (this.editing) this.renderEditBar();
    }
    this.portrait = portrait;
    this.fitGrid();
  }

  /** Grid height = the visible space under the hero, so the dashboard fills any screen. Never below the row minimums (then the page scrolls). */
  fitGrid() {
    if (!this.grid || this.grid.hasClass('is-narrow')) return;
    const sc = this.scroller;
    const top = this.grid.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
    const pad = parseFloat(getComputedStyle(this.grid.parentElement).paddingBottom) || 0;
    const h = Math.max(DASH_GRID_MIN, Math.floor(sc.clientHeight - top - pad));
    if (h !== this.gridH) {
      this.gridH = h;
      this.grid.style.setProperty('--nd-grid-h', `${h}px`);
      if (this.slotCards && this.slotCards.size) this.applyLayout(); // 1.8: the rows share the new height
    }
  }

  /* satellite widgets ------------------------------------------------ */
  destroySlot(inst) {
    try {
      if (inst.handle && inst.handle.destroy) inst.handle.destroy();
    } catch (e) {
      console.error(`${appName()} – Dashboard: widget`, e);
    }
    inst.card.w.remove();
  }
  mountSlots() {
    const defs = this.plugin.widgets;
    for (const [id, inst] of this.slotCards) {
      if (defs.get(id) !== inst.def) {
        this.destroySlot(inst);
        this.slotCards.delete(id);
      }
    }
    for (const def of defs.values()) {
      if (this.slotCards.has(def.id)) continue;
      const card = this.place(widget(this.grid, `nd-w-${def.id}`, def.title, def.icon, def.sub), def.slot);
      if (def.open) {
        // fork: the card's title opens its large view (the tab), instead of an icon on the right
        const t = card.head.querySelector('.nd-card-title');
        t.addClass('is-link');
        tip(t, def.openTitle || `Open ${def.title} in a tab`);
        clickable(t).addEventListener('click', (e) => def.open(e));
      }
      let handle = null;
      try {
        handle = def.mount(card, this) || null;
      } catch (e) {
        console.error(`${appName()} – Dashboard: widget ${def.id}`, e);
        emptyState(card.body, 'This widget failed to load — see console');
      }
      this.slotCards.set(def.id, { def, card, handle });
    }
    this.applyLayout(); // fork 1.6: the saved layout, hidden cards and narrow order (dash-edit.js)
    this.renderHeroActions();
    this.renderNotesDot(); // 1.16 (help-actions.js)
    this.renderTicker();
  }

  /* hero ------------------------------------------------------------- */
  buildHero(parent) {
    const hero = (this.heroEl = parent.createDiv('nd-hero'));
    this.greetEl = hero.createDiv('nd-hero-greet');
    this.dateEl = hero.createDiv('nd-hero-date');
    this.clockEl = hero.createDiv('nd-hero-clock');
    this.actionsEl = hero.createDiv('nd-hero-actions');
    // fork: theme, pattern and strength live in settings only (the selectors here took too much room)
    this.registerEvent(this.app.workspace.on('css-change', () => this.syncLook()));
    this.updateClock();
    this.registerInterval(window.setInterval(() => this.updateClock(), 1000));
  }
  renderHeroActions() {
    const el = this.actionsEl;
    el.empty();
    const p = this.plugin;
    const acts = [
      { icon: 'file-plus', label: 'New note', run: () => p.newNote('/') },
      { icon: 'calendar-days', label: 'Today', run: () => p.openToday() },
      ...[...p.actions.values()].filter((a) => a.hero !== false).sort((a, b) => (a.order ?? 50) - (b.order ?? 50)), // fork: hero: false = sidebar only
      ...(NEON_MOBILE.on
        ? [] // fork: the card explorer and graph are desktop-only
        : [
            { icon: 'layout-grid', label: 'Cards', run: () => p.activate(VIEW_CARDS, 'tab') },
            { icon: 'waypoints', label: 'Graph', run: () => p.activate(VIEW_GRAPH, 'tab') },
          ]),
      // fork: no Search button: it only opened Obsidian's own search, which is a key press away
      { icon: 'pencil', label: 'Edit layout', run: () => this.toggleEdit() }, // fork 1.6
    ];
    // phones and tablets (1.15.1), so more buttons fit: icons only (the name on a long press and to screen readers),
    // or short labels, two-word ones on two lines (Settings → Dashboard → Buttons on phones and tablets)
    const mode = dashMobileButtons(NEON_MOBILE.on, p.settings.mobileButtons);
    el.toggleClass('is-icons', mode === 'icons');
    for (const a of acts) {
      const text = mode === 'icons' ? '' : mode === 'short' ? DASH_MOBILE_LABELS[a.label] || a.label : a.label;
      const b = button(el, { icon: a.icon, text, cls: 'nd-action', onClick: () => a.run() });
      if (text !== a.label) tip(b, a.label);
      // a touch shows no tooltip: a long press (a contextmenu inside the plugin's views) names the button instead
      if (mode === 'icons') b.addEventListener('contextmenu', (e) => (e.preventDefault(), new Notice(a.label, 1500)));
    }
  }
  syncLook() {
    const look = this.plugin.look(); // 1.11: this device's (device.js)
    if (this.themeSel) this.themeSel.value = look.theme;
    if (this.patSel) this.patSel.value = look.pattern;
    if (this.footEl) {
      this.footEl.empty();
      const pat = this.plugin.activePattern();
      // 1.16: the version opens What's new in the help (help-actions.js)
      const line = this.footEl.createSpan();
      line.appendText(`${appName()} `);
      this.footVerEl = line.createSpan({ cls: 'nd-foot-version', text: ND_VERSION, attr: { role: 'button', tabindex: '0' } });
      tip(this.footVerEl, 'What’s new');
      this.footVerEl.addEventListener('click', () => this.plugin.openReleaseNotes());
      this.footVerEl.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), this.plugin.openReleaseNotes()));
      line.appendText(` · ${THEME_LABEL[look.theme]}${pat !== 'none' ? ' · ' + PATTERN_LABEL[pat] : ''}`);
      this.renderNotesDot();
    }
  }
  updateClock() {
    const m = moment();
    const key = m.format('YYYY-MM-DD');
    if (this.clockDay && this.clockDay !== key) {
      // a new day while the dashboard stays open: Activity, the done log and day counts follow (issue 31)
      if (this.actMonth && this.actMonth.isSame(moment(this.clockDay, 'YYYY-MM-DD'), 'month')) this.actMonth = null;
      if (this.contentEl.offsetParent) this.renderData();
      else this.stale = true;
    }
    this.clockDay = key;
    const h = m.hour();
    const g = h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    const name = this.plugin.settings.name;
    this.greetEl.setText(`${g}${name ? ', ' + name : ''} ✦`);
    this.dateEl.setText(m.format('dddd D MMM'));
    this.clockEl.setText(m.format('HH:mm:ss') + ` · week ${m.isoWeek()}`);
  }

  /* data widgets -------------------------------------------------------- */
  async renderData() {
    const token = ++this.dataToken;
    const d = this.plugin.collectVaultData();
    this.lastData = d;
    this.renderStats(d);
    this.renderRecent(d);
    this.renderHeat(d);
    this.renderTicker(d);
    this.renderTotals(d);
    const words = await this.plugin.totalWords(d.md);
    if (token === this.dataToken && this.wordsEl) this.countTo(this.wordsEl, 'pulse:words', words);
  }
  perDay(list, key) {
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const k = moment().subtract(i, 'days').format('YYYY-MM-DD');
      out.push(list.filter((x) => dayKey(key(x)) === k).length);
    }
    return out;
  }
  renderStats(d) {
    const tiles = this.pulseEl; // fork: part of the Stats card
    tiles.empty();
    // first paint: sparklines draw in and tiles rise one after another
    tiles.toggleClass('is-intro', !this.statsShown);
    this.statsShown = true;
    let i = 0;
    const tile = (value, label, accent, onClick, hint, spark) => {
      const t = tiles.createDiv('nd-tile' + (onClick ? ' is-clickable' : ''));
      t.style.setProperty('--tile-accent', accent);
      t.style.setProperty('--i', String(i++));
      const v = t.createDiv({ cls: 'nd-tile-value' });
      if (typeof value === 'number') this.countTo(v, `pulse:${label}`, value);
      else v.setText(value);
      t.createDiv({ cls: 'nd-tile-label', text: label });
      if (spark) sparkline(t, spark);
      if (onClick) clickable(t).addEventListener('click', onClick);
      if (hint) tip(t, hint);
      return v;
    };
    const desk = !NEON_MOBILE.on; // fork: the card explorer and graph are desktop-only
    const made = d.md.filter((f) => f.stat.ctime >= moment().startOf('month').valueOf()).length; // fork: from the old Totals tile
    const madeLine = `${made} created in ${moment().format('MMM')}`;
    tile(d.md.length, 'notes', 'var(--nd-text)', desk ? () => this.plugin.activate(VIEW_CARDS, 'tab') : null, desk ? `${madeLine} · open the card explorer · line: notes created per day` : `${madeLine} · line: notes created per day`, this.perDay(d.md, (f) => f.stat.ctime));
    this.wordsEl = tile('…', 'words', 'var(--nd-text)');
    tile(d.links, 'links', 'var(--nd-info)', desk ? () => this.plugin.openGraph('notes') : null, desk ? 'Open the note graph' : null);
    tile(d.orphans.length, 'orphans', 'var(--nd-accent)', () => new FileListModal(this.plugin, d.orphans, 'Orphan notes — no links in or out').open(), 'Notes with no links in or out');
    tile(d.editedToday.length, 'edited today', 'var(--nd-go)', () => new FileListModal(this.plugin, d.editedToday, 'Edited today').open(), 'Line: notes edited per day', this.perDay(d.md, (f) => f.stat.mtime));
  }
  renderRecent() {
    const b = this.recent.body;
    b.empty();
    this.renderDoneLog(b);
    if (!this.plugin.activity.size) emptyState(b, 'Nothing done yet — completed work appears here');
  }
}

