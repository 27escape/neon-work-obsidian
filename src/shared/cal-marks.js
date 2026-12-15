/* ---- Calendar markers (1.15.0; shared since 1.15.1): the Calendar card (Projects) and the Tasks card ---------------
 * Every task with a date as markers on its days: ● 🛫 start, ■ ⏳ scheduled, ▲ 📅 due, ✓ ✅ done, ◆ a milestone,
 * ◇ a project's own due date (and, on the Tasks card's All view, · a task with no date); a task with several dates on
 * one day has one marker there (CAL_KEEP). Paused tasks ([~]) aren't shown. A marker is filled with Planning's fixed
 * state colour (plan-colours.js), never the theme's; a ring shows lateness in Planning's colours too: red on an
 * overdue due date (or milestone or project), amber on a start or scheduled date that has passed without the task
 * starting. Only written dates: no forecasts. Pure apart from calDrawMark (an SVG) and the saved choices. */

// [mark, label, sign]: the order a day lists them in (the most pressing first)
const CAL_MARKS = [
  ['milestone', 'Milestone', '◆'],
  ['project', 'Project due', '◇'],
  ['due', 'Due', '▲'],
  ['scheduled', 'Scheduled', '■'],
  ['start', 'Start', '●'],
  ['done', 'Done', '✓'], // only shown with "show done"
  ['none', 'No date', '·'], // the Tasks card's All view: an open task without dates
];
// when one task has several dates on the same day, the one marker it keeps (11 Dec): done, then the commitment (due),
// then when it was meant to be worked on (scheduled), then the start; the others are named in its hover text
const CAL_KEEP = ['done', 'milestone', 'due', 'scheduled', 'start'];
const CAL_MARK_ORDER = new Map(CAL_MARKS.map(([m], i) => [m, i]));
const calMarkLabel = (mark) => (CAL_MARKS.find((x) => x[0] === mark) || CAL_MARKS[2])[1];
const calMarkSign = (mark) => (CAL_MARKS.find((x) => x[0] === mark) || CAL_MARKS[2])[2];
const CAL_KIND_LABEL = Object.fromEntries(PLAN_KINDS.map(([k, l]) => [k, l]));

/** The Monday of a date's week (pure). */
const calMonday = (ymd) => ymdAdd(ymd, -((planDow(ymd) + 6) % 7));
/** The days a card shows (pure): weeks whole weeks from the Monday of anchor's week. → { from, to, days: [ymd] } */
function calRange(anchor, weeks = 2) {
  const from = calMonday(anchor);
  const days = [];
  for (let i = 0; i < weeks * 7; i++) days.push(ymdAdd(from, i));
  return { from, to: days[days.length - 1], days };
}

/** A task's state from its checkbox alone, for tasks outside projects (pure): Planning's kinds. */
function calPlainKind(t) {
  if (t.status === 'cancelled') return 'cancelled';
  if (t.status === 'done') return 'done';
  if (t.status === 'paused') return 'paused';
  if (t.status === 'doing') return 'doing';
  return t.flagged ? 'blocked' : 'ready';
}

/**
 * A task's markers (pure): [{ date, mark, kind, late, also }], one per day. kind: its state (Planning's kinds); late:
 * 'overdue' on an open task's passed due date, 'start' on a passed start or scheduled date it hasn't started by, else
 * null; also: the other dates the task has that day, which the marker stands for too. calm: no lateness at all (a
 * closed project's tasks). A paused task ([~], or a summary whose subtasks all are) has none.
 */
function calMarkers(t, kind, today, calm = false) {
  if (kind === 'paused') return []; // [~] paused (maybe never): off the calendar, as it is off Planning's schedule (11 Dec)
  const open = !planClosed(t) && kind !== 'paused' && kind !== 'done' && kind !== 'cancelled' && !calm;
  const out = [];
  if (t.done && kind === 'done') out.push({ date: t.done, mark: 'done', kind, late: null });
  if (t.milestone) {
    const date = t.due || t.scheduled || t.start;
    if (date) out.push({ date, mark: 'milestone', kind, late: open && date < today ? 'overdue' : null });
    return calOnePerDay(out);
  }
  const lateStart = open && t.status === 'todo';
  if (t.start) out.push({ date: t.start, mark: 'start', kind, late: lateStart && t.start < today ? 'start' : null });
  if (t.scheduled) out.push({ date: t.scheduled, mark: 'scheduled', kind, late: lateStart && t.scheduled < today ? 'start' : null });
  if (t.due) out.push({ date: t.due, mark: 'due', kind, late: open && t.due < today ? 'overdue' : null });
  return calOnePerDay(out);
}
/** One marker per day (pure): the first in CAL_KEEP's order stays, the rest go into its also; its lateness is the
 *  worst of them (an overdue due date outranks a late start). In date order. */
function calOnePerDay(marks) {
  const byDay = new Map();
  for (const m of marks.sort((a, b) => CAL_KEEP.indexOf(a.mark) - CAL_KEEP.indexOf(b.mark))) {
    const kept = byDay.get(m.date);
    if (!kept) byDay.set(m.date, { ...m, also: [] });
    else {
      kept.also.push(m.mark);
      if (m.late === 'overdue' || (m.late && !kept.late)) kept.late = m.late;
    }
  }
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** The order markers are listed in (pure): overdue first, then by mark (milestones … starts), then by text. */
function calOrder(a, b) {
  const late = (x) => (x.late === 'overdue' ? 0 : x.late ? 1 : 2);
  return late(a) - late(b) || CAL_MARK_ORDER.get(a.mark) - CAL_MARK_ORDER.get(b.mark) || String(a.text).localeCompare(String(b.text));
}

/**
 * Which entries a card shows (pure). which: 'all' | 'projects' (project tasks and project dates) | 'other' (tasks
 * outside projects); done: whether done and cancelled tasks are shown.
 */
function calFilter(entries, { which = 'all', done = false } = {}) {
  return entries.filter((e) => (done || (e.kind !== 'done' && e.kind !== 'cancelled')) && (which === 'all' || (which === 'projects') === !!e.project));
}

/** The entries of each day from..to, in calOrder (pure): Map ymd → [entry]. */
function calByDay(entries, from, to) {
  const out = new Map();
  for (const e of entries) {
    if (e.date < from || e.date > to) continue;
    if (!out.has(e.date)) out.set(e.date, []);
    out.get(e.date).push(e);
  }
  for (const list of out.values()) list.sort(calOrder);
  return out;
}

/**
 * The Next 7 days card's groups (pure): overdue first (each task once, by its passed due date, oldest first), then
 * today and the six days after it, each with its entries (empty days left out). → [{ key, label, date, entries }]
 */
function calNextGroups(entries, today, n = 7) {
  const groups = [];
  const seen = new Set();
  const over = entries
    .filter((e) => e.late === 'overdue' && e.date < today)
    .sort((a, b) => a.date.localeCompare(b.date) || calOrder(a, b))
    .filter((e) => (seen.has(e.key) ? false : seen.add(e.key)));
  if (over.length) groups.push({ key: 'overdue', label: 'Overdue', date: null, entries: over });
  const days = calByDay(entries, today, ymdAdd(today, n - 1));
  for (let i = 0; i < n; i++) {
    const d = ymdAdd(today, i);
    const list = days.get(d);
    if (list && list.length) groups.push({ key: d, label: calDayLabel(d, today), date: d, entries: list });
  }
  return groups;
}
/** "Today", "Tomorrow", else the weekday and date: "Wed 16 Dec" (pure); without today, always the date. */
function calDayLabel(d, today) {
  if (today && d === today) return 'Today';
  if (today && d === ymdAdd(today, 1)) return 'Tomorrow';
  const dt = new Date(`${d}T00:00:00Z`);
  return `${PLAN_DOW_FULL[dt.getUTCDay()].slice(0, 3)} ${dt.getUTCDate()} ${dt.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })}`;
}

/** The hover text of an entry (pure): its text, what the date is, where it is and how it stands. */
function calEntryText(e) {
  const where = e.project ? `${e.project}${e.note && e.note !== e.project ? ` · ${e.note}` : ''}` : e.note || '';
  const state = e.mark === 'project' ? `Project: ${e.status || 'no status'}` : CAL_KIND_LABEL[e.kind] || '';
  const late = e.late === 'overdue' ? 'overdue' : e.late === 'start' ? 'late start' : '';
  const also = (e.also || []).length ? ` (also ${e.also.map((m) => calMarkLabel(m).toLowerCase()).join(', ')})` : '';
  return [e.text, `${calMarkSign(e.mark)} ${calMarkLabel(e.mark)}${also}${e.date ? ` ${calDayLabel(e.date, '')}` : ''}`, where, [state, late].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
}

const CAL_SHAPES = {
  start: (s) => s.createSvg('circle', { attr: { cx: 6, cy: 6, r: 4.6 } }),
  scheduled: (s) => s.createSvg('rect', { attr: { x: 1.6, y: 1.6, width: 8.8, height: 8.8, rx: 1 } }),
  due: (s) => s.createSvg('polygon', { attr: { points: '6,1 11.2,10.6 0.8,10.6' } }),
  milestone: (s) => s.createSvg('polygon', { attr: { points: '6,0.6 11.4,6 6,11.4 0.6,6' } }),
  done: (s) => s.createSvg('circle', { attr: { cx: 6, cy: 6, r: 5.2 } }),
  none: (s) => s.createSvg('circle', { attr: { cx: 6, cy: 6, r: 2.8 } }),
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


/**
 * The one marker of a task's row on the Tasks card's All view (pure): its due date's, else its scheduled date's,
 * else its start's, else a dot for no date; with the worst lateness of all its dates. null for a paused task.
 */
function calTaskMark(t, kind, today) {
  if (kind === 'paused') return null;
  const all = calMarkers(t, kind, today).filter((m) => m.mark !== 'done');
  if (!all.length) return { date: null, mark: 'none', kind, late: null, also: [] };
  const rank = (m) => ['milestone', 'due', 'scheduled', 'start'].indexOf(m.mark);
  const top = all.slice().sort((x, y) => rank(x) - rank(y))[0];
  const late = all.some((x) => x.late === 'overdue') ? 'overdue' : all.some((x) => x.late) ? 'start' : null;
  return { ...top, late };
}

/** A card's choices saved on this device (Obsidian's local storage), or null. */
function calLoadPrefs(app, key) {
  try {
    return JSON.parse((app.loadLocalStorage && app.loadLocalStorage(key)) || 'null');
  } catch (e) {
    return null;
  }
}
function calSavePrefs(app, key, prefs) {
  try {
    if (app.saveLocalStorage) app.saveLocalStorage(key, JSON.stringify(prefs));
  } catch (e) {
    /* this device keeps no choices */
  }
}
/** The filter menu: all / project / other tasks, and show done (prefs.which, prefs.done); changed() after a pick. */
/** What a filtered card is showing, for its bar ('' when it shows all tasks) (pure, 1.16). */
/** The filter's choices (Kevin, 15 Dec: all tasks, project tasks, non-project tasks). */
const CAL_WHICH = [['all', 'All tasks'], ['projects', 'Project tasks'], ['other', 'Non-project tasks']];
const calFilterText = (prefs) => (prefs.which === 'projects' ? 'Only project tasks' : prefs.which === 'other' ? 'Only non-project tasks' : '');
/**
 * Make a card's filter obvious (Kevin, 15 Dec): the funnel button is marked and a bar above the list says what it
 * shows, with Show all to clear it. bar: an element above the list; reset(): set the filter back to all and redraw.
 */
function calFilterMark(btn, bar, prefs, reset) {
  const text = calFilterText(prefs);
  if (btn) btn.toggleClass('is-filtered', !!text);
  bar.empty();
  bar.toggle(!!text);
  if (!text) return;
  bar.createSpan({ text });
  const all = bar.createSpan({ cls: 'nd-filter-all', text: 'Show all' });
  clickable(all).addEventListener('click', () => reset());
}
function calFilterMenu(prefs, evt, changed, doneTitle = 'Show done and cancelled') {
  const m = new Menu();
  for (const [v, label] of CAL_WHICH) m.addItem((i) => i.setTitle(label).setChecked(prefs.which === v).onClick(() => ((prefs.which = v), changed())));
  if (doneTitle) {
    m.addSeparator();
    m.addItem((i) => i.setTitle(doneTitle).setChecked(prefs.done).onClick(() => ((prefs.done = !prefs.done), changed())));
  }
  m.showAtMouseEvent(evt);
}
