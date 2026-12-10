/* ---- Project plans (fork): a plan as Mermaid Gantt text (pure) ----------------------------------------------------
 * Bars come from the schedule (planSchedule): working days, weekends left out. With the project's start date the
 * axis shows dates; without one (or with weeks chosen) it counts weeks from a fixed Monday, so it reads Wk 01, Wk 02…
 * In date mode a task's own 🛫 start / 📅 due dates win over the schedule. One section per phase (the heading the
 * task sits under), in note order; tasks outside the project last. The text keeps Mermaid's own tags (done, active,
 * crit) for when it is pasted into a note; the Plan view fills each bar by its state (planBarKind) and marks how
 * late it is on top (planBarLate, planLateStart: plan-colours.js). */

const PLAN_OUTSIDE = 'Outside this project';
/**
 * Kind of a task's bar: its state, which its fill shows (1.13.0: lateness no longer takes its place, see planBarLate):
 * outside, cancelled, done, paused, doing, blocked, waiting or ready.
 */
function planBarKind(t, state) {
  if (t.external) return 'outside';
  if (t.status === 'cancelled') return 'cancelled';
  if (state === 'done') return 'done';
  return state === 'paused' || state === 'doing' || state === 'blocked' || state === 'waiting' ? state : 'ready';
}

/** The marker of a task (#risk, #issue, #decision; the first one if several), or null. */
const planMark = (t) => PLAN_MARKS.find(([k]) => (t.marks || []).includes(k)) || null;
// how bad a state is, for a phase's colour (its worst task); its lateness is its worst task's too
const PLAN_WORST = ['blocked', 'doing', 'waiting', 'ready', 'paused', 'outside', 'done', 'cancelled'];

/**
 * { text, sched, bars: [{ id, task, kind, late, lateStart, crit, mark, start, end }], end, late }: Mermaid gantt text. base: the
 * project's start date or null. phases: one bar per phase (its first start to its last finish, coloured by its worst
 * task). due: the project's due date; with real dates the plan's forecast finish and the due date are drawn as two
 * milestones, and late says how many working days the forecast is past the due date (0: on time).
 * With real dates, working days follow the settings' calendar and a task stretches over its owners' time off (leave:
 * the time off planCollect gathered); counted in weeks, plain Monday to Friday.
 * Subtasks (1.13.0): a summary's bar spans its subtasks; open(t) says whether a summary shows what is under it (else
 * its bar stands for all of it: rows carry depth, summary, folded and the hidden tasks, for the arrows).
 */
/** The working day n working days before a date (pure). */
function planWorkdaysBefore(ymd, n, cal = planCal()) {
  let d = ymd;
  for (let k = n, guard = 0; k > 0 && guard < 5000; guard++) {
    d = ymdAdd(d, -1);
    if (cal.isWorkday(d)) k--;
  }
  return d;
}
function planGanttText(tasks, { base = null, weeks = false, today = null, maxName = 45, show = null, phases = false, due = null, leave = tasks.leave, stage = 'active', open = () => true } = {}) {
  // the project's status (projectStage, 1.13.0): on hold or blocked, nothing is forecast (no "will be late", no late
  // start, no forecast finish), only what is overdue; closed, nothing is late; not started, no late starts yet
  const held = stage === 'hold' || stage === 'blocked';
  const closed = stage === 'done' || stage === 'cancelled';
  const lateOf = (t, state, finish) => {
    const l = closed ? null : planBarLate(t, state, today, finish);
    return held && l === 'forecast' ? null : l;
  };
  const relative = weeks || !base;
  const cal = relative ? PLAN_PLAIN_CAL : tasks.calendar || planCal();
  const W = (d, n) => planWorkdays(d, n, cal);
  const from = relative ? PLAN_WEEK_BASE : W(base, 0);
  // with real dates, work not started yet is forecast from today, not from the project's start
  const sched = planSchedule(tasks, { notBefore: !relative && today ? planWorkdaysBetween(from, today, cal) : 0, from: relative ? null : from, span: relative ? null : planLeaveSpan(leave, from, cal) });
  const { byId } = planIndex(tasks);
  const lines = ['gantt', '  dateFormat YYYY-MM-DD', `  axisFormat ${relative ? 'Wk %W' : '%d %b'}`, '  tickInterval 1week', '  weekday monday', '  excludes weekends', `  todayMarker ${!relative && today ? 'on' : 'off'}`];
  const groups = new Map();
  for (const r of sched.rows) {
    const k = r.task.external ? PLAN_OUTSIDE : r.task.phase || 'Tasks';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  if (groups.has(PLAN_OUTSIDE)) {
    const out = groups.get(PLAN_OUTSIDE);
    groups.delete(PLAN_OUTSIDE);
    groups.set(PLAN_OUTSIDE, out);
  }
  const bars = [];
  const drawn = []; // what is drawn, in order: { section } headings and { bar, label, milestone, thin } rows
  let end = null;
  // each task's bar: tasks at the lowest level from the schedule; summaries (1.13.0) from their subtasks' bars,
  // deepest first (first start to last finish, state and lateness rolled up)
  const barOf = new Map();
  const stateOf = new Map();
  const anchored = planAnchored(tasks); // which tasks' places follow from a real date (the rest: hatched)
  const leafBar = (r) => {
    const t = r.task;
    const state = planState(t, byId, today);
    stateOf.set(t, state);
    const days = planDays(t);
    let start;
    let last; // the bar's last day (inclusive)
    if (t.milestone) start = last = !relative && (t.due || t.start) ? t.due || t.start : W(from, r.es);
    else if (!relative && t.start && t.due && t.due >= t.start) [start, last] = [t.start, t.due];
    else {
      // done: where it really was, from its 🛫 start and ✅ done dates (only a ✅: it ends that day, its length
      // before it; only a 🛫: its length from there); open: the schedule, which keeps a 🛫 date as "not before",
      // and whose end takes in the owners' time off
      const real = !relative && planClosed(t) && (t.start || t.done);
      if (real) {
        start = t.start || planWorkdaysBefore(t.done, Math.max(0, days - 1), cal);
        last = t.done && t.done >= start ? t.done : W(start, Math.max(0, days - 1));
      } else {
        start = W(from, r.es);
        last = W(from, Math.max(r.es, r.ef - 1));
      }
    }
    const mark = planMark(t);
    const bar = { id: '', task: t, kind: planBarKind(t, state), late: lateOf(t, state, relative ? null : last), lateStart: stage === 'active' && planLateStart(t, state, today), unplanned: planUnplanned(t, anchored), crit: r.crit && !t.external && state !== 'done', mark: mark ? mark[0] : null, start, end: last };
    if (!relative) bar.actual = planActualText(planActualDays(t, cal, leave), t.milestone ? null : t.days); // done: took N; estimated M
    return bar;
  };
  const summaryBar = (r) => {
    const t = r.task;
    const state = planState(t, byId, today);
    stateOf.set(t, state);
    const kids = t.children.map((c) => barOf.get(c)).filter(Boolean);
    const start = kids.reduce((m, k) => (k.start < m ? k.start : m), kids[0].start);
    const lastKid = kids.reduce((m, k) => (k.end > m ? k.end : m), kids[0].end);
    // at least its own duration (1.14.0): the schedule's end for it, when its own estimate runs past its tasks
    const own = t.days != null ? W(from, Math.max(r.es, r.ef - 1)) : null;
    const last = own && own > lastKid ? own : lastKid;
    const lates = [lateOf(t, state, relative ? null : last), ...kids.map((k) => k.late)];
    const leaves = planLeaves(t);
    const mark = planMark(t);
    return { id: '', task: t, kind: planBarKind(t, state), late: lates.includes('overdue') ? 'overdue' : lates.includes('forecast') ? 'forecast' : null, lateStart: kids.some((k) => k.lateStart), crit: r.crit && !t.external && state !== 'done', mark: mark ? mark[0] : null, start, end: last, summary: true, progress: { done: leaves.filter(planClosed).length, total: leaves.length } };
  };
  for (const r of sched.rows) if (!planIsParent(r.task)) barOf.set(r.task, leafBar(r));
  for (const r of sched.rows.filter((x) => planIsParent(x.task)).sort((a, b) => (b.task.depth || 0) - (a.task.depth || 0))) barOf.set(r.task, summaryBar(r));
  for (const [name, rows] of groups) {
    lines.push(`  section ${mermaidSafe(name)}`);
    drawn.push({ section: name });
    const mine = [];
    for (const r of rows) {
      const t = r.task;
      const bar = barOf.get(t);
      const state = stateOf.get(t);
      const parent = planIsParent(t);
      const { start, end: last, crit } = bar;
      bar.id = `np${bars.length + 1}`;
      bars.push(bar);
      if (!t.external && !relative && !parent && (!end || last > end)) end = last;
      if (show && !(parent ? planLeaves(t).some(show) : show(t))) continue; // filtered out (one person): still in the schedule, not drawn
      if (!parent) mine.push(bar); // a phase's bar counts the tasks that do the work
      if (phases) continue;
      const days = planDays(t);
      const mark = planMark(t);
      const who = planOwnerShort(t);
      const sign = mark ? `${mark[1]} ` : '';
      const depth = t.depth || 0;
      const indent = '› '.repeat(depth); // subtasks in the Mermaid text: one › per level
      const label = planClip(mermaidSafe(indent + sign + (t.external ? '↗ ' : '') + planText(t.raw)), maxName - (who ? who.length + 3 : 0)) + (who ? ` · ${mermaidSafe(who)}` : '');
      const tags = state === 'done' ? ['done'] : [...(state === 'doing' ? ['active'] : []), ...(crit ? ['crit'] : [])];
      const when = parent ? `${start}, ${ymdAdd(last, 1)}` : t.milestone ? `${start}, 0d` : !relative && t.start && t.due && t.due >= t.start ? `${start}, ${ymdAdd(t.due, 1)}` : `${start}, ${days ? `${days}d` : '4h'}`; // 0 days: a thin bar
      lines.push(`  ${label} :${[...tags, ...(t.milestone && !parent ? ['milestone'] : []), bar.id].join(', ')}, ${when}`);
      // drawn: not when a parent is folded (open(parent) false): the folded parent's bar stands for it
      if (planAncestors(t).some((a) => !open(a))) continue;
      const folded = parent && !open(t);
      const pri = planPrioritySign(t.priority ?? 2);
      drawn.push({ bar, label: (pri ? `${pri} ` : '') + sign + (t.external ? '↗ ' : '') + planText(t.raw), who, steps: parent ? bar.progress : t.steps || null, stepsDone: parent ? planChildrenDone(t) : planStepsDone(t), milestone: !!t.milestone && !parent, thin: !parent && !t.milestone && !days, depth, summary: parent, folded, hidden: folded ? planDescendants(t) : null });
    }
    if (phases && mine.length) {
      // one bar for the phase: first start to last finish, its worst task's colour
      const first = mine.reduce((a, b) => (b.start < a ? b.start : a), mine[0].start);
      const last = mine.reduce((a, b) => (b.end > a ? b.end : a), mine[0].end);
      const kind = PLAN_WORST.find((k) => mine.some((b) => b.kind === k)) || 'ready';
      const crit = mine.some((b) => b.crit);
      const marks = PLAN_MARKS.filter(([k]) => mine.some((b) => b.mark === k)).map((m) => m[1]).join('');
      const done = mine.filter((b) => b.kind === 'done').length;
      const late = mine.some((b) => b.late === 'overdue') ? 'overdue' : mine.some((b) => b.late === 'forecast') ? 'forecast' : null;
      const bar = { id: `np${bars.length + 1}`, task: null, phase: name, kind, late, lateStart: mine.some((b) => b.lateStart), crit, mark: null, start: first, end: last };
      bars.push(bar);
      const label = planClip(mermaidSafe(`${marks ? `${marks} ` : ''}${name} (${done}/${mine.length} done)`), maxName + 10);
      lines.push(`  ${label} :${[...(kind === 'done' ? ['done'] : crit ? ['crit'] : []), bar.id].join(', ')}, ${first}, ${ymdAdd(last, 1)}`);
      drawn.push({ bar, label: `${marks ? `${marks} ` : ''}${name} (${done}/${mine.length} done)`, who: '', milestone: false, thin: false });
    }
  }
  let late = 0;
  if (!relative && end) {
    // the project: its forecast finish (not while on hold or once closed), and its due date if it has one
    late = due && end > due && !held && !closed ? planWorkdaysBetween(due, end, cal) : 0;
    lines.push('  section Project');
    drawn.push({ section: 'Project' });
    // project dates: their own colour; late when the forecast is after the due date, overdue once that has passed
    const pastDue = !closed && due && today && due < today;
    const lateness = pastDue && (late || held) ? 'overdue' : late ? 'forecast' : null;
    if (!held && !closed) {
      const fin = { id: `np${bars.length + 1}`, task: null, kind: 'date', late: lateness, lateStart: false, crit: false, mark: null, start: end, end };
      bars.push(fin);
      lines.push(`  Forecast finish ${planShortDate(end)} :milestone, ${fin.id}, ${end}, 0d`);
      drawn.push({ bar: fin, label: `Forecast finish ${planShortDate(end)}`, who: '', milestone: true, thin: false });
    }
    if (due) {
      const d = { id: `np${bars.length + 1}`, task: null, kind: 'date', late: lateness, lateStart: false, crit: false, mark: null, start: due, end: due };
      bars.push(d);
      lines.push(`  Due ${planShortDate(due)}${late ? ` (${planWorkingDays(late)} late)` : ''} :milestone, ${d.id}, ${due}, 0d`);
      drawn.push({ bar: d, label: `Due ${planShortDate(due)}${late ? ` (${planWorkingDays(late)} late)` : ''}`, who: '', milestone: true, thin: false });
    }
  }
  const kept = lines.filter((l, i) => !(l.startsWith('  section ') && (lines[i + 1] === undefined || lines[i + 1].startsWith('  section '))));
  // headings with nothing under them (a person's filter) go, as in the text
  const shown = drawn.filter((r, i) => !(r.section && (!drawn[i + 1] || drawn[i + 1].section)));
  return { text: kept.some((l) => / :/.test(l)) ? kept.join('\n') : '', sched, bars, rows: shown, end, late, relative }; // task lines hold ' :'
}

/** "Wk 3" (relative) or "Mon 23 Nov" for a working-day offset from the start. */
function planDayLabel(offset, base, weeks) {
  if (weeks || !base) return `Wk ${Math.floor(offset / 5) + 1}`;
  const d = planWorkdays(base, offset);
  return moment(d, 'YYYY-MM-DD').format('ddd D MMM');
}
