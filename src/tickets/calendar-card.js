/* ---- The Calendar card (1.15.0) -----------------------------------------------------------------------------------
 * Two weeks of days from this week's Monday (four at a press of the 2w / 4w button), every dated task as a marker on
 * its day (src/shared/cal-marks.js), one per task and day. Hover a marker for the task, click to open its note at the line, right-click (press
 * and hold on a phone or tablet) for a menu: the details, Open, Open in Planning. A busy day shows its first markers
 * and "+N"; the day's number lists them all. Days off (weekends, the base folder's Holidays note) are shaded. On a
 * narrow card the days are a list instead of a grid. Which range, filter and "show done" are remembered per device. */

const CAL_STORE = 'neon-work-calendar';

Object.assign(NeonProjects.prototype, {
  /** The saved choices on this device: { weeks: 2 | 4, which, done }. */
  calPrefs() {
    const v = calLoadPrefs(this.app, CAL_STORE) || {};
    return { weeks: v.weeks === 4 ? 4 : 2, which: ['projects', 'other'].includes(v.which) ? v.which : 'all', done: !!v.done };
  },
  /** Open an entry's note at its line (Ctrl / Cmd: a new tab). */
  calOpen(e, evt) {
    if (e.file) openFile(this.app, e.file, evt, e.line == null ? undefined : e.line);
  },
  /** The entry's menu: its details (not clickable), Open, and Open in Planning for a project's. */
  calMenu(e, evt) {
    evt.preventDefault();
    const m = new Menu();
    for (const line of calEntryText(e).split('\n')) m.addItem((i) => i.setTitle(line).setDisabled(true));
    m.addSeparator();
    m.addItem((i) => i.setTitle('Open').setIcon('file-text').onClick(() => this.calOpen(e)));
    if (e.scope) m.addItem((i) => i.setTitle('Open in Planning').setIcon('layout-dashboard').onClick(() => this.openPlan(e.scope, 'gantt')));
    m.showAtMouseEvent(evt);
  },
  /** A marker that acts: hover text, click to open, right-click / long press for the menu. */
  calMarkEl(parent, e, size) {
    const wrap = parent.createSpan({ cls: 'nc-mark-wrap' });
    calDrawMark(wrap, e, size);
    tip(wrap, calEntryText(e));
    clickable(wrap, { label: calEntryText(e).split('\n').slice(0, 2).join(', ') }).addEventListener('click', (evt) => this.calOpen(e, evt));
    wrap.addEventListener('contextmenu', (evt) => this.calMenu(e, evt));
    return wrap;
  },
  /** A day's entries as a menu (the day's number, or "+N"): each one opens. */
  calDayMenu(day, list, evt) {
    evt.preventDefault();
    const m = new Menu();
    m.addItem((i) => i.setTitle(calDayLabel(day, moment().format('YYYY-MM-DD'))).setDisabled(true));
    for (const e of list) m.addItem((i) => i.setTitle(`${calMarkSign(e.mark)} ${e.text}${e.project ? ` · ${e.project}` : ''}`).onClick(() => this.calOpen(e)));
    m.showAtMouseEvent(evt);
  },
  /** Redraw on any note change (while shown), project changes, a new day; → destroy. */
  calLive(card, render) {
    const soon = debounce(() => card.w.isConnected && (card.w.offsetParent ? render() : (card.stale = true)), 1500, true);
    const ref = this.app.metadataCache.on('changed', soon);
    const off = this.onChange(soon);
    let day = moment().format('YYYY-MM-DD');
    const timer = window.setInterval(() => {
      const now = moment().format('YYYY-MM-DD');
      if (now !== day || (card.stale && card.w.offsetParent)) (day = now), (card.stale = false), render();
    }, 60 * 1000);
    return {
      destroy: () => {
        this.app.metadataCache.offref(ref);
        off();
        window.clearInterval(timer);
      },
    };
  },

  mountCalendar(card) {
    const prefs = this.calPrefs();
    let anchor = moment().format('YYYY-MM-DD');
    const body = card.body;
    body.addClass('nc-cal-body');
    button(card.actions, { icon: 'chevron-left', cls: 'nd-icon-btn', title: 'Earlier', onClick: () => ((anchor = ymdAdd(anchor, -7 * prefs.weeks)), render()) });
    const now = button(card.actions, { icon: 'calendar-check', cls: 'nd-icon-btn', title: 'Back to this week', onClick: () => ((anchor = moment().format('YYYY-MM-DD')), render()) });
    button(card.actions, { icon: 'chevron-right', cls: 'nd-icon-btn', title: 'Later', onClick: () => ((anchor = ymdAdd(anchor, 7 * prefs.weeks)), render()) });
    const span = button(card.actions, { text: '2w', cls: 'nd-icon-btn nc-weeks', title: 'Show 2 or 4 weeks', onClick: () => ((prefs.weeks = prefs.weeks === 2 ? 4 : 2), calSavePrefs(this.app, CAL_STORE, prefs), render()) });
    const filterBtn = button(card.actions, { icon: 'filter', cls: 'nd-icon-btn', title: 'Which tasks', onClick: (evt) => calFilterMenu(prefs, evt, () => (calSavePrefs(this.app, CAL_STORE, prefs), render())) });
    let token = 0;
    let entries = null;
    let workCal = planCal();
    const ro = new ResizeObserver(() => entries && draw());
    ro.observe(body);
    const sub = card.head.querySelector('.nd-card-sub');

    const draw = () => {
      const today = moment().format('YYYY-MM-DD');
      const range = calRange(anchor, prefs.weeks);
      span.querySelector('.nd-btn-label').setText(`${prefs.weeks}w`);
      now.toggleClass('is-active', range.days.includes(today));
      const shown = calFilter(entries, prefs);
      const days = calByDay(shown, range.from, range.to);
      const over = shown.filter((e) => e.late === 'overdue' && e.date >= range.from && e.date <= range.to).length;
      card.badge.setText(over ? String(over) : '');
      card.w.toggleClass('has-overdue', !!over);
      if (sub) sub.setText(`${calDayLabel(range.from, '')} – ${calDayLabel(range.to, '')}${prefs.which === 'all' ? '' : prefs.which === 'projects' ? ' · projects' : ' · outside projects'}`);
      body.empty();
      // 1.16: say when the card is filtered, with Show all (calFilterMark)
      calFilterMark(filterBtn, body.createDiv('nd-filter-bar'), prefs, () => ((prefs.which = 'all'), calSavePrefs(this.app, CAL_STORE, prefs), render()));
      const narrow = NEON_MOBILE.phone || body.clientWidth < 420;
      if (narrow) return this.calDrawList(body, range.days, days, today, workCal);
      const grid = body.createDiv({ cls: `nc-grid is-w${prefs.weeks}` });
      for (const d of range.days.slice(0, 7)) grid.createDiv({ cls: 'nc-dow', text: PLAN_DOW_FULL[planDow(d)].slice(0, 3) });
      const limit = prefs.weeks === 2 ? 14 : 7;
      for (const d of range.days) {
        const list = days.get(d) || [];
        const off = workCal.off(d);
        const cell = grid.createDiv({ cls: 'nc-day' + (d === today ? ' is-today' : '') + (d < today ? ' is-past' : '') + (off ? ' is-off' : '') });
        const dt = new Date(`${d}T00:00:00Z`);
        const first = d === range.from || dt.getUTCDate() === 1;
        const num = cell.createDiv({ cls: 'nc-num', text: first ? calDayLabel(d, '').split(' ').slice(1).join(' ') : String(dt.getUTCDate()) });
        if (off && workCal.work.has(planDow(d))) tip(num, off); // a holiday's name (weekends need no telling)
        if (list.length) {
          clickable(num, { label: `${calDayLabel(d, today)}: ${list.length} dates` }).addEventListener('click', (evt) => this.calDayMenu(d, list, evt));
          num.addEventListener('contextmenu', (evt) => this.calDayMenu(d, list, evt));
        }
        const marks = cell.createDiv('nc-marks');
        for (const e of list.slice(0, limit)) this.calMarkEl(marks, e, prefs.weeks === 2 ? 12 : 11);
        if (list.length > limit) {
          const more = marks.createSpan({ cls: 'nc-more', text: `+${list.length - limit}` });
          tip(more, list.slice(limit).map((e) => `${calMarkSign(e.mark)} ${e.text}`).join('\n'));
          clickable(more).addEventListener('click', (evt) => this.calDayMenu(d, list, evt));
        }
      }
      if (!shown.length) body.createDiv({ cls: 'nc-empty', text: 'No dated tasks: add 🛫, ⏳ or 📅 dates to tasks, or a due date to a project' });
    };
    const render = async () => {
      const my = ++token;
      const [all, cal] = await Promise.all([this.collectCalendar(), this.calWorkCalendar()]);
      if (my !== token || !body.isConnected) return;
      entries = all;
      workCal = cal || planCal();
      draw();
    };
    const live = this.calLive(card, render);
    render().catch((e) => console.error(`${appName()} – Calendar`, e));
    return { destroy: () => (ro.disconnect(), live.destroy()) };
  },
  /** The range as a list of days (narrow cards, phones): each day with its entries, empty days left out. */
  calDrawList(body, dates, days, today, workCal) {
    const list = body.createDiv('nc-list');
    let any = false;
    for (const d of dates) {
      const items = days.get(d);
      if (!items || !items.length) continue;
      any = true;
      list.createDiv({ cls: 'nc-list-day' + (d === today ? ' is-today' : '') + (workCal.off(d) ? ' is-off' : ''), text: calDayLabel(d, today) });
      for (const e of items) this.calRow(list, e);
    }
    if (!any) list.createDiv({ cls: 'nc-empty', text: 'Nothing dated in these weeks' });
  },
  /** One entry as a row: marker, text, and its project or note. Click opens; right-click / long press: the menu. */
  calRow(parent, e) {
    const row = parent.createDiv({ cls: 'nc-row' + (e.late ? ` is-late-${e.late}` : '') + (e.kind === 'done' || e.kind === 'cancelled' ? ' is-closed' : '') });
    calDrawMark(row.createSpan('nc-row-mark'), e, 12);
    const main = row.createDiv('nc-row-main');
    main.createDiv({ cls: 'nc-row-text', text: e.text });
    const meta = [calMarkLabel(e.mark), e.project || e.note].filter(Boolean).join(' · ');
    main.createDiv({ cls: 'nc-row-meta', text: meta });
    tip(row, calEntryText(e));
    clickable(row).addEventListener('click', (evt) => this.calOpen(e, evt));
    row.addEventListener('contextmenu', (evt) => this.calMenu(e, evt));
    return row;
  },
});
