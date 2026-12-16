/* ---- Project plans (fork): the Planning view, one project's plan in its own tab -----------------------------------------
 * Opened from the buttons on a project note's header (plan-actions.js). Modes: Gantt (Mermaid, drawn by Obsidian),
 * Board (plan-board.js), Graph (plan-graph.js) and List. Follows changes in the notes; only the board writes. */

const PLAN_MODES = [
  ['gantt', 'Gantt'],
  ['board', 'Board'],
  ['graph', 'Graph'],
  ['list', 'List'],
];
const PLAN_STATE_LABEL = { ready: 'Ready', waiting: 'Waiting', blocked: 'Blocked', doing: 'In progress', paused: 'Paused', done: 'Done' };

/** The plan's title: the project note's name, or the project folder's. */
function planScopeTitle(scope) {
  const last = scope.path.split('/').pop();
  return scope.kind === 'note' ? projectTitle(last.replace(/\.md$/i, '')) : last;
}
/** The project's start date (its `started` property) as YYYY-MM-DD, or null. */
function planBaseDate(app, scope) {
  let f = app.vault.getAbstractFileByPath(scope.path);
  if (scope.kind === 'folder') {
    const rep = f instanceof TFolder ? projectFolderNote(app, f) : null;
    f = rep ? rep.file : null;
  }
  const fm = f instanceof TFile ? (app.metadataCache.getFileCache(f) || {}).frontmatter || {} : {};
  const m = String(fm.started || '').match(/^\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : null;
}

class PlanView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.plan = null;
    this.mode = 'gantt';
    this.weeks = false;
    this.graph = { dir: 'TB', phases: false }; // graph layout: Down / Across, phase groups
    this.who = null; // one person's tasks (plan-people.js), or everyone
    this.lanes = 'phase'; // board rows: by phase or by person
    this.ganttPhases = false; // Gantt: one bar per phase (plan-forecast.js)
    this.markFilter = null; // List: only risks, issues or decisions
    this.listOrder = 'plan'; // List: the plan's order, or by priority within each phase
    this.selKey = null; // the selected task (planKey): New task follows it
    this.tasks = [];
    this.paths = new Set();
    this.levels = 'fit'; // subtasks: how many levels show (plan-levels.js)
    this.folds = new Map(); // subtasks opened or folded by hand: task key -> open
  }
  getViewType() {
    return VIEW_PLAN;
  }
  getDisplayText() {
    return this.plan ? `Planning: ${planScopeTitle(this.plan)}` : 'Planning';
  }
  getIcon() {
    return 'layout-dashboard';
  }
  getState() {
    return Object.assign(super.getState(), this.plan ? { kind: this.plan.kind, path: this.plan.path, mode: this.mode, weeks: this.weeks, graph: this.graph, who: this.who, lanes: this.lanes, ganttPhases: this.ganttPhases, levels: this.levels, folds: [...(this.folds || new Map())] } : {});
  }
  async setState(state, result) {
    if (state && state.path) this.plan = { kind: state.kind === 'folder' ? 'folder' : 'note', path: state.path };
    if (state && PLAN_MODES.some(([k]) => k === state.mode)) this.mode = state.mode;
    if (state && typeof state.weeks === 'boolean') this.weeks = state.weeks;
    if (state && state.graph) this.graph = planGraphState(state.graph);
    if (state && 'who' in state) this.who = state.who || null;
    if (state && (state.lanes === 'phase' || state.lanes === 'person')) this.lanes = state.lanes;
    if (state && typeof state.ganttPhases === 'boolean') this.ganttPhases = state.ganttPhases;
    if (state && PLAN_LEVELS.some(([k]) => k === state.levels)) this.levels = state.levels;
    if (state && Array.isArray(state.folds)) this.folds = new Map(state.folds.filter((x) => Array.isArray(x) && typeof x[0] === 'string').map(([k, v]) => [k, !!v]));
    await super.setState(state, result);
    this.build();
    await this.refresh();
  }
  onResize() {
    // the Gantt fits its width: redraw when the tab changes size
    if (this.mode === 'gantt' && this.bodyEl) {
      window.clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => this.render(), 200);
    }
  }
  async onOpen() {
    addHelpAction(this, 'planning'); // fork: the ? button in the header (src/shared/help.js)
    this.contentEl.addClass('nd-root', 'np-plan');
    const soon = debounce(() => this.refresh(), 600, true);
    this.registerEvent(this.app.metadataCache.on('changed', (f) => this.touches(f.path) && soon()));
    // ⏳ dates held back while you typed in the note: write them once you leave it
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.scheduledPending && ((this.scheduledPending = false), this.syncScheduled())));
    this.registerEvent(this.app.vault.on('rename', () => soon()));
    // a new day while the tab stays open (overnight, or the computer asleep): the today line, lateness and the
    // forecast move on; checked every few minutes and when Obsidian is shown again
    this.registerInterval(window.setInterval(() => this.checkDay(), 5 * 60 * 1000));
    this.registerDomEvent(document, 'visibilitychange', () => !document.hidden && this.checkDay());
    this.build();
    await this.refresh();
  }
  /** Is this note part of the plan (or one of its outside neighbours)? */
  touches(path) {
    if (!this.plan) return false;
    if (this.paths.has(path) || (path && path.split('/').pop() === `${String(NEON_PLAN.holidayName).replace(/\.md$/i, '')}.md`)) return true; // or a Holidays note
    return this.plan.kind === 'note' ? path === this.plan.path : path.startsWith(this.plan.path + '/');
  }
  build() {
    const root = this.contentEl;
    root.empty();
    const bar = root.createDiv('np-bar');
    const head = bar.createDiv('np-head');
    // the tab and view header already say "Planning: <project>": only the project's name here. Not this.titleEl:
    // that is Obsidian's own view-header title, which then stayed at "Planning"
    this.planTitleEl = head.createDiv({ cls: 'np-title', text: this.plan ? planScopeTitle(this.plan) : '' });
    this.sumEl = head.createDiv('np-sum');
    const tools = bar.createDiv('np-tools');
    pills(tools, PLAN_MODES, this.mode, (v) => {
      this.mode = v || 'gantt';
      this.app.workspace.requestSaveLayout();
      this.render();
    });
    this.weeksEl = pills(tools, [['dates', 'Dates'], ['weeks', 'Weeks']], this.weeks ? 'weeks' : 'dates', (v) => {
      this.weeks = v === 'weeks';
      this.app.workspace.requestSaveLayout();
      this.render();
    });
    this.newBtn = button(tools, { icon: 'plus', text: 'New task', cls: 'np-new', title: 'Add a task: after the selected task (the last one you opened), depending on it', onClick: () => this.newTask() });
    this.levelsEl = pills(tools, PLAN_LEVELS, this.levels, (v) => this.setLevels(v));
    tip(this.levelsEl.el, 'Levels of subtasks to show; ▸ / ▾ on a task opens or folds just that one');
    this.orderEl = pills(tools, [['plan', 'Plan order'], ['priority', 'By priority']], this.listOrder, (v) => ((this.listOrder = v || 'plan'), this.render()));
    tip(this.orderEl.el, 'List: the plan’s order, or highest priority first within each phase');
    this.markEl = pills(tools, PLAN_MARKS.map(([k, sign, label]) => [k, `${sign} ${label}s`]), this.markFilter, (v) => ((this.markFilter = v || null), this.render()), 'can-clear');
    tip(this.markEl.el, 'Only risks, issues or decisions (click again for all)');
    this.clearSelBtn = button(tools, { icon: 'x', cls: 'nd-icon-btn is-hidden', title: 'New tasks at the end of the plan instead (clear the selection)', onClick: () => this.select(null) });
    button(tools, { icon: 'file-text', cls: 'nd-icon-btn', title: 'Open the project note', onClick: (e) => this.openScope(e) });
    this.buildPeopleTools(tools);
    this.buildForecastTools(tools);
    const g = this.graph;
    const saveGraph = () => (this.app.workspace.requestSaveLayout(), this.render());
    this.dirEl = pills(tools, [['TB', 'Down'], ['LR', 'Across']], g.dir, (v) => ((g.dir = v || 'TB'), saveGraph()));
    this.phaseEl = pills(tools, [['on', 'Phases']], g.phases ? 'on' : null, (v) => ((g.phases = v === 'on'), saveGraph()), 'can-clear');
    tip(this.phaseEl.el, 'Group the boxes by phase (wider)');
    this.issuesEl = root.createDiv('np-issues');
    this.bodyEl = root.createDiv('np-body');
  }
  /** The note new tasks go in: the project note, or a project folder's own note. */
  scopeFile() {
    let f = this.app.vault.getAbstractFileByPath(this.plan.path);
    if (f instanceof TFolder) {
      const rep = projectFolderNote(this.app, f);
      f = rep && rep.own ? rep.file : null;
    }
    return f instanceof TFile ? f : null;
  }
  /** A new task: after `after` (or the selected task), depending on it, straight after its line; else at the end. */
  newTask(after = null) {
    const file = this.scopeFile();
    if (!file) return new Notice('This project folder has no project note to add tasks to');
    const sel = after || this.selected();
    const own = this.tasks.filter((t) => !t.external && t.file === file);
    const follow = sel && !sel.external && sel.file === file ? sel : null;
    this.plugin.openTaskEditor({ scope: this.plan, file, after: follow, phase: own.length ? own[own.length - 1].phase || '' : '', view: this });
  }
  /** The selected task (the last one opened or right-clicked): New task follows it. */
  selected() {
    return this.selKey ? this.tasks.find((t) => planKey(t) === this.selKey) || null : null;
  }
  select(t) {
    this.selKey = t ? planKey(t) : null;
    this.syncSelection();
  }
  syncSelection() {
    const sel = this.selected();
    this.newBtn.querySelector('.nd-btn-label').setText(sel ? `New task after ${sel.id || planClip(planText(sel.raw), 20)}` : 'New task');
    this.clearSelBtn.toggleClass('is-hidden', !sel);
    this.bodyEl.querySelectorAll('.is-selected').forEach((x) => x.removeClass('is-selected'));
    if (sel) this.bodyEl.querySelectorAll(`[data-key="${CSS.escape(this.selKey)}"]`).forEach((x) => x.addClass('is-selected'));
  }
  /** After the editor saves: select that task, so the next New task follows it. */
  async selectSaved(id) {
    if (id) this.selKey = id;
    await this.refresh();
  }
  /** Click on a task: the editor; Ctrl/Cmd-click: its line in the note. Outside tasks open their note. */
  /** Draw again when the date has changed since the plan was drawn (render sets this.today). */
  checkDay() {
    if (this.plan && this.today && moment().format('YYYY-MM-DD') !== this.today) this.render();
  }
  openTask(e, t) {
    if (t.external || (e && (e.ctrlKey || e.metaKey))) return openFile(this.app, t.file, e, t.line);
    this.select(t);
    this.plugin.openTaskEditor({ scope: this.plan, file: t.file, line: t.line, view: this });
  }
  /** Replace a template's {{prefix}} throughout the project note with the plan's prefix. */
  async fillPrefix() {
    const file = this.scopeFile();
    if (!file) return;
    const fm = (this.app.metadataCache.getFileCache(file) || {}).frontmatter || {};
    const prefix = planPrefix(fm, planScopeTitle(this.plan));
    try {
      await writeNote(this.app, file, (text) => planFillPrefix(text, prefix));
      new Notice(`Ids filled in: ${prefix}-1, ${prefix}-2…`);
    } catch (e) {
      if (!(e && e.neonReadOnly)) console.error('Planning: could not fill in the ids', e);
    }
  }
  openScope(e) {
    if (!this.plan) return;
    let f = this.app.vault.getAbstractFileByPath(this.plan.path);
    if (f instanceof TFolder) f = (projectFolderNote(this.app, f) || {}).file;
    if (f instanceof TFile) openFile(this.app, f, e);
  }
  async refresh() {
    if (!this.plan || !this.bodyEl) return;
    try {
      this.tasks = await planCollect(this.app, this.plan);
    } catch (e) {
      console.error('Plan: could not read the project', e);
      this.tasks = [];
    }
    this.paths = new Set(this.tasks.map((t) => t.file.path));
    this.base = planBaseDate(this.app, this.plan);
    this.due = planDueDate(this.app, this.plan);
    // the project's status: what the plan forecasts and marks late (projectStage); null for a plan in a plain note
    let pf = this.app.vault.getAbstractFileByPath(this.plan.path);
    if (pf instanceof TFolder) pf = (projectFolderNote(this.app, pf) || {}).file;
    this.project = pf instanceof TFile && this.plugin.projectFor ? this.plugin.projectFor(pf) : null;
    this.stage = projectStage(this.project);
    this.planTitleEl.setText(planScopeTitle(this.plan));
    this.leaf.updateHeader && this.leaf.updateHeader();
    this.render();
    this.syncScheduled(); // fork: ⏳ in step with the plan, when the project asks for it (plan-scheduled.js)
  }
  render() {
    if (!this.bodyEl) return;
    if (this.dragActive) return void (this.redrawAfterDrag = true); // a card is being dragged: redraw when it lands
    const weeks = this.weeks || !this.base;
    planUseCalendar(this.tasks); // this plan's working days (another plan's view may have drawn since)
    this.today = moment().format('YYYY-MM-DD');
    this.dated = this.datedPlan(); // real dates whatever the switch: forecast, baseline, slip
    // subtasks: what Fit keeps open depends on each summary's state and lateness (plan-levels.js)
    this.byIdNow = planIndex(this.tasks).byId;
    this.barMap = new Map(((this.dated && this.dated.bars) || []).filter((b) => b.task).map((b) => [b.task, b]));
    const g = planGanttText(this.tasks, { base: this.base, weeks, today: this.today, show: (t) => this.shows(t), phases: this.mode === 'gantt' && this.ganttPhases, due: this.due, stage: this.stage, open: (t) => this.isOpen(t) });
    const { sched, bars } = g;
    this.ends = new Map(((this.dated && this.dated.bars) || []).filter((b) => b.task).map((b) => [b.task, b.end]));
    this.sched = sched;
    this.kinds = new Map(bars.filter((b) => b.task).map((b) => [b.task, b.kind]));
    // how late each task is: from the real dates when the plan has them (a forecast needs them), else from this chart
    this.lates = new Map(((this.dated && this.dated.bars) || bars).filter((b) => b.task).map((b) => [b.task, { late: b.late, lateStart: b.lateStart, unplanned: b.unplanned }]));
    const own = this.tasks.filter((t) => !t.external);
    this.renderSummary(own, sched); // plan-header.js
    this.weeksEl.el.toggleClass('is-hidden', this.mode !== 'gantt' && this.mode !== 'list');
    this.weeksEl.set(weeks ? 'weeks' : 'dates');
    this.weeksEl.btns.get('dates').disabled = !this.base;
    if (!this.base) tip(this.weeksEl.btns.get('dates'), 'Set the project’s started date to see dates');
    for (const p of [this.dirEl, this.phaseEl]) p.el.toggleClass('is-hidden', this.mode !== 'graph');
    this.syncPeopleTools();
    this.syncLevels();
    this.syncForecastTools();
    this.renderIssues(sched);
    this.bodyEl.empty();
    if (!own.length) {
      emptyState(this.bodyEl, 'No tasks in this project yet. A task is a checkbox line with the task tag or a 🆔 id.');
      return;
    }
    this.renderLegend(bars);
    this.markEl.el.toggleClass('is-hidden', this.mode !== 'list' || !this.tasks.some((t) => (t.marks || []).length));
    this.orderEl.el.toggleClass('is-hidden', this.mode !== 'list');
    window.setTimeout(() => this.syncSelection(), 0); // after the chart or list is drawn
    if (this.mode === 'list') return this.renderList(sched, weeks);
    if (this.mode === 'board') return this.renderBoard();
    if (this.mode === 'graph') return this.renderGraph(sched);
    // the plugin draws the Gantt itself (Obsidian's chart engine takes no per-bar colours)
    const chart = this.bodyEl.createDiv('np-chart np-gantt-wrap');
    const lay = planGanttLayout(g.rows, { today: this.today, relative: g.relative, width: this.bodyEl.clientWidth || 900 });
    if (!lay) return void emptyState(chart, 'Nothing to draw for this filter');
    const tasksDrawn = !this.ganttPhases;
    const svg = planDrawGantt(chart, lay, {
      colours: planColourMap(),
      // a click opens the task editor, as in the other views (the click ending a drag isn't one); right-click: the menu
      onBar: (e, b) => !this.justDragged && this.openTask(e, b.task),
      onMenu: (e, b) => this.taskMenu(e, b.task),
      selKey: this.selKey,
      links: tasksDrawn, // always: the arrows are part of the plan (Kevin, 17 Nov)
      onLink: (e, l) => this.linkMenu(e, l),
      onFold: (t) => this.toggleFold(t),
    });
    if (tasksDrawn) this.attachGanttDrag(svg, lay, g.bars); // drag to change dates and lengths, Alt-drag to link (plan-gantt-drag.js)
  }
  /** The list's Days cell: − days + (click the number to type one); a milestone shows ◆. */
  daysCell(td, t) {
    if (planIsParent(t)) {
      // a summary: the days of the tasks under it; its own duration is the estimate they are compared with
      const sum = planLeaves(t).reduce((n, x) => n + planDays(x), 0);
      tip(td.createSpan({ cls: 'np-days-n', text: `Σ ${sum}` }), 'Working days of the tasks under it');
      if (t.days != null) tip(td.createSpan({ cls: `np-actual${sum > t.days ? ' is-over' : ''}`, text: `est. ${t.days}` }), `Estimated ${planWorkingDays(t.days)}; the tasks under it add up to ${sum}`);
      return;
    }
    if (t.milestone) return void tip(td.createSpan({ cls: 'np-ms', text: '◆' }), 'Milestone (#milestone)');
    if (t.external) return void td.setText(String(planDays(t)));
    const step = (d, label, title) => {
      const b = td.createEl('button', { cls: 'np-step', text: label, attr: { type: 'button', 'aria-label': title } });
      b.addEventListener('click', () => this.setDuration(t, Math.max(0, planDays(t) + d)));
    };
    step(-1, '−', 'One day less');
    const n = td.createSpan({ cls: `np-days-n${t.days == null ? ' is-unset' : ''}`, text: String(planDays(t)) });
    tip(n, t.days == null ? 'No estimate yet (counts as 1 day): click to set' : 'Click to type a duration');
    clickable(n).addEventListener('click', () => this.askDuration(t));
    step(1, '+', 'One day more');
    // done: how long it really took, beside the estimate (1.13.0)
    const took = planActualDays(t, this.tasks.calendar || planCal(), this.tasks.leave);
    if (took != null) tip(td.createSpan({ cls: `np-actual${took > planDays(t) ? ' is-over' : ''}`, text: `→ ${took}` }), planActualText(took, t.days));
  }
  renderList(sched, weeks) {
    const { byId } = planIndex(this.tasks);
    const table = this.bodyEl.createEl('table', { cls: 'np-table' });
    const hr = table.createEl('thead').createEl('tr');
    const slips = !!this.baseline();
    for (const h of ['', 'Task', 'Owner', 'Priority', 'State', 'Steps', 'Id', 'Depends on', 'Days', 'Start', 'Finish', 'Slack', ...(slips ? ['Slip'] : [])]) hr.createEl('th', { text: h });
    const body = table.createEl('tbody');
    let phase = null;
    // by priority: highest first within each phase (phases keep their order)
    const phaseAt = new Map();
    for (const r of sched.rows) {
      const k = r.task.external ? PLAN_OUTSIDE : r.task.phase || 'Tasks';
      if (!phaseAt.has(k)) phaseAt.set(k, phaseAt.size);
    }
    const ph = (r) => phaseAt.get(r.task.external ? PLAN_OUTSIDE : r.task.phase || 'Tasks');
    const ordered = this.listOrder === 'priority' ? sched.rows.map((r, i) => [r, i]).sort((a, b) => ph(a[0]) - ph(b[0]) || (b[0].task.priority ?? 2) - (a[0].task.priority ?? 2) || a[1] - b[1]).map(([r]) => r) : sched.rows;
    const tree = this.listOrder !== 'priority'; // in plan order, subtasks sit indented under their parent (1.13.0)
    for (const r of ordered) {
      const t = r.task;
      if (!(planIsParent(t) ? planLeaves(t).some((x) => this.shows(x)) : this.shows(t))) continue;
      if (tree && planAncestors(t).some((a) => !this.isOpen(a))) continue; // folded away
      if (this.markFilter && !(t.marks || []).includes(this.markFilter)) continue;
      const ph = t.external ? PLAN_OUTSIDE : t.phase || 'Tasks';
      if (ph !== phase) {
        phase = ph;
        body.createEl('tr', { cls: 'np-phase' }).createEl('td', { text: ph, attr: { colspan: slips ? '13' : '12' } });
      }
      const st = planState(t, byId, this.today);
      const tr = body.createEl('tr', { cls: `np-row is-${st}${r.crit && st !== 'done' && !t.external ? ' is-crit' : ''}${t.external ? ' is-external' : ''}${planIsParent(t) ? ' is-summary' : ''}${(this.lates.get(t) || {}).unplanned ? ' is-unplanned' : ''}`, attr: { 'data-key': planKey(t) } });
      tr.addEventListener('contextmenu', (e) => this.taskMenu(e, t));
      tip(tr.createEl('td', { cls: 'np-crit', text: r.crit && st !== 'done' && !t.external ? '●' : '' }), 'On the critical path');
      const name = tr.createEl('td', { cls: 'np-name' });
      if (tree && t.depth) name.style.paddingLeft = `${Math.min(t.depth, 6) * 1.2}em`;
      if (tree && planIsParent(t)) {
        const open = this.isOpen(t);
        const c = name.createSpan({ cls: 'np-fold', text: open ? '▾ ' : '▸ ' });
        tip(c, open ? 'Fold what is under it' : 'Show what is under it');
        clickable(c).addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.toggleFold(t);
        });
      }
      const mark = planMark(t);
      if (mark) tip(name.createSpan({ cls: `np-mark-sign is-${mark[0]}`, text: `${mark[1]} ` }), mark[2]);
      const ws = this.warnings && this.warnings.get(t);
      if (ws) tip(name.createSpan({ cls: 'np-warn-sign', text: '⏰ ' }), ws.join('\n'));
      const a = name.createEl('a', { cls: mark && mark[0] !== 'decision' ? 'np-strong' : '', text: (t.external ? '↗ ' : '') + planText(t.raw), href: '#' }); // risks and issues in bold
      a.addEventListener('click', (e) => {
        e.preventDefault();
        this.openTask(e, t);
      });
      if (t.external) name.createSpan({ cls: 'np-file', text: ` · ${t.file.basename}` });
      tr.createEl('td', { cls: 'np-owner', text: (t.owners || []).map((o) => o.name).join(', ') });
      const pr = PLAN_PRIORITIES.find((p) => p[0] === (t.priority ?? 2));
      tr.createEl('td', { cls: 'np-owner', text: pr[0] === 2 ? '' : `${pr[1]} ${pr[2]}` });
      const kind = this.kinds.get(t) || planBarKind(t, st);
      const late = this.lates.get(t) || null;
      // 2.0: the state as on the board's cards: a pale tint with a swatch carrying the colour, hatching and lateness,
      // so the word reads clearly (Kevin, 16 Dec)
      const chip = tr.createEl('td').createSpan({ cls: `np-state np-state-tint is-${st}` });
      chip.style.setProperty('--np-c', planColour(kind));
      if (late && late.late === 'overdue') chip.addClass('is-overdue');
      planFill(chip.createSpan('np-state-swatch'), kind, late);
      chip.createSpan({ text: kind === 'cancelled' ? 'Cancelled' : PLAN_STATE_LABEL[st] });
      const why = [planBlockedText(t, byId, this.today), late ? planLateText(late) : ''].filter(Boolean).join('; ');
      if (why) tip(chip, why);
      // the checkboxes under the task: 2/4; all done but the task open: ✓, click to tick it
      const stepsTd = tr.createEl('td', { cls: `np-num np-steps${planStepsDone(t) ? ' is-all' : ''}`, text: t.steps ? `${t.steps.done}/${t.steps.total}${planStepsDone(t) ? ' ✓' : ''}` : '' });
      if (planStepsDone(t)) {
        tip(stepsTd, 'Every step is done: click to mark the task done');
        clickable(stepsTd).addEventListener('click', () => this.moveTask(t, 'x'));
      }
      tr.createEl('td', { cls: 'np-id', text: t.id || '' });
      tr.createEl('td', { cls: 'np-id', text: [...t.deps, ...(t.links || []).map((l) => `${planLinkText(l)} (${l.type === 'ss' ? 'starts with' : 'ends with'})`)].join(', ') });
      this.daysCell(tr.createEl('td', { cls: 'np-num np-days' }), t);
      tr.createEl('td', { text: planDayLabel(r.es, this.base, weeks) });
      tr.createEl('td', { text: planDayLabel(Math.max(r.es, r.ef - 1), this.base, weeks) });
      tr.createEl('td', { cls: 'np-num', text: r.slack ? `${r.slack}d` : '' });
      if (slips) {
        const d = this.slip(t);
        tr.createEl('td', { cls: `np-num${d > 0 ? ' is-late' : ''}`, text: d == null ? '' : d ? `${d > 0 ? '+' : ''}${d}d` : '0' });
      }
    }
  }
}
