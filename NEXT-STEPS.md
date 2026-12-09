# Next steps (working notes for Claude and Kevin)

Kept in the repository so a session on any computer can pick up. Newest first. Examples use the sample vault's
fictional names only.

## Now

- **1.13.0 released** (9 Dec). **1.13.1 ready** (committed): the ✅ Done date is always in the task editor (a date
  marks the task done); Fit no longer folds a ticked parent whose subtask is still open. Kevin runs
  `tools/release.sh patch` in WSL (this session can't push).

## Subtasks: still to do or decide

- Questions parked by Kevin (9 Dec): what makes a checkbox a subtask (does a 📅 alone count?); does a summary's own
  duration add work of its own (e.g. integration after its subtasks); summaries as Board cards; the default level.
- Fit: "deepest level that fits the tab" isn't done; it is "open unless finished, at most three levels, late or
  blocked always open".
- Task editor: a Parent field (indent under a chosen task, moving its block) and *Add subtask*.
- A summary's own 🛫 after its subtasks started: warn ("starts after its subtasks have").
- A ⛔ from a subtask to its own parent is ignored; maybe a quiet tidy-up hint.
- Report: a tree for summaries (progress by group); now it counts the tasks that do the work.
- Gantt drag on a folded summary is off (its dates come from what is under it); dragging an open summary's bracket
  to move the whole group could come later.
- Graph: summaries are Mermaid subgraphs with arrows to them; check that Obsidian's engine (Pele) draws nested
  subgraphs and edges to them.
- `src/shared/plan.js` is 410 lines (target 400): move the schedule out to its own file.
- Fold arrows (16:45): bigger, with their own click area on the Gantt (22 px wide, the row's height) and in the List; Kevin: much better (9 Dec).
