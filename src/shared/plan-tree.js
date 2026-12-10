/* ---- Project plans (fork, 1.13.0): subtasks, at any depth ---------------------------------------------------------
 * A task line indented under another task is its subtask: the indent is the whole link, nothing is written for it
 * and no ⛔ is needed. A checkbox under a task becomes a subtask when it says it is work (#task, 🆔, or a
 * [duration::], [owner::] or ⛔ field); a plain checkbox stays a step. A task with subtasks is a summary: its bar
 * spans them, its state and lateness are theirs rolled up, and it is never ticked by itself. The link is containment,
 * not a dependency: a ⛔ on a parent holds back everything under it, and waiting for a parent means waiting for its
 * last subtask. Pure. */

/** Does a task have subtasks? */
const planIsParent = (t) => !!(t && t.children && t.children.length);
/** A task's parents, nearest first. */
function planAncestors(t) {
  const out = [];
  for (let p = t && t.parent; p && out.length < 50; p = p.parent) out.push(p);
  return out;
}
/** The tasks under a task at the lowest level (the task itself when it has none). */
const planLeaves = (t) => (planIsParent(t) ? t.children.flatMap(planLeaves) : [t]);
/** Every task under a task, at any depth, in note order. */
const planDescendants = (t) => (planIsParent(t) ? t.children.flatMap((c) => [c, ...planDescendants(c)]) : []);
/** Is one task inside the other (or the same task)? */
const planRelated = (a, b) => a === b || planAncestors(a).includes(b) || planAncestors(b).includes(a);
/** Finished: ticked done or cancelled, or (a summary) everything under it finished. */
const planFinished = (t) => planClosed(t) || (planIsParent(t) && planLeaves(t).every(planClosed));
/** A summary task still open while everything under it is finished: Planning offers to tick it. */
const planChildrenDone = (t) => planIsParent(t) && !planClosed(t) && planLeaves(t).every(planClosed);
/** Does a checkbox's text carry plan fields (so, under a task, it is a subtask rather than a step)? */
const planHasPlanField = (raw) => /\[(?:duration|owner|starts-with|ends-with)::|⛔/iu.test(String(raw || ''));

/**
 * A summary's state from its subtasks' states (pure): blocked if any is, in progress if any is or some are done and
 * some open, waiting when every open one waits, else ready; nothing open: done (paused if all are paused).
 */
function planRollupState(states) {
  const open = states.filter((s) => s !== 'done' && s !== 'paused');
  if (!open.length) return states.length && states.every((s) => s === 'paused') ? 'paused' : 'done';
  if (open.includes('blocked')) return 'blocked';
  if (open.includes('doing') || states.includes('done')) return 'doing';
  if (open.every((s) => s === 'waiting')) return 'waiting';
  return 'ready';
}

/** Is the plan in sequence (a project property `plan-order: sequence`): a task with no ⛔ follows the one above it? */
const planSequenceOn = (fm) => /^seq/i.test(String((fm && (fm['plan-order'] ?? fm.planOrder)) || '').trim());

/**
 * In sequence (1.14.0): each task with no ⛔ or run-alongside link of its own follows the task above it at its own
 * level (the one before it under the same parent; at the top, the one before it in the note), as if it had a ⛔ on
 * it. Nothing is written: it sets t.after = [that task]. Pure.
 */
function planSequence(tasks) {
  const last = new Map(); // parent (null at the top) -> the task before
  for (const t of tasks) {
    const k = t.parent || null;
    const prev = last.get(k);
    if (prev && !t.deps.length && !(t.links || []).length) t.after = [prev];
    last.set(k, t);
  }
  return tasks;
}

/**
 * Link one note's tasks into a tree (from t.nestedIn, the line of the task each sits under): sets parent, children
 * and depth (0 at the top). Tasks of other notes are never linked.
 */
function planLinkTree(tasks) {
  const at = new Map(tasks.map((t) => [t.line, t]));
  for (const t of tasks) t.children = [];
  for (const t of tasks) {
    t.parent = t.nestedIn != null ? at.get(t.nestedIn) || null : null;
    if (t.parent) t.parent.children.push(t);
  }
  for (const t of tasks) t.depth = planAncestors(t).length;
  return tasks;
}
