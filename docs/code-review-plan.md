# Code review plan

A review of the whole plugin, by risk, one step at a time. Started 4 December 2026 at 1.11.2-beta.2 (`dfc626a`).

## Ground rules

- No code changes while a step is being reviewed.
- Each finding gets an id (`R1.3` = step 1, finding 3), a severity, the file and line, what goes wrong and a suggested fix.
- Severity: **High** (can damage notes or break the plugin), **Medium** (wrong result or noticeable slowness), **Low** (clean-up, style).
- We agree which findings to fix, then fix them in small batches; every bug fixed gets a test or a check (see `CLAUDE.md`).
- Findings are checked against the code before fixing (superpowers:receiving-code-review).

## Steps

- [x] **1. Baseline**: tests, `tools/check.mjs`, a lint pass over the built bundle, unused code from `MAP.md`.
- [x] **2. Safety of writes**: the read-only guard, `writeNote` and front-matter edits, task / plan / report editing, paths built from settings and note names, the settings merge.
- [ ] **3. Security and Obsidian's rules** (in progress): local-only, no `eval`, no `innerHTML` with note content, the `obsidian://neon-work` handler, the automated plugin review.
- [ ] **4. Correctness by area**: Planning, Tasks, Time, dashboard layout, Research, Write.
- [ ] **5. Performance on a large vault**: listeners, redraws, graph and Weave, bundle size.
- [ ] **6. Structure and tech debt** (engineering:tech-debt), against `docs/architecture.md`.
- [ ] **7. Test gaps** (engineering:testing-strategy).
- [ ] **8. Optional**: accessibility, dashboard UX, docs accuracy.

## Fix batches

Agreed batches, done after the review steps they come from.

- [ ] **Batch B: writes** (R2.2–R2.4; R2.2 waits for a decision), after step 3.
- [ ] **Batch A: dead code** (R1.1–R1.9), to be done after step 3 alongside its fixes. Remove the unused helpers, constants, locals and methods, and the leftover Revisit feature (keeping the `revisitDays` key ignored on load). Run the tests and `check.mjs`, rebuild `MAP.md`. No behaviour change except that the "Revisit first" sort and the `revisit` chip go.

## Step 1: baseline

**Tests:** 254 of 254 pass. **check.mjs:** 0 failures, 6 warnings (all performance or size; they are step 5's starting points).

| Warning | Where |
|---|---|
| 2 vault `modify` listeners | Dashboard |
| `layout-change` listeners | Dashboard, Projects, Write |
| 36 full redraws (`.empty()`) | Dashboard |
| `main.js` is 1.0 MB | bundle |

**Lint** (ESLint 9 over the built `main.js`, so names shared between files resolve): 57 messages, none of them a bug.

- 9 × `createDiv` / `createEl` / `createFragment` "not defined": Obsidian globals, false alarms.
- 24 × comma expressions used as statements (`if (x) (a(), b())`): they work, but they are hard to read. Low.
- 5 × needless `\[` or `\/` in regular expressions. Low.
- 3 × promise executors returning a value: harmless here. Low.

### Findings

| Id | Severity | Where | Finding | Suggested fix |
|---|---|---|---|---|
| R1.1 | Low | `src/write/callout-lock.js:67, 76` | `cycleHeading` and `makeCallout` are never called (left from the removed slash menu and toolbar). | Delete. |
| R1.2 | Low | `src/write/editor-helpers.js:34, 88, 170` | `setLinePrefix` and `toggleWrap` are never called; `placeCards` is only used by a test. | Delete the first two; check what `placeCards`'s test protects. |
| R1.3 | Low | `src/write/constants.js:6` | `EditorSuggest` imported, not used (slash menu removed). | Drop from the import. |
| R1.4 | Low | `src/shared/shared-ui.js:61` | `DatePromptModal` class never used. | Delete. |
| R1.5 | Low | `src/deck/cards-render.js:61` | `if (false)` block for the removed Revisit feature; `revisitAge` / `needsRevisit` are stubs still called from 6 places, the "Revisit first" sort and `revisit` chip are still reachable, and `revisitDays` is still a setting. | Remove Revisit fully: the block, the stubs and their callers, the sort option and chip; keep the settings key ignored on load. |
| R1.6 | Low | `src/deck/cards-view.js:5`, `src/deck/device.js:10`, `src/tasks/new-note.js:7`, `src/tickets/plan-form.js:301`, `src/deck/constants.js:106` | Unused constants: `CARD_CHIPS`, `DEVICE_KINDS`, `NOTE_TYPE_ICONS`, `PLAN_DAY_NAMES`, `pal` (the latter is defined again locally where it is used). | Delete. |
| R1.7 | Low | `src/deck/dash-layout.js:13` | `DASH_LAYOUT` (the 1.6–1.7 grid default) is only used by a test; the migration doesn't need it. | Move it into the test, or delete with the test case. |
| R1.8 | Low | `src/deck/graph-view.js:160`, `src/deck/dash-edit.js:43` | Unused locals `excl` and `s`. | Delete. |
| R1.9 | Low | `src/kernel/mother.js` `openSettingsAt`, `src/tasks/widget-global.js` `addGlobal` | Methods with no caller anywhere. | Confirm they aren't part of an API other modules call by name; then delete. |
| R1.10 | Low | 24 places (list in the lint output) | Comma expressions as statements. | Rewrite as blocks when a file is touched for another reason; not worth a batch on its own. |

**Verdict:** a clean baseline. Nothing here is risky; R1.1–R1.9 are a small dead-code batch that can go in any time.

## Step 2: safety of writes

**What holds up well**

- Every module gets the guarded `app`, and the guard test covers all 18 write calls plus the plugin-folder exception and a look-alike folder name.
- `writeNote` queues writes per note and edits an open note through its editor, so the cursor and undo survive.
- Every task, plan and date edit finds its line again (same text, else the 🆔 id) and changes nothing if the line has moved or changed; the user is told.
- Names typed by the user go through `safeName`, which removes `/` and `\`, so a note or topic name can't reach outside its folder.
- Deleting a task or a topic asks first and says what goes; topics go to the system trash.
- The settings merge (1.11) is a clean three-way merge with tests; a key deleted on another device is deleted here too.

### Findings

| Id | Severity | Where | Finding | Suggested fix |
|---|---|---|---|---|
| R2.1 ✅ fixed | **High** | `src/kernel/views.js` `hookViews`; writes in `src/tickets/plan-report.js:153–158`, `src/tickets/plan-scheduled.js:42`, `src/deck/graph-panel.js:30, 282` | Views (tabs) are built by Obsidian with its own `app`, not the guarded one, so writes made directly from a view skip read-only. With read-only on, these still write: the Planning **report** (folder, chart and note), the **keep ⏳ dates** switch (a property), the graph's **Create note** for a word, and **Create bridge note**. Modals a view opens with `this.app` are unguarded too. Writes through `writeNote` are safe (it checks the guard itself). | In `hookViews`, give each view the module's guarded app (`view.app = child.app`) as soon as it is built; that covers every view and the modals they open. Test: a view built through `hookViews` holds the guarded app. Confirm first: with read-only on, Planning → Report should be blocked. |
| R2.2 | Medium | `src/tickets/plan-report.js:157` | A second report on the same day replaces the first without asking, so anything added to today's report by hand is lost. | Decide: keep replacing (it's a generated note), or ask before replacing a report that was changed since it was written. |
| R2.3 | Medium | `src/deck/weave.js:116–131` (`weaveLink`) | Weave's **Link** writes the link with a display name after a pipe character; when the first mention is in a table row, that pipe splits the cell and breaks the table. | In a table row, escape the pipe with a backslash (Obsidian's way), or skip mentions inside tables. Test with a table row. |
| R2.4 | Medium | `src/tickets/plan-delete.js:95–117` (`deletePlanTask`) | The links to the task are removed from the tasks that depend on it first; if the task's own line has changed by then, the delete stops but those links are already gone, and Undo isn't offered. | Find the task's line before touching anything else; or offer Undo for the links that were changed. Test. |
| R2.5 | Low | `src/tickets/plan-delete.js:125–131` (`undoDelete`) | Undo puts the lines back before "the line that followed them". That line is often blank, and the search starts 5 lines earlier, so an earlier blank line can win and the task comes back in the wrong place. | Use the original position when the line there still matches; search outward from it otherwise. Test. |
| R2.6 | Low | `src/shared/shared-notes.js:238–251` (`writeNote`) | Through the editor, a change function that returns something other than text is ignored; through the vault (note not open), it would be written as is. | Same check on both paths. Test. |
| R2.7 | Low | `src/write/plugin.js` (commands) | The Write commands (insert table, merge cell, divider, sub-title, page break) change the note while read-only is on, though the callout lock and the automatic divider are blocked. | Decide: they are typing aids for the note you're in, so either say so in the read-only description, or block them too. |
| R2.8 | Low | `src/research/topics.js:52–70` | Deleting a topic says "with N notes", but N counts only Markdown notes that aren't ignored; images, PDFs and ignored notes go to the trash too, unmentioned. | Count every file in the confirmation ("N notes and M other files"). |
| R2.9 | Low | `src/kernel/settings-sync.js` (`beforeSave`) | If the settings file can't be read just before a save (half-written by a sync), the save goes ahead without merging and can undo another device's change. | Skip the merge-less save and retry shortly, as `check` does. |

**Verdict:** the design is careful, and edits to existing lines are well protected. R2.1 is the one that matters: read-only is the plugin's main promise, and some writes from views get past it. R2.1 is fixed (in 1.11.2: `src/kernel/views.js`, test `test/view-guard.test.mjs`). R2.2 to R2.4 make **Batch B**, each with a test.
