/* ---- Project plans (fork, 1.13.0): how many levels of subtasks the Gantt and the List show -------------------------
 * The Levels control: 1 (top-level tasks only), 2, 3, All, or Fit (the default: everything open except groups that
 * are finished, at most three levels deep; a group with something late or blocked stays open). A ▸ / ▾ on a summary
 * opens or folds just that one, whatever the level; both are kept with the tab. A folded summary is one bar standing
 * for everything under it. */

const PLAN_LEVELS = [
  ['fit', 'Fit'],
  ['1', '1'],
  ['2', '2'],
  ['3', '3'],
  ['all', 'All'],
];

/**
 * Is a summary open by default at this level (pure)? level: 'fit' | '1' | '2' | '3' | 'all'. depth: 0 at the top;
 * level n shows depths below n. Fit: open unless finished, and not below the third level, unless something under it
 * is late or blocked (those always show).
 */
function planOpenAt(t, level, bar = null) {
  const depth = t.depth || 0;
  if (level === 'all') return true;
  if (/^\d$/.test(level)) return depth + 1 < Number(level);
  if (bar && (bar.late || bar.kind === 'blocked')) return true;
  // finished means everything under it is done: a parent ticked with a subtask still open stays open, so it shows
  return !(planIsParent(t) && planLeaves(t).every(planClosed)) && depth < 2;
}

Object.assign(PlanView.prototype, {
  /** A summary's bar as the dated plan has it (its state and lateness, for Fit), else its state alone. */
  barFor(t) {
    const b = this.barMap && this.barMap.get(t);
    return b || { kind: planBarKind(t, planState(t, this.byIdNow || planIndex(this.tasks).byId, this.today)), late: null };
  },
  /** Does this summary show what is under it: its own ▸ / ▾ if set, else the level. */
  isOpen(t) {
    const k = planKey(t);
    if (this.folds && this.folds.has(k)) return this.folds.get(k);
    return planOpenAt(t, this.levels || 'fit', this.barFor ? this.barFor(t) : null);
  },
  /** ▸ / ▾ on a summary: open or fold just that one. */
  toggleFold(t) {
    if (!this.folds) this.folds = new Map();
    this.folds.set(planKey(t), !this.isOpen(t));
    this.app.workspace.requestSaveLayout();
    this.render();
  },
  /** A new level: the ▸ / ▾ choices made by hand give way to it. */
  setLevels(v) {
    this.levels = v || 'fit';
    this.folds = new Map();
    this.app.workspace.requestSaveLayout();
    this.render();
  },
  /** The Levels control shows only when the plan has subtasks, on the Gantt and the List. */
  syncLevels() {
    if (!this.levelsEl) return;
    const any = this.tasks.some((t) => planIsParent(t) && !t.external);
    this.levelsEl.el.toggleClass('is-hidden', !any || (this.mode !== 'gantt' && this.mode !== 'list') || (this.mode === 'gantt' && this.ganttPhases));
    this.levelsEl.set(this.levels || 'fit');
  },
});
