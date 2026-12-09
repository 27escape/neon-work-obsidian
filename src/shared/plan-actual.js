/* ---- Project plans (fork, 1.13.0): how long a finished task really took -------------------------------------------
 * A task's duration is its estimate and is never changed by the plugin. Once a task is done, its 🛫 start and ✅ done
 * dates say how long it really took: working days on the plan's calendar, both ends counted, less the days its
 * owners were off (as the schedule counts them, planLeaveSpan). The schedule then places a done task where it really
 * was, so what follows it starts after its real finish (planActualSpan). Only 🛫 counts as a real start: ⏳ scheduled
 * is when you meant to work on it. */

/** Working days a done task took, from its 🛫 start to its ✅ done date; null when either is missing. */
function planActualDays(t, cal = planCal(), leave = null) {
  if (!t || t.status !== 'done' || t.milestone || !t.start || !t.done || t.done < t.start) return null;
  const who = leave && leave.size ? (t.owners || []).map((o) => planLeaveFor(leave, o)).filter(Boolean) : [];
  let n = 0;
  for (let d = t.start, i = 0; d <= t.done && i < 5000; d = planNextDay(d), i++) if (cal.isWorkday(d) && !who.some((e) => planLeaveOff(e, d))) n++;
  return n;
}

/** "took 13 working days; estimated 1 (+12)" (pure); '' when the real length isn't known. */
function planActualText(actual, estimate) {
  if (actual == null) return '';
  const took = `took ${planWorkingDays(actual)}`;
  if (estimate == null) return `${took}; no estimate`;
  const diff = actual - estimate;
  return `${took}; estimated ${estimate}${diff ? ` (${diff > 0 ? '+' : '−'}${Math.abs(diff)})` : ', as planned'}`;
}

/**
 * Where a done task sits in the schedule, in working days from the plan's first day: { es, len }, its real start and
 * length up to its ✅ date; null for a task that isn't done or has no ✅ date. Without a 🛫 start, it is taken to have
 * run for its estimate up to the ✅ date. Days before the plan's first day aren't counted.
 */
function planActualSpan(t, from, days, cal = planCal()) {
  if (!from || !t || t.status !== 'done' || !t.done) return null;
  const ef = planWorkdaysBetween(from, planNextDay(t.done), cal); // working days up to and including the ✅ day
  const len = t.start && t.start <= t.done ? planWorkdaysBetween(t.start, planNextDay(t.done), cal) : days;
  const es = Math.max(0, ef - len);
  return { es, len: ef - es };
}
