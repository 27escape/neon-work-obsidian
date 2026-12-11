/* ---- The Calendar card (1.15.0) -----------------------------------------------------------------------------------
 * Two weeks of days from this week's Monday (four at a press of the 2w / 4w button), every dated task as a marker on
 * its day (calendar-data.js), one per task and day. Hover a marker for the task, click to open its note at the line, right-click (press
 * and hold on a phone or tablet) for a menu: the details, Open, Open in Planning. A busy day shows its first markers
 * and "+N"; the day's number lists them all. Days off (weekends, the base folder's Holidays note) are shaded. On a
 * narrow card the days are a list instead of a grid. Which range, filter and "show done" are remembered per device. */

const CAL_STORE = 'neon-work-calendar';
const CAL_SHAPES = {
  start: (s) => s.createSvg('circle', { attr: { cx: 6, cy: 6, r: 4.6 } }),
  scheduled: (s) => s.createSvg('rect', { attr: { x: 1.6, y: 1.6, width: 8.8, height: 8.8, rx: 1 } }),
  due: (s) => s.createSvg('polygon', { attr: { points: '6,1 11.2,10.6 0.8,10.6' } }),
  milestone: (s) => s.createSvg('polygon', { attr: { points: '6,0.6 11.4,6 6,11.4 0.6,6' } }),
  done: (s) => s.createSvg('circle', { attr: { cx: 6, cy: 6, r: 5.2 } }),
};

/** One marker: its shape filled with the state's colour, ringed in red (overdue) or amber (late start). */
function calDrawMark(parent, e, size = 11) {
  const svg = parent.createSvg('svg', { cls: ['nc-mark', `is-${e.mark}`, `np-k-${e.kind}`], attr: { viewBox: '0 0 12 12', width: size, height: size, 'aria-hidden': 'true' } });
  const fill = planColour(e.kind);
  const ring = e.late ? planLateColour(e.late === 'start' ? 'start' : 'overdue') : null;
  if (e.mark === 'project') {
    // a project's own date: a diamond outline with a small one inside, so it doesn't read as a milestone
    svg.createSvg('polygon', { attr: { points: '6,0.9 11.1,6 6,11.1 0.9,6', fill: 'none', stroke: ring || fill, 'stroke-width': ring ? 2 : 1.6 } });
    svg.createSvg('polygon', { attr: { points: '6,3.6 8.4,6 6,8.4 3.6,6', fill } });
    return svg;
  }
  const shape = (CAL_SHAPES[e.mark] || CAL_SHAPES.due)(svg);
  if (e.kind === 'cancelled') shape.setAttrs({ fill: 'none', stroke: fill, 'stroke-width': 1.4 });
  else shape.setAttrs({ fill, stroke: ring || planMix(fill, '#000000', 0.35), 'stroke-width': ring ? 2 : 0.8 });
  // done: a tick on the circle, so it isn't read as a start
  if (e.mark === 'done') svg.createSvg('polyline', { attr: { points: '3.3,6.2 5.3,8.1 8.8,4.2', fill: 'none', stroke: '#ffffff', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } });
  return svg;
}

Object.assign(NeonProjects.prototype, {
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
    if (e.scope) m.addItem((i) => i.setTitle('Open in Planning').setIcon('calendar-range').onClick(() => this.openPlan(e.scope, 'gantt')));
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
  /** The saved choices on this device: { weeks: 2 | 4, which, done }. */
  calPrefs() {
    let v = null;
    try {
      v = JSON.parse((this.app.loadLocalStorage && this.app.loadLocalStorage(CAL_STORE)) || 'null');
    } catch (e) {
      v = null;
    }
    return { weeks: v && v.weeks === 4 ? 4 : 2, which: v && ['projects', 'other'].includes(v.which) ? v.which : 'all', done: !!(v && v.done) };
  },
  calSavePrefs(p) {
    try {
      if (this.app.saveLocalStorage) this.app.saveLocalStorage(CAL_STORE, JSON.stringify(p));
    } catch (e) {
      /* this device keeps no choices */
    }
  },
  /** The filter menu (shared with Next 7 days): all / project / other tasks, and show done. */
  calFilterMenu(prefs, evt, redraw) {
    const m = new Menu();
    for (const [v, label] of [['all', 'All tasks'], ['projects', 'Project tasks and dates'], ['other', 'Tasks outside projects']]) m.addItem((i) => i.setTitle(label).setChecked(prefs.which === v).onClick(() => ((prefs.which = v), this.calSavePrefs(prefs), redraw())));
    m.addSeparator();
    m.addItem((i) => i.setTitle('Show done and cancelled').setChecked(prefs.done).onClick(() => ((prefs.done = !prefs.done), this.calSavePrefs(prefs), redraw())));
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
    const span = button(card.actions, { text: '2w', cls: 'nd-icon-btn nc-weeks', title: 'Show 2 or 4 weeks', onClick: () => ((prefs.weeks = prefs.weeks === 2 ? 4 : 2), this.calSavePrefs(prefs), render()) });
    button(card.actions, { icon: 'filter', cls: 'nd-icon-btn', title: 'Which tasks', onClick: (evt) => this.calFilterMenu(prefs, evt, render) });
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
