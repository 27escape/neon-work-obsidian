/* ---- The Calendar card's data (1.15.0) and the Tasks card's project tasks (1.15.1) ------------------------------
 * Every dated task, in a project or not, and each open project's due date, as entries for the markers of
 * src/shared/cal-marks.js; project tasks get their state as Planning works it out (what they wait for), other tasks
 * from their checkbox. The Tasks module asks for them through the dashboard's services ('calendar'). Read only. */

/**
 * 20 Dec: a project whose tasks stay off the Tasks and Calendar cards (pure): paused (on hold) or closed (done,
 * cancelled). Blocked stays: blocked usually means waiting on someone, and its tasks often need chasing.
 */
const calQuiet = (stage) => stage === 'hold' || stage === 'done' || stage === 'cancelled';

Object.assign(NeonProjects.prototype, {
  /**
   * Every dated entry for the Calendar cards: project tasks (state from their plan), projects' own due dates and
   * other tasks with the task tag or an id (state from the checkbox; in the Todo note or a note tagged “tasks”,
   * every checkbox counts, as on the Tasks card). Closed projects are left out. Plans are cached until a project
   * note changes (calCache, cleared with the plan counts); other notes by their last change. The list also carries
   * info: Map "path:line" → { kind, project, scope, customer } for every task of an open project, dated or not (the
   * Tasks card colours its rows with it), and quiet: Map path → status for the notes of paused and closed projects,
   * whose tasks the cards leave out (calQuiet; a paused project's own due date is still shown).
   */
  collectCalendar() {
    // the Calendar and the Tasks card ask at the same moment: one read for both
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
    const info = new Map();
    const quiet = new Map(); // 20 Dec: the notes of paused and closed projects → the project's status (calQuiet)
    if (!this.calCache) this.calCache = new Map();
    for (const p of this.collectProjects()) {
      const scope = this.planScope(p);
      const stage = projectStage(p);
      const isQuiet = calQuiet(stage);
      for (const f of planScopeFiles(app, scope)) {
        inProjects.add(f.path);
        if (isQuiet) quiet.set(f.path, p.statusRaw || stage);
      }
      if (stage === 'done' || stage === 'cancelled') continue;
      const base = { project: p.title, customer: p.customer || '', scope, status: p.statusRaw };
      const due = p.due ? p.due.format('YYYY-MM-DD') : null;
      if (due) out.push({ ...base, key: `project:${p.file.path}`, date: due, mark: 'project', kind: PLAN_STAGE_KIND[stage] || 'ready', late: due < today ? 'overdue' : null, text: `${p.title} due`, note: p.file.basename, file: p.file, line: null });
      if (isQuiet) continue; // paused: its own due date stays, its tasks don't
      const key = `${scope.kind}:${scope.path}`;
      if (!this.calCache.has(key)) this.calCache.set(key, planCollect(app, scope, { neighbours: false }).catch(() => []));
      const tasks = await this.calCache.get(key);
      const { byId } = planIndex(tasks);
      for (const t of tasks) {
        if (t.external) continue;
        const kind = planBarKind(t, planState(t, byId, today));
        info.set(`${t.file.path}:${t.line}`, { kind, project: p.title, scope, customer: base.customer });
        if (!(t.due || t.start || t.scheduled || t.done)) continue;
        for (const m of calMarkers(t, kind, today)) out.push({ ...base, ...m, key: `${t.file.path}:${t.line}`, text: planText(t.raw) || t.raw, raw: t.raw, box: t.box, note: t.file.basename, file: t.file, line: t.line });
      }
    }
    out.push(...(await this.calOtherTasks(inProjects, today)));
    out.info = info;
    out.quiet = quiet;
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
        for (const m of calMarkers(t, kind, today)) out.push({ ...m, key: `${f.path}:${t.line}`, project: '', customer: '', text: planText(t.raw) || t.raw, raw: t.raw, note: f.path === todo ? 'Todo' : f.basename, file: f, line: t.line });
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
