/* ---- People's services from Projects (1.16) ---------------------------------------------------------------------
 * For the People section (src/people): the projects a person owns tasks in, with how many of their own tasks are late
 * there, and their coming time off from every Holidays note. Offered as Deck API services (peopleProjects,
 * peopleTimeOff) by hookCore; People hides those parts when Projects is off. */

/** A person's coming time off (pure): dated days from today up to `horizon` days ahead as runs, and weekly days off. */
function peopleLeaveRuns(entry, today, horizon = 90) {
  if (!entry) return { runs: [], weekdays: [] };
  const end = ymdAdd(today, horizon);
  const days = [...entry.dates].filter((d) => d >= today && d <= end).sort();
  const runs = [];
  for (const d of days) {
    const last = runs[runs.length - 1];
    if (last && ymdAdd(last.to, 1) === d) last.to = d;
    else runs.push({ from: d, to: d });
  }
  return { runs, weekdays: [...entry.weekdays].sort() };
}

/** Open tasks owned by `key` (a name, lower case, no @) in a plan (pure). */
const peopleOwnTasks = (tasks, key) => tasks.filter((t) => !t.external && !planClosed(t) && planOwners(t.raw).some((o) => o.key === key));

Object.assign(NeonProjects.prototype, {
  /** Open projects where `key` (a person's name, lower case, no @) owns a task: [{ file, name, tasks, late }]. */
  async peopleProjects(key) {
    const items = await this.collectCalendar(); // fills calCache with each open project's plan
    const lateAt = new Set(items.filter((i) => i.late && i.line != null).map((i) => i.key));
    const out = [];
    for (const p of this.collectProjects()) {
      const stage = projectStage(p);
      if (stage === 'done' || stage === 'cancelled') continue;
      const scope = this.planScope(p);
      const job = this.calCache && this.calCache.get(`${scope.kind}:${scope.path}`);
      const tasks = job ? await job : [];
      const mine = peopleOwnTasks(tasks, key);
      if (mine.length) out.push({ file: p.file, name: p.title, tasks: mine.length, late: mine.filter((t) => lateAt.has(`${t.file.path}:${t.line}`)).length });
    }
    return out;
  },
  /** `key`'s coming time off from every Holidays note (and project notes' own Holidays sections are Planning's). */
  async peopleTimeOff(key, name) {
    const leave = [];
    for (const f of this.app.vault.getMarkdownFiles()) if (f.basename === NEON_PLAN.holidayName) leave.push(planHolidayFile(await this.app.vault.cachedRead(f)).people);
    return peopleLeaveRuns(planLeaveFor(planLeaveMerge(...leave), { key, name }), moment().format('YYYY-MM-DD'));
  },
});
