/* ---- Project plans (fork): a task's steps, and tasks inside tasks -------------------------------------------
 * A plan task's steps are the checkboxes directly under it: `- [ ]` / `- [x]`, and `- ( )` / `- (x)` (Kevin's
 * action format). Cancelled ones (`[-]`, `(-)`) and notes such as `[?]` don't count; an in-progress `[/]` counts as
 * open. Planning shows "2/4" and, when every step is done but the task isn't, offers to tick it: it never ticks it
 * by itself. A task indented under another task is its subtask (plan-tree.js, 1.13.0): not a step. Pure. */

const PLAN_ITEM_RE = /^(\s*)(?:[-*+]|\d+[.)])\s/;
/** Indent width of a line (a tab counts as four spaces). */
const planIndentWidth = (l) => l.match(/^\s*/)[0].replace(/\t/g, '    ').length;

/**
 * The list outline of a note: Map line → parent list line (-1 at the top of a list). A heading, or a line that
 * isn't a list item and isn't indented, ends the list.
 */
function planListTree(lines) {
  const parent = new Map();
  let stack = []; // [{ line, width }]
  lines.forEach((raw, n) => {
    const l = raw.replace(/\r$/, '');
    if (!l.trim()) return;
    if (!PLAN_ITEM_RE.test(l)) {
      if (/^#{1,6}\s/.test(l) || planIndentWidth(l) === 0) stack = [];
      return;
    }
    const w = planIndentWidth(l);
    while (stack.length && stack[stack.length - 1].width >= w) stack.pop();
    parent.set(n, stack.length ? stack[stack.length - 1].line : -1);
    stack.push({ line: n, width: w });
  });
  return parent;
}
/** The checkbox state of a list line: 'open', 'done', or null (not a step: cancelled, a note like [?], or text). */
function planStepState(l) {
  const m = String(l || '').match(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[(.)\]|\((.)\))(?=\s|$)/);
  if (!m) return null;
  const c = m[1] != null ? m[1] : m[2];
  if (c === ' ' || c === '/') return 'open';
  if (c === 'x' || c === 'X') return 'done';
  return null;
}
/** { done, total } for the checkboxes directly under line n (subtasks, the lines in `skip`, aren't steps), or null. */
function planStepsOf(lines, tree, n, skip = null) {
  let done = 0;
  let total = 0;
  for (const [line, p] of tree) {
    if (p !== n || (skip && skip.has(line))) continue;
    const s = planStepState(lines[line]);
    if (!s) continue;
    total++;
    if (s === 'done') done++;
  }
  return total ? { done, total } : null;
}
/** The line of the plan task this line sits inside (at any depth), or null. isTask(line) says which lines are tasks. */
function planNestedIn(tree, n, isTask) {
  for (let p = tree.get(n); p != null && p >= 0; p = tree.get(p)) if (isTask(p)) return p;
  return null;
}
/**
 * Steps and subtasks for the plan tasks read from one note's lines: sets t.steps, t.nestedIn (the line of the task it
 * sits under) and the tree (planLinkTree). Tasks marked `maybe` (a checkbox with plan fields but no task tag or id)
 * count only when they sit under a task; the others are dropped. Returns the tasks kept.
 */
function planAddSteps(lines, tasks) {
  const tree = planListTree(lines);
  let kept = tasks;
  for (let pass = 0; pass < 20; pass++) {
    const taskLines = new Set(kept.map((t) => t.line));
    for (const t of kept) t.nestedIn = planNestedIn(tree, t.line, (p) => taskLines.has(p));
    const next = kept.filter((t) => !t.maybe || t.nestedIn != null);
    if (next.length === kept.length) break;
    kept = next;
  }
  const taskLines = new Set(kept.map((t) => t.line));
  for (const t of kept) {
    t.steps = planStepsOf(lines, tree, t.line, taskLines);
    delete t.maybe;
  }
  return planLinkTree(kept);
}
/** Every step ticked, the task itself still open. */
const planStepsDone = (t) => !!t.steps && t.steps.total > 0 && t.steps.done === t.steps.total && !planClosed(t);
