/* ---- This week (1.8): the view. What's in it and why: week.js ----------------------------------------------------- */

class WeekView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.navigation = true; // part of the main pane's Back / Forward history
    this.plugin = plugin;
    this.offset = 0; // weeks from this one: 0, -1 … -WEEK_BACK
  }
  getViewType() {
    return VIEW_WEEK;
  }
  getDisplayText() {
    return 'This week';
  }
  getIcon() {
    return 'calendar-range';
  }
  /** Show a week (GGGG-WW, from a link; 2.0): this week back to WEEK_BACK weeks; a notice when it is further back. */
  showWeek(week) {
    const mon = moment(week, 'GGGG-WW').startOf('isoWeek');
    if (!mon.isValid()) return;
    const n = mon.diff(moment().startOf('isoWeek'), 'weeks');
    if (n < -WEEK_BACK) new Notice(`This week goes back ${WEEK_BACK} weeks, so week ${mon.isoWeek()} can't be shown: showing the oldest.`);
    this.offset = Math.max(-WEEK_BACK, Math.min(0, n));
    this.render();
  }
  /** For "Copy a link to this tab": the week shown, when it isn't this one (kernel links.js, 2.0). */
  linkState() {
    return this.offset ? { week: moment().startOf('isoWeek').add(this.offset, 'weeks').format('GGGG-WW') } : {};
  }
  /** The Time tab at this week's Monday (2.0). */
  async openTimeWeek(id) {
    await activateView(this.app, 'neon-time', 'tab');
    const v = this.app.workspace.getActiveViewOfType(ItemView);
    if (v && v.getViewType() === 'neon-time' && v.showWeek) v.showWeek(id.replace('-W', '-'), true);
  }
  async onOpen() {
    addHelpAction(this, 'dashboard');
    const root = this.contentEl;
    root.empty();
    root.addClass('nd-root', 'nd-week-view');
    this.inner = root.createDiv('nd-week-inner');
    const soon = debounce(() => this.render(), 1500, true);
    this.registerEvent(this.app.vault.on('modify', soon));
    this.registerEvent(this.app.vault.on('create', soon));
    this.registerEvent(this.app.vault.on('delete', soon));
    this.registerEvent(this.app.workspace.on('neon-deck:activity-changed', soon));
    this.render();
  }
  async onClose() {
    this.contentEl.empty();
  }
  render() {
    const el = this.inner;
    if (!el) return;
    const d = this.plugin.weekData(this.offset);
    this.data = d;
    el.empty();
    // header: ‹ Week 49 · 30 Nov – 6 Dec 2026 ›, back to this week, Save as note
    const bar = el.createDiv('nd-week-bar');
    const go = (n) => {
      this.offset = Math.max(-WEEK_BACK, Math.min(0, n));
      this.render();
    };
    const prev = button(bar, { icon: 'chevron-left', cls: 'nd-icon-btn', title: 'The week before', onClick: () => go(this.offset - 1) });
    prev.disabled = this.offset <= -WEEK_BACK;
    if (prev.disabled) tip(prev, `Five weeks back is as far as ticked tasks are kept`);
    const head = bar.createDiv('nd-week-head');
    head.createDiv({ cls: 'nd-week-title', text: `Week ${d.id.split('-W')[1]}` });
    head.createDiv({ cls: 'nd-week-dates', text: d.title });
    const next = button(bar, { icon: 'chevron-right', cls: 'nd-icon-btn', title: 'The week after', onClick: () => go(this.offset + 1) });
    next.disabled = this.offset >= 0;
    if (this.offset < 0) button(bar, { icon: 'calendar-check', text: 'This week', cls: 'nd-small', onClick: () => go(0) });
    bar.createDiv('nd-week-gap');
    button(bar, { icon: 'save', text: 'Save as note', title: 'Keep a copy in the review folder, with plain names instead of links', onClick: () => this.plugin.saveWeekNote(this.data) });
    el.createDiv({ cls: 'nd-week-line', text: d.line });

    const grid = el.createDiv('nd-week-grid');
    // Done: tasks ticked and projects closed, by day
    const done = widget(grid, 'nd-week-done', 'Done', 'check-check', 'Tasks ticked and projects closed');
    const n = d.days.reduce((k, g) => k + g.items.length, 0);
    done.badge.setText(n ? String(n) : '');
    if (!this.plugin.activity.size) emptyState(done.body, 'Turn on Tasks or Projects to see what was finished');
    else if (!n) emptyState(done.body, 'Nothing finished this week');
    const log = done.body.createDiv('nd-done-log');
    for (const g of d.days) {
      log.createDiv({ cls: 'nd-done-day', text: g.label });
      for (const x of g.items) {
        const r = log.createDiv('nd-done-row' + (x.open ? ' is-clickable' : ''));
        icon(r, x.kind === 'ticket' ? 'briefcase' : 'check', 'nd-ico nd-done-ico');
        r.createSpan({ cls: 'nd-done-text', text: x.text });
        if (x.kind === 'ticket' && x.label) r.createSpan({ cls: `nd-done-chip is-${x.status || 'done'}`, text: x.label });
        if (x.src) r.createSpan({ cls: 'nd-done-src', text: x.src });
        tip(r, x.text);
        if (x.open) clickable(r).addEventListener('click', (e) => x.open(e));
      }
    }
    // Time: the week's ring and legend, and its day bars, as the Time tab draws them (2.0, Kevin 16 Dec); each day opens
    // the Time tab on that day, the ring card at the week's Monday. Without the timeWeek service: bars by customer (1.8).
    const tw = this.plugin.services.get('timeWeek');
    const monday = moment().startOf('isoWeek').add(this.offset, 'weeks');
    if (tw) {
      const sum = tw.sum(monday);
      const tm = widget(grid, 'nd-week-time', 'Time', 'pie-chart', sum.target ? `${weekMin(sum.total)} of ${weekMin(sum.target)}` : `${weekMin(sum.total)} worked`);
      tm.body.addClass('tm-today');
      tw.ring(tm.body, sum, 150);
      tw.legend(tm.body.createDiv('tm-legend'), sum);
      clickable(tm.head).addEventListener('click', () => this.openTimeWeek(d.id));
      tip(tm.head, 'Open the Time tab at this week');
      const days = widget(grid, 'nd-week-days', `Week ${d.id.split('-W')[1]}`, 'calendar-days', 'click a day to open it');
      days.body.addClass('tm-week');
      tw.strip(days.body, monday);
    } else if (d.time) {
      const tm = widget(grid, 'nd-week-time', 'Time', 'clock', `${weekMin(d.time.total)} worked`);
      if (!d.time.rows.length) emptyState(tm.body, 'No time recorded this week');
      const max = Math.max(1, ...d.time.rows.map((r) => r.min));
      for (const r of d.time.rows) {
        const row = tm.body.createDiv('nd-week-bar-row');
        row.createSpan({ cls: 'nd-week-bar-label', text: r.label });
        const track = row.createDiv('nd-week-bar-track');
        track.createDiv('nd-week-bar-fill').style.setProperty('--w', `${Math.round((r.min / max) * 100)}%`);
        row.createSpan({ cls: 'nd-week-bar-min', text: weekMin(r.min) });
      }
    }
    const notes = (cls, title, ic, sub, list) => {
      const c = widget(grid, cls, title, ic, sub);
      c.badge.setText(list.length ? String(list.length) : '');
      if (!list.length) return void emptyState(c.body, 'None');
      const box = c.body.createDiv('nd-inbox');
      for (const nt of list.slice(0, 100)) {
        // the name, and its folder underneath
        const r = box.createDiv('nd-inbox-row nd-week-note');
        const txt = r.createDiv('nd-week-note-txt');
        txt.createDiv({ cls: 'nd-inbox-name', text: nt.name });
        txt.createDiv({ cls: 'nd-week-note-folder', text: nt.folder || '/' });
        tip(r, nt.file.path);
        clickable(r).addEventListener('click', (e) => openFile(this.app, nt.file, e));
        hoverPreview(this.app, r, nt.file);
      }
      if (list.length > 100) box.createDiv({ cls: 'nd-muted', text: `and ${list.length - 100} more` });
    };
    notes('nd-week-new', 'New notes', 'file-plus', 'Created this week', d.created);
    notes('nd-week-edited', d.editedNote, 'file-pen', this.offset ? 'Edited since may have moved them on' : 'Changed this week, not new', d.edited);
  }
}

Object.assign(NeonDeck.prototype, {
  openWeek() {
    return this.activate(VIEW_WEEK, 'tab');
  },
  /** Everything the view and the saved copy show for a week (offset: weeks from this one). */
  weekData(offset = 0) {
    const start = moment().startOf('isoWeek').add(offset, 'weeks');
    const end = start.clone().add(7, 'days');
    const a = start.valueOf();
    const b = end.valueOf();
    const items = [];
    for (const [id, fn] of this.activity) {
      try {
        for (const x of fn(start) || []) if (x && x.t >= a && x.t < b && (x.kind !== 'ticket' || x.status !== 'waiting')) items.push(x);
      } catch (e) {
        console.error(`${appName()} – Dashboard: week ${id}`, e);
      }
    }
    const days = weekDays(items).map((g) => ({ ...g, label: moment(g.day, 'YYYY-MM-DD').format('dddd D MMM') }));
    const timeRange = this.services.get('timeRange');
    let time = null;
    try {
      time = timeRange ? timeRange(start, end) : null;
    } catch (e) {
      console.error(`${appName()} – Dashboard: week time`, e);
    }
    const md = this.includedNotes();
    const inWeek = (t) => t >= a && t < b;
    const entry = (f) => ({ file: f, name: f.basename, folder: f.parent && f.parent.path !== '/' ? f.parent.path : '' });
    const born = new Map(md.map((f) => [f, weekCreated((this.app.metadataCache.getFileCache(f) || {}).frontmatter, f.stat.ctime)])); // 2.0: created property first
    const created = md.filter((f) => inWeek(born.get(f))).sort((x, y) => born.get(y) - born.get(x)).map(entry);
    const edited = md.filter((f) => inWeek(f.stat.mtime) && !inWeek(born.get(f))).sort((x, y) => y.stat.mtime - x.stat.mtime).map(entry);
    const last = end.clone().subtract(1, 'day');
    return {
      id: start.format('GGGG-[W]WW'),
      title: `${start.format(start.isSame(last, 'month') ? 'D' : 'D MMM')} – ${last.format('D MMM YYYY')}`,
      line: this.weekLine(start, end),
      days,
      time,
      created,
      edited,
      editedNote: offset ? 'Last edited that week' : 'Edited notes',
    };
  },
  /** Save as note: a copy in the review folder, plain names, opened in a tab. */
  async saveWeekNote(d) {
    if (!d) return;
    try {
      const folder = this.reviewFolder();
      await ensureFolder(this.app, folder);
      const f = await createUnique(this.app, folder, `${d.id} Review`, weekMarkdown(d));
      new Notice(`Saved ${f.path}`);
      openInTab(this.app, f);
    } catch (e) {
      if (!(e && e.neonReadOnly)) {
        console.error(`${appName()} – Dashboard: save week`, e);
        new Notice('Could not save the week');
      }
    }
  },
});
