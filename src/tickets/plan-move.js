/* ---- Project plans (fork, 1.13.3): moving a task under another one (pure) ----------------------------------------
 * The task editor's Parent field: a task moves with everything under it (its subtasks, steps and notes) to the end of
 * the chosen task's block, one level further in, or back out to the top level of its phase. A new task with a parent
 * goes at the end of the parent's block. The indent follows the note's own: a tab, or its spaces. */

/** The indent one level in from line p: its own indent plus the note's indent step (a tab, unless it uses spaces). */
function planChildIndent(lines, p) {
  const own = (lines[p] || '').match(/^\s*/)[0];
  const spaced = lines.find((l) => /^ +(?:[-*+]|\d+[.)])\s/.test(l));
  const unit = own.includes('\t') || lines.some((l) => /^\t+(?:[-*+]|\d+[.)])\s/.test(l)) || !spaced ? '\t' : spaced.match(/^ +/)[0];
  return own + unit;
}

/**
 * Move the task on `line`, with its block, under `parent` (a task of the note) or, with parent null, to the top level
 * of `phase`. Changes `lines`; returns the task's new line, or -1 when the parent can't be found or is inside the task.
 */
function planMoveBlock(lines, line, parent, phase, cr) {
  const end = planBelow(lines, line);
  let p = parent ? planFindLine(lines, parent) : -1;
  if (parent && (p < 0 || (p >= line && p < end))) return -1; // gone, or the task itself or something under it
  const block = lines.splice(line, end - line).map((l) => l.replace(/\r$/, ''));
  const indent0 = block[0].match(/^\s*/)[0];
  const strip = block.map((l) => (l.startsWith(indent0) ? l.slice(indent0.length) : l.replace(/^\s+/, '')));
  if (!parent) {
    const at = planPutLine(lines, strip[0], phase || '', cr);
    lines.splice(at + 1, 0, ...strip.slice(1).map((l) => l + cr));
    return at;
  }
  if (p > line) p -= block.length;
  const ind = planChildIndent(lines, p);
  const at = planBelow(lines, p);
  lines.splice(at, 0, ...strip.map((l) => (l.trim() ? ind + l : l) + cr));
  return at;
}

/** Put a new task line (`- [ ] …`, no indent) at the end of `parent`'s block, one level in. Returns its line or -1. */
function planInsertUnder(lines, parent, text, cr) {
  const p = planFindLine(lines, parent);
  if (p < 0) return -1;
  const at = planBelow(lines, p);
  lines.splice(at, 0, planChildIndent(lines, p) + text + cr);
  return at;
}
