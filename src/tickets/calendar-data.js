/* ---- The Calendar and Next 7 days cards (1.15.0): what they show -----------------------------------------------
 * Every task with a date, in a project or not, as markers on its days: ● 🛫 start, ■ ⏳ scheduled, ▲ 📅 due,
 * ✓ ✅ done, ◆ a milestone, ◇ a project's own due date; a task with several dates on one day has one marker there
 * (CAL_KEEP). Paused tasks ([~]) aren't shown. A marker is filled with Planning's fixed state colour (plan-colours.js),
 * never the theme's; a ring shows lateness in Planning's colours too: red on an overdue due date (or milestone or
 * project), amber on a start or scheduled date that has passed without the task starting. Project tasks get their
 * state as Planning works it out (what they wait for); other tasks from their checkbox. Only written dates are shown:
 * no forecasts. Read only. The cards themselves: calendar-card.js and calendar-next.js. */

// [mark, label, sign]: the order a day lists them in (the most pressing first)
const CAL_MARKS = [
  ['milestone', 'Milestone', '◆'],
  ['project', 'Project due', '◇'],
  ['due', 'Due', '▲'],
  ['scheduled', 'Scheduled', '■'],
  ['start', 'Start', '●'],
  ['done', 'Done', '✓'], // only shown with "show done"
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
  return [e.text, `${calMarkSign(e.mark)} ${calMarkLabel(e.mark)}${also} ${calDayLabel(e.date, '')}`, where, [state, late].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
}

Object.assign(NeonProjects.prototype, {
  /**
   * Every dated entry for the Calendar cards: project tasks (state from their plan), projects' own due dates and
   * other tasks with the task tag or an id (state from the checkbox; in the Todo note or a note tagged “tasks”,
   * every checkbox counts, as on the Tasks card). Closed projects are left out. Plans are cached until a project
   * note changes (calCache, cleared with the plan counts); other notes by their last change.
   */
  collectCalendar() {
    // the Calendar and Next 7 days ask at the same moment: one read for both
    if (this.calRun && Date.now() - this.calRun.at < 1000) return this.calRun.job;
    const job = this.calCollect();
    this.calRun = { at: Date.now(), job };
    return job;
  },
  async calCollect() {
    const app = this.app;
    const today = moment().format('YYYY-MM-DD');
    const out = [];
    const inProjects = new Set();
    if (!this.calCache) this.calCache = new Map();
    for (const p of this.collectProjects()) {
      const scope = this.planScope(p);
      for (const f of planScopeFiles(app, scope)) inProjects.add(f.path);
      const stage = projectStage(p);
      if (stage === 'done' || stage === 'cancelled') continue;
      const base = { project: p.title, customer: p.customer || '', scope, status: p.statusRaw };
      const due = p.due ? p.due.format('YYYY-MM-DD') : null;
      if (due) out.push({ ...base, key: `project:${p.file.path}`, date: due, mark: 'project', kind: PLAN_STAGE_KIND[stage] || 'ready', late: due < today ? 'overdue' : null, text: `${p.title} due`, note: p.file.basename, file: p.file, line: null });
      const key = `${scope.kind}:${scope.path}`;
      if (!this.calCache.has(key)) this.calCache.set(key, planCollect(app, scope, { neighbours: false }).catch(() => []));
      const tasks = await this.calCache.get(key);
      const { byId } = planIndex(tasks);
      for (const t of tasks) {
        if (t.external || !(t.due || t.start || t.scheduled || t.done)) continue;
        const kind = planBarKind(t, planState(t, byId, today));
        for (const m of calMarkers(t, kind, today)) out.push({ ...base, ...m, key: `${t.file.path}:${t.line}`, text: planText(t.raw) || t.raw, note: t.file.basename, file: t.file, line: t.line });
      }
    }
    out.push(...(await this.calOtherTasks(inProjects, today)));
    return out;
  },
  /** Dated tasks outside projects (see collectCalendar). */
  async calOtherTasks(inProjects, today) {
    const app = this.app;
    const tasksPlugin = neonPlugin(app, 'neon-tasks');
    const todo = tasksPlugin && tasksPlugin.quickPath ? tasksPlugin.quickPath() : '';
    const deck = neonPlugin(app, 'neon-deck');
    if (!this.calFiles) this.calFiles = new Map(); // path → { mtime, tasks }
    const out = [];
    const live = new Set();
    for (const { file: f, cache } of noteIndex(app).entries()) {
      if (inProjects.has(f.path) || !cache || !cache.listItems || !cache.listItems.some((li) => li.task !== undefined)) continue;
      if (planScopeOf(app, f, cache) || (deck && deck.isExcluded && deck.isExcluded(f))) continue;
      live.add(f.path);
      let hit = this.calFiles.get(f.path);
      if (!hit || hit.mtime !== f.stat.mtime) {
        const all = f.path === todo || !!(tasksPlugin && tasksPlugin.isTaskSource && tasksPlugin.isTaskSource(f, cache));
        const lines = (await app.vault.cachedRead(f)).split('\n');
        const tasks = [];
        for (const li of cache.listItems) {
          if (li.task === undefined) continue;
          const n = li.position.start.line;
          const t = planTask(lines[n], { file: f, line: n });
          if (t && (t.due || t.start || t.scheduled || t.done) && (all || t.id || planHasTag(t.raw, NEON_PLAN.taskTag))) tasks.push(t);
        }
        hit = { mtime: f.stat.mtime, tasks };
        this.calFiles.set(f.path, hit);
      }
      for (const t of hit.tasks) {
        const kind = calPlainKind(t);
        for (const m of calMarkers(t, kind, today)) out.push({ ...m, key: `${f.path}:${t.line}`, project: '', customer: '', text: planText(t.raw) || t.raw, note: f.path === todo ? 'Todo' : f.basename, file: f, line: t.line });
      }
    }
    for (const p of [...this.calFiles.keys()]) if (!live.has(p)) this.calFiles.delete(p);
    return out;
  },
  /** The working calendar the cards shade days off from: the base folder's Holidays note, else Monday to Friday. */
  async calWorkCalendar() {
    try {
      return (await planHolidays(this.app, { kind: 'folder', path: NEON_BASE.folder || '' })).calendar;
    } catch (e) {
      return planCal();
    }
  },
});
