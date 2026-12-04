# Code review plan

A review of the whole plugin, by risk, one step at a time. Started 4 December 2026 at 1.12.0-beta.2 (`dfc626a`).

## Ground rules

- No code changes while a step is being reviewed.
- Each finding gets an id (`R1.3` = step 1, finding 3), a severity, the file and line, what goes wrong and a suggested fix.
- Severity: **High** (can damage notes or break the plugin), **Medium** (wrong result or noticeable slowness), **Low** (clean-up, style).
- We agree which findings to fix, then fix them in small batches; every bug fixed gets a test or a check (see `CLAUDE.md`).
- Findings are checked against the code before fixing (superpowers:receiving-code-review).

## Steps

- [x] **1. Baseline**: tests, `tools/check.mjs`, a lint pass over the built bundle, unused code from `MAP.md`.
- [x] **2. Safety of writes**: the read-only guard, `writeNote` and front-matter edits, task / plan / report editing, paths built from settings and note names, the settings merge.
- [x] **3. Security and Obsidian's rules**: local-only, no `eval`, no `innerHTML` with note content, the `obsidian://neon-work` handler, the automated plugin review.
- [x] **4. Correctness by area**: Planning, Tasks, Time, dashboard layout, Research, Write.
- [x] **5. Performance on a large vault**: listeners, redraws, graph and Weave, bundle size.
- [x] **6. Structure and tech debt** (engineering:tech-debt), against `docs/architecture.md`.
- [x] **7. Test gaps** (engineering:testing-strategy).
- [x] **8. Optional**: accessibility, dashboard UX, docs accuracy.

## Fix batches

Agreed batches, done after the review steps they come from.

- [x] **Batch B: writes and Templater** (R2.3, R2.4, R2.5, R3.1): done in 1.12.0, with tests. R2.2: keep replacing today's report (it's an update). R2.7: Write commands stay allowed as typing aids.
- [x] **Batch D: correctness** (R4.1–R4.4, R4.6, R4.7): done in 1.12.0; R4.5 kept as designed, with tests (`test/review-batch-d.test.mjs`). R4.6 turned out milder than reported: `a-2d` is read as an id, so it already showed as a missing id; the problem now explains it.
- [x] **Batch E: performance** (R5.1, R5.3): done in 1.12.0, with tests. Weave on 1,500 made-up notes 2.0 s → 0.7 s, identical results, with a pause every 100 notes; Planning bar dates for 500 tasks 885 ms → 4 ms. R5.5 (bundle size): decided to keep `main.js` as it is: readable, so anyone can check the local-only promise, and no build dependency; strip comments at build only if start-up on a phone ever feels slow.
- [x] **Batch F: structure** (R6.1, R6.3 documented, R6.4, R6.5): done. R6.2 (one task-line reader) stays for later, on its own; R6.6 and R6.7 when files are touched.
- [x] **Batch G: tests** (R7.1, R7.2, R7.3, R7.4, and R2.8 on the way): done; 287 tests, coverage 41% → 43% (the files tested here up 10 to 60 points).
- [x] **Batch C: Obsidian tidy-ups** (R3.2, R3.4, R3.5): done, with tests where pure. R3.3 (styles set in code) is left for when those files are touched.
- [x] **Batch A: dead code** (R1.1–R1.9), to be done after step 3 alongside its fixes. Remove the unused helpers, constants, locals and methods, and the leftover Revisit feature (keeping the `revisitDays` key ignored on load). Run the tests and `check.mjs`, rebuild `MAP.md`. No behaviour change except that the "Revisit first" sort and the `revisit` chip go.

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
| R1.1 ✅ fixed | Low | `src/write/callout-lock.js:67, 76` | `cycleHeading` and `makeCallout` are never called (left from the removed slash menu and toolbar). | Delete. |
| R1.2 ✅ fixed | Low | `src/write/editor-helpers.js:34, 88, 170` | `setLinePrefix` and `toggleWrap` are never called; `placeCards` is only used by a test. | Delete the first two; check what `placeCards`'s test protects. |
| R1.3 ✅ fixed | Low | `src/write/constants.js:6` | `EditorSuggest` imported, not used (slash menu removed). | Drop from the import. |
| R1.4 ✅ fixed | Low | `src/shared/shared-ui.js:61` | `DatePromptModal` class never used. | Delete. |
| R1.5 ✅ fixed | Low | `src/deck/cards-render.js:61` | `if (false)` block for the removed Revisit feature; `revisitAge` / `needsRevisit` are stubs still called from 6 places, the "Revisit first" sort and `revisit` chip are still reachable, and `revisitDays` is still a setting. | Remove Revisit fully: the block, the stubs and their callers, the sort option and chip; keep the settings key ignored on load. |
| R1.6 ✅ fixed | Low | `src/deck/cards-view.js:5`, `src/deck/device.js:10`, `src/tasks/new-note.js:7`, `src/tickets/plan-form.js:301`, `src/deck/constants.js:106` | Unused constants: `CARD_CHIPS`, `DEVICE_KINDS`, `NOTE_TYPE_ICONS`, `PLAN_DAY_NAMES`, `pal` (the latter is defined again locally where it is used). | Delete. |
| R1.7 ✅ fixed | Low | `src/deck/dash-layout.js:13` | `DASH_LAYOUT` (the 1.6–1.7 grid default) is only used by a test; the migration doesn't need it. | Move it into the test, or delete with the test case. |
| R1.8 ✅ fixed | Low | `src/deck/graph-view.js:160`, `src/deck/dash-edit.js:43` | Unused locals `excl` and `s`. | Delete. |
| R1.9 ✅ fixed | Low | `src/kernel/mother.js` `openSettingsAt`, `src/tasks/widget-global.js` `addGlobal` | Methods with no caller anywhere. | Confirm they aren't part of an API other modules call by name; then delete. |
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
| R2.2 ✅ decided: keep | Medium | `src/tickets/plan-report.js:157` | A second report on the same day replaces the first without asking, so anything added to today's report by hand is lost. | Decide: keep replacing (it's a generated note), or ask before replacing a report that was changed since it was written. |
| R2.3 ✅ fixed | Medium | `src/deck/weave.js:116–131` (`weaveLink`) | Weave's **Link** writes the link with a display name after a pipe character; when the first mention is in a table row, that pipe splits the cell and breaks the table. | In a table row, escape the pipe with a backslash (Obsidian's way), or skip mentions inside tables. Test with a table row. |
| R2.4 ✅ fixed | Medium | `src/tickets/plan-delete.js:95–117` (`deletePlanTask`) | The links to the task are removed from the tasks that depend on it first; if the task's own line has changed by then, the delete stops but those links are already gone, and Undo isn't offered. | Find the task's line before touching anything else; or offer Undo for the links that were changed. Test. |
| R2.5 ✅ fixed | Low | `src/tickets/plan-delete.js:125–131` (`undoDelete`) | Undo puts the lines back before "the line that followed them". That line is often blank, and the search starts 5 lines earlier, so an earlier blank line can win and the task comes back in the wrong place. | Use the original position when the line there still matches; search outward from it otherwise. Test. |
| R2.6 | Low | `src/shared/shared-notes.js:238–251` (`writeNote`) | Through the editor, a change function that returns something other than text is ignored; through the vault (note not open), it would be written as is. | Same check on both paths. Test. |
| R2.7 ✅ decided: allow (described in the read-only setting and README) | Low | `src/write/plugin.js` (commands) | The Write commands (insert table, merge cell, divider, sub-title, page break) change the note while read-only is on, though the callout lock and the automatic divider are blocked. | Decide: they are typing aids for the note you're in, so either say so in the read-only description, or block them too. |
| R2.8 ✅ fixed | Low | `src/research/topics.js:52–70` | Deleting a topic says "with N notes", but N counts only Markdown notes that aren't ignored; images, PDFs and ignored notes go to the trash too, unmentioned. | Count every file in the confirmation ("N notes and M other files"). |
| R2.9 | Low | `src/kernel/settings-sync.js` (`beforeSave`) | If the settings file can't be read just before a save (half-written by a sync), the save goes ahead without merging and can undo another device's change. | Skip the merge-less save and retry shortly, as `check` does. |

**Verdict:** the design is careful, and edits to existing lines are well protected. R2.1 is the one that matters: read-only is the plugin's main promise, and some writes from views get past it. R2.1 is fixed (in 1.12.0: `src/kernel/views.js`, test `test/view-guard.test.mjs`). R2.2 to R2.4 make **Batch B**, each with a test.

## Step 3: security and Obsidian's rules

**What holds up well**

- No `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, `new Function`, string timers, `fetch`, `requestUrl`, sockets, dynamic `import()`, `child_process` or system notifications anywhere in `src/`. The only `require`s are `obsidian` and CodeMirror, which Obsidian provides.
- The `obsidian://neon-work` link only opens tabs: the tab name is checked against a fixed list, the mode against another, and the project is looked up, never created. Nothing it does writes.
- Text from notes and settings put into regular expressions is escaped (`escRe`, `escTag`) or reduced to letters, digits, `-` and `_` first (plan prefix, ids).
- Window and document listeners are registered with Obsidian or removed on close (an abort signal on the board's drag); dashboard cards remove theirs in `destroy`.
- The SVG pattern tiles are generated from numbers and URL-encoded.
- No default hotkeys; commands have no plugin name in them; settings use `setHeading`.

### Findings

| Id | Severity | Where | Finding | Suggested fix |
|---|---|---|---|---|
| R3.1 ✅ fixed | Medium | `src/shared/templater.js` (`runTemplater`), called by `createUnique` and `ensureToday`; reached from `src/deck/inbox.js:183`, `src/deck/week-view.js:164`, `src/deck/graph-panel.js:282` | Every note the plugin creates is handed to Templater if it contains `<%`, not only notes made from a template. Text you capture to the Inbox (pasted from a web page, say), the This week note (task text, note names) and a bridge note (note names) can therefore run Templater commands, including `<%* … %>` JavaScript, that came from that text rather than from one of your templates. | Run Templater only on text that came from a template: an option on `createUnique` set by the callers that use a template; for an Inbox note with a template, run Templater on the template and add the captured text afterwards. Test: captured text with `<%` is left as text. |
| R3.2 ✅ fixed | Low | `src/shared/gantt.js` (`mermaidSafe`) | Task and project names go into Mermaid timelines with `:`, `;` and `#` removed, but `<` and `>` kept. Obsidian's Mermaid settings should stop HTML in labels, but the plugin relies on that. | Remove or replace `<` and `>` too. Test. |
| R3.3 | Low | 52 places, most in `src/shared/plan-draw.js`, `src/time/time-view.js`, `src/deck/cards-view.js` | Styles set directly (`el.style.width = …`). Obsidian's plugin review asks for CSS classes, or `setCssStyles` / `setCssProps` for values worked out at run time. | Change when those files are next touched; most are positions and widths, so `setCssStyles` / CSS variables. |
| R3.4 ✅ fixed | Low | `src/shared/shared-notes.js:86` | `workspace.activeLeaf` is deprecated. | Use `getActiveViewOfType` or `getMostRecentLeaf`. |
| R3.5 ✅ fixed | Low | `src/tasks/helpers.js:101`, `src/deck/island.js:140`, `src/write/plugin.js:217`, the board's drag (`elementFromPoint`) and others | Uses of the main window's `document` (focus, element under the pointer, look-ups) misbehave when a tab is moved to a window of its own. | Use the element's own document (`el.doc`) or `activeDocument`. |

**Verdict:** clean against the plugin's local-only rules and Obsidian's main review points. R3.1 is the one to fix: it lets text that isn't a template run as one. It joins **Batch B**.

## Step 4: correctness by area

Read with the risk in mind: Planning's calendar, schedule and line edits first, then the Tasks card's writes, the Time module's workday, and spot checks of the rest. The dashboard layout (1.8–1.11) was left out: it was built recently with tests for each change. A few cases were run against the real code to confirm them.

**What holds up well**

- **The working calendar:** UK public holidays, including Easter, the first and last Mondays and substitute days, worked out locally. Checked by hand: Christmas on a Saturday gives Monday 27 and Tuesday 28; Scotland's 1 and 2 January on a weekend move to Monday and Tuesday; Scotland has no Easter Monday. Dates are worked out in UTC throughout, so no daylight-saving slips.
- **The schedule:** forward and backward passes cover all three link types (after, starts-with and ends-with, with lags), dependency loops are reported rather than hanging, and today holds back tasks not yet started.
- **Weeks:** every week count uses ISO weeks (Monday first), whatever the computer's language.
- **Time:** a timed session past midnight is split between the two days, and an entry that ends after midnight is handled across a clock change.

### Findings

| Id | Severity | Where | Finding | Suggested fix |
|---|---|---|---|---|
| R4.1 ✅ fixed | Medium | `src/tickets/plan-form.js` (`planEditFile`, moving a task to another phase) | Moving a task to another phase in the task editor moves only its own line. Its steps and notes stay behind and end up under the task above it. Confirmed: moving B (with two steps) from Scope to Build leaves the steps under A. | Move the task with everything under it (as delete does with `planBelow`), indented to fit where it lands. Test. |
| R4.2 ✅ fixed | Medium | `src/tasks/collect.js:150` (`completeTask`), `src/tickets/plan-edit.js` (`planSetBox`) | Ticking a recurring task (🔁) on the Tasks card or in Planning only ticks it. The Tasks plugin would add the next one, so the task stops recurring. | When the Tasks plugin is on, complete through its API (`apiV1.executeToggleTaskDoneCommand`, which adds the next occurrence); without it, warn on a 🔁 task. Test with a stand-in. |
| R4.3 ✅ fixed | Low | the same two places | The ✅ date goes at the very end of the line, after a block id (`^abc`), so links to that block stop working. The Tasks plugin puts it before the block id. | Insert before a trailing `^id`. Test. |
| R4.4 ✅ fixed | Medium | `src/time/workday.js` (`workIdleCheck`, `workSeen`) | Only today and yesterday are checked for a workday left running. A day left running when Obsidian closed on Friday is still running on Monday, so Friday's worked time counts up to Monday morning (about 72 hours) on the timesheet. | Check every day that hasn't ended, and on start-up, ending each at its last activity. Test. |
| R4.5 — no change | Low | `src/tasks/helpers.js:56` (`addTaskAtHead`) | A new task from the Tasks card goes above everything in the Todo note, including a title heading of your own (`# Todo`). | No change: newest first, above everything, is deliberate (pinned by `test/tasks-weekly.test.mjs` since the Todo note was added). |
| R4.6 ✅ fixed | Low | `src/shared/plan.js` (`planLinkField`) | A starts-with or ends-with link with a negative lag (`a-2d`) is read as an id `a-2d`, so it shows only as a missing id, with no hint why. | Show it under the plan's problems, as a missing id is. |
| R4.7 ✅ fixed | Low | `src/shared/plan-calendar.js` (`planLeaveFor`) | Time off is matched to an owner by first name as a fallback; two people with the same first name can get each other's time off. | Match by first name only when it is unique among the people listed. |

**Verdict:** the scheduling maths is sound. The issues are at the edges where the plugin writes or keeps state: moved tasks losing their steps, recurring tasks, and a workday left running. R4.1, R4.2 and R4.4 make **Batch D**; R4.3, R4.5 to R4.7 can go with it, as they are small.

## Step 5: performance on a large vault

Measured with the real code on made-up vaults (Node 22 on the review machine, so a phone will be several times slower), and compared with the E2I vault (167 notes, about 138,000 words).

**What holds up well**

- **Listeners:** the `layout-change` handlers are cheap or debounced: Cards marks the nav and rebuilds only when moved between sidebar and main area; Planning's header buttons are debounced 300 ms; Write's note pattern returns at once when nothing changed. The two `modify` listeners are debounced (1.5 s) and filtered (the graph only for its own note).
- **The dashboard** redraws only while visible, 1.2 s after changes stop; a hidden dashboard catches up when shown. Word counts are cached per note by modified time.
- **One shared note index** (kernel) answers "notes with open tasks / done tasks / projects" without each module walking the vault.
- **The graph's** animation stops once the layout settles; the concept graph is capped at 120 nodes, so its analysis takes about 15 ms.
- **The schedule** itself is fast: 500 tasks in 13 ms.
- **Timers** are modest: the clock each second (text only), the rest every 10 s to 15 min.

### Findings

| Id | Severity | Where | Finding | Suggested fix |
|---|---|---|---|---|
| R5.1 ✅ fixed | Medium | `src/deck/weave.js` (`weaveFind`, `weaveFor`) | Weave checks every word of every note against all note names starting with that word. Names that start with common words ("Meeting …", "Project …") make it slow: 1,500 notes of 800 words took 1.6 to 2.3 s, with Obsidian frozen meanwhile. The E2I vault (167 notes) is about 0.2 s. | Index names by their first two words, so a common first word finds only the few names that fit; and pause every 100 notes so Obsidian stays responsive. Test that the results are unchanged. |
| R5.2 | Low | `src/deck/graph-view.js` (concepts), `src/deck/weave.js` | The concept graph reads and splits 1,500 notes in about 1.2 s in one go; Weave then reads the same notes again. | Read once for both, and pause between batches. |
| R5.3 ✅ fixed | Low | Planning dates (`planWorkdays` from the plan's start for each bar; `planWorkdaysBetween` per 🛫) | Each bar's date is found by walking day by day from the plan's start, so the cost grows with tasks × plan length: 100 tasks over 420 working days 41 ms; 500 tasks over 2,000 days 0.9 s. Typical projects are far below this. | Keep a list of the plan's working days (day n → date) per calendar and look dates up. Test that the dates are unchanged. |
| R5.4 | Low | `src/write/callout-lock.js` (`lockedRanges`) | The callout lock reads the whole note on each keystroke: 0.35 ms at 1,000 lines, 3 ms at 10,000, 23 ms at 50,000. Fine for notes; only very long ones would feel it. | Leave; or skip the scan when the note has no `locked` callout or math block, kept up to date from the changed lines. |
| R5.5 ✅ decided: keep as is | Low (decision) | `tools/build.mjs`, `dist/neon-work/main.js` | The bundle is 1.0 MB, a third of it comments; minified it would be 580 KB, without comments 670 KB. Obsidian reads it once at start (a few tens of ms on a desktop, more on a phone). | Decide: keep it as is (readable, so anyone can check the local-only promise), or drop comments at build (still readable, a third smaller). |

**Verdict:** no problems at the E2I vault's size. Weave (R5.1) is the one that would hurt a large vault; R5.3 is a cheap improvement. R5.1 and R5.3 make **Batch E**.

## Step 6: structure and tech debt

Compared with `docs/architecture.md`, and scored as the engineering:tech-debt skill suggests: priority = (impact + risk) × (6 − effort), each 1 to 5.

**What holds up well**

- **The shape matches the design.** A kernel runs six modules as child plugins, each with its own settings and clean-up; every module gets the guarded app; shared helpers load once, before the modules.
- **File sizes are under control:** no file over 400 lines (Planning's task editor sits right at it), and one job per file is mostly kept.
- **Upstream formats are respected:** module ids, view types, settings keys and command ids are unchanged, with migrations where defaults moved.
- **Colours** outside the generated palettes are only fallbacks for Obsidian's own colour variables.

### Findings

| Id | Type | Priority | Where | Finding | Suggested fix |
|---|---|---|---|---|---|
| R6.1 ✅ fixed | Documentation | 25 (impact 3, risk 2, effort 1) | `docs/architecture.md` | Out of date in places. "The dashboard grid" still describes the 1.6 fixed slots (`DASH_LAYOUT`, `SLOT_FALLBACK`), replaced in 1.8 by rows of 2 to 4 columns; nothing on per-device layouts and looks or the settings merge (1.11); the guard section doesn't say views now get the guarded app (R2.1), nor that Templater runs only over templates (R3.1); the shared-configuration table misses `NEON_PLAN`, `NEON_MOBILE` and `NEON_IGNORE`; Weave, This week and `task-done.js` aren't mentioned. | Bring it up to date (an hour's work). |
| R6.2 | Code | 18 (3, 3, 3) | `src/tasks/helpers.js` (`taskGroup`, `doneTaskOf`, `taskDisplay`) and `src/shared/plan.js` (`planTask`, `planText`) | Two readers of the same task-line format (the Tasks plugin's emoji dates, ids, priorities). R4.2 and R4.3 had to be fixed in both; the next change to the format will too. | One shared task-line reader in `src/shared/` that both use, moved over behind the existing tests. Worth doing on its own, not mixed with other changes. |
| R6.3 ✅ documented | Architecture | 20 (2, 3, 2) | 14 calls of `neonPlugin(app, …)`: `src/deck/areas-card.js`, `dash-ticker.js`, `src/tasks/props.js`, `plugin.js`, `new-note.js`, `collect.js`, `done.js`, `src/tickets/model.js`, `src/shared/plan-scope.js` | The design says modules never reach into each other and meet through the Dashboard API and events. In practice they call each other's methods directly: the Dashboard reads Time's raw `days` data and Projects' `collectProjects`; Tasks calls Projects' `newTicket` and three modules' folder methods; several ask the Dashboard's `isExcluded`. All handle a missing module, but each call ties one module to another's insides. | Either give each module a small, listed public surface (`provide` on the Dashboard API already exists: `inboxNote`, `newNote`) and use it; or keep `neonPlugin` and list in `architecture.md` which methods other modules may call. The second is cheap and honest; the first is cleaner. |
| R6.4 ✅ fixed | Code | 12 (2, 1, 2) | `src/deck/cards-view.js:7`, `src/shared/shared.js:26`, `src/research/constants.js:16, 33`, `src/research/plugin.js:19`, plus R1.5 | Neon Deck leftovers for features the fork removed: the Revisit feature (R1.5), the upstream "school" category chip and categories, the Research flashcard block and its `cards` setting. "Ticket" naming remains in 116 places across 39 files (the `tickets` folder, `newTicket`, `ticketService`, legacy ticket notes). | Remove the dead features with Batch A, keeping saved keys readable. Leave the "ticket" names that are ids or formats; rename internal ones only when a file is touched anyway, not in one sweep. |
| R6.5 ✅ fixed | Code | 20 (2, 2, 1) | `src/research/constants.js:25`, `src/deck/claude-card.js:83`, `src/deck/cards-view.js:358`; five front-matter regular expressions; `ymdAdd` (`src/shared/gantt.js`) and `planNextDay` (`plan-calendar.js`) | Small helpers written more than once: three "time ago" functions that show the same thing differently ("5m", "5m ago", "Dec 26"); five slightly different patterns for front matter (with and without a trailing line break, spaces after the closing `---`); two "add days to a date" functions. | One of each in `src/shared/`, with a test, and the UI's "time ago" made consistent. |
| R6.6 | Code | 8 (1, 1, 2) | `src/tickets/plan-*.js` (25 files), `src/shared/plan*.js` (7) | Planning is now about 4,900 lines, a module in all but name, spread between the Projects folder and `src/shared/`. | Move it into `src/tickets/plan/` (and keep the shared parts shared) when it is next worked on; no behaviour change. |
| R6.7 | Documentation | 10 (1, 1, 1) | 325 "fork" comments | Comments marking what differs from Neon Deck. The fork is now the product, and `FORK.md` records the differences; many of the comments are useful design notes, the label isn't. | Drop the "fork:" label when a file is touched; keep the explanation. |

**Phased plan**

1. **With Batches A and C** (one clean-up pass, no behaviour change): R6.1 (the doc), R6.4 (dead features), R6.5 (shared helpers).
2. **Next:** R6.3, at least the cheap half (list the methods modules call on each other in `architecture.md`).
3. **On its own, later:** R6.2 (one task-line reader), with the tests run before and after.
4. **When files are touched anyway:** R6.6 and R6.7.

**Verdict:** the debt is modest and well contained. The one item that will cost real time if left is R6.2 (two parsers of the same format); the rest is housekeeping.

### Batches A, C and F: what was done

- **Batch A** (`d43b0e6`): removed the unused helpers, constants, locals and methods (R1.1–R1.9); the rest of the removed features with them: the format bar's `toggleMark` and the `/flashcard` helpers (`cardLine`, `splitCard`, `placeCards`) and their tests and check, the never-wired "open settings at a setting" (`openSettingsAt`, `jump`, its flash style), and Revisit (stubs, callers, styles; `revisitDays` dropped from saved settings on load). Nothing you can see changes: the Revisit sort and chip were already unreachable. The 1.6 grid default moved into its migration test.
- **Batch C and R6.5** (`c22952a`): Mermaid names lose `<` and `>`; `activeLeaf` replaced; the Planning board's drag, the Tasks card's edit check and the callout lock's shake use their own window, so they work in a tab moved to a window of its own. One properties-block pattern (`FRONT_MATTER_RE`, `frontMatterEnd`), one "time ago" (`shortAgo`; the Dashboard's cards now show "4 Dec" after a week, where the card explorer's sidebar showed "23d" or "Dec 26"), one date adder (`planNextDay` uses `ymdAdd`). Tests: `test/shared-helpers.test.mjs`.
- **R6.1, R6.3** (this commit): `docs/architecture.md` brought up to date (rows, per device, settings merge, guarded views, Templater, Weave, This week, the shared objects) and the calls between modules listed with the methods others rely on.
- **R6.4, kept on purpose:** the upstream categories (used when there is no customers folder), the hidden `neon-cards` blocks (so old flashcards in notes don't show as raw text), and "ticket" names that are ids or saved formats.

## Step 7: test gaps

With the engineering:testing-strategy skill: test what can damage notes first, then the pure logic, and only smoke-test the views.

**Coverage can now be measured.** `test/load.mjs` used to join the sources into one string, so coverage couldn't say which file a line came from. It now runs each file as its own script in one shared context, under its own name; the tests run as before (272 pass), and `node --test --experimental-test-coverage --test-coverage-include='src/**' test/*.test.mjs` gives coverage per file (added to `CLAUDE.md` and `docs/architecture.md`).

| Area | Lines covered | Functions run | Size |
|---|---|---|---|
| Shared helpers | 75% | 78% | 2,639 lines |
| Projects and Planning | 47% | 59% | 4,763 |
| Dashboard | 32% | 41% | 6,664 |
| Tasks | 28% | 26% | 1,407 |
| Time | 28% | 27% | 1,371 |
| Research | 27% | 24% | 999 |
| Write | 21% | 24% | 594 |
| **All** | **41%** | | 18,437 |

The kernel's own tests (`kernel-safe-mode`, `view-guard`) load the code their own way and aren't counted yet.

**What is well covered:** the pure logic the plugin depends on: the dashboard layout (98%), Planning's line edits and forms (99%), the guard (95%), task completion (93%), Templater hand-off (91%), pins (100%), the time log notes (77%).

**What isn't:** the views and settings pages (3–12%), and many of the methods that write notes, which are tested only through the pure functions they call, if at all.

### Findings

| Id | Severity | Where | Finding | Suggested fix |
|---|---|---|---|---|
| R7.1 ✅ fixed | Medium (a bug, found while looking at untested code) | `src/research/links.js:46` (`linkMention`, 20% covered) | Research's "link this mention" has the two faults Weave had: a mention in a table row gets a link with a bare pipe, which splits the cell (as R2.3); and the link is written with the bare file name, so where two notes share that name it can point at the other one (Weave uses `fileToLinktext`). | Share Weave's table-aware link writing (`weaveInTable`) and use `fileToLinktext`. Tests for both. |
| R7.2 ✅ fixed | Low | `test/kernel-safe-mode.test.mjs`, `test/view-guard.test.mjs` | The kernel's tests build their own sandbox, so the kernel (mother, settings merge, views, links) is missing from the coverage figures. | A `loadKernel()` in `load.mjs` that runs the kernel files the same way. |
| R7.3 ✅ fixed | Medium | the methods that write, by area (coverage of their file) | No test drives these with a stand-in vault, so a change that breaks them would pass the tests: **Tasks** `editTask` and `writeQuickTask` (35%), New note's submit, which can rename your note and bin an empty one (`helpers.js` 43%); **Research** topic rename and delete, `addSection` (24–30%); **Dashboard** `moveTo`, `renamePins` and folder colours after a rename, the pin board's `addPins` / `unpin` (`files.js` 28%, `island.js` 18%); **Planning** the edit queue (`writeEdit`), Write dates (`plan-dates.js` 26%), `fillPrefix`, `toggleScheduled`, the report's folder and replace; **Kernel** `adoptData` (moves an older version's data), `readState` with a damaged `modules.json`; **Time** adding, editing and deleting entries (`entries.js` 36%), the tracker's session (22%). | One test per method with a stand-in vault, as batch D did for `completeTask` and `deletePlanTask`: what the note says after, and that nothing else changed. Start with Tasks, New note and Research (they write your notes most), then Dashboard moves, then the rest. |
| R7.4 ✅ fixed | Low | `src/deck/text-network.js` (12%) | The graph's maths has no tests: word splitting, the topic grouping (Louvain), bridges (betweenness). | A few small graphs with known answers. |
| R7.5 | Low | views and settings pages (3–12%) | No test opens a view, so an error that only appears when drawing (a missing method, a bad name) is found by hand. | Optional: smoke tests that build each view against a small element stand-in and check it draws without throwing. Worth it only if such errors keep turning up. |

**Targets:** every method that writes a note has at least one test (R7.3); shared helpers stay above 75%; pure logic files above 80%; views by hand, or smoke tests (R7.5).

**Verdict:** the foundations are well tested; the gap is the layer that turns them into writes. R7.1 and R7.3 make **Batch G**.

### Batch G: what was done

- **R7.1:** Research's link uses Obsidian's link text and escapes the pipe in a table; the table check is now shared by Weave and Research (`inTableRow` in `src/shared/shared.js`).
- **R2.8** (found again while testing topics): deleting a research topic now counts its notes, other files and subtopics.
- **R7.2:** `test/load.mjs` gained `loadKernel()`; the kernel is now in the coverage figures (27%; its start-up test keeps its own richer stand-in). The stand-in also has distinct `TFile` and `TFolder` classes and Obsidian's `createFragment` / `createDiv` / `createEl`.
- **R7.3:** `test/write-paths.test.mjs`, 11 tests with a stand-in vault: Research's link (table and shared name), Tasks' edit and quick task (Todo made if missing), Research rename (never overwrites) and delete (what goes), Dashboard moves (never overwrites) and pins and colours after a folder rename, the pin board, New note's rename and bin (only an empty note), Planning's edit queue (three quick edits in order) and Write dates, Time entries, the kernel's state file (a damaged one keeps read-only on; per-device keys never saved).
- **R7.4:** `test/text-network.test.mjs`: words, topics (two groups found), bridges (the joining nodes), the whole analysis.

| File | Before | After |
|---|---|---|
| `research/topics.js` | 30% | 61% |
| `time/entries.js` | 36% | 63% |
| `deck/text-network.js` | 12% | 72% |
| `tasks/collect.js` | 35% | 51% |
| `research/links.js` | 20% | 40% |
| `tickets/plan-dates.js` | 26% | 39% |

**Finished** (`test/write-paths-2.test.mjs`, 6 tests, no new bugs): the kernel copying an older version's settings in (never over settings already there; the old file stays), the time tracker (a session past midnight split between the days; joining the last entry within the idle time; short glances adding up to an entry at a minute; a note set to untracked keeping nothing), and files dropped onto the Dashboard (a taken name gets a number, folders come in whole, nothing is overwritten). `test/load.mjs` gained `utcMoment`, a small moment() on real dates for tests where days matter. Coverage: `time/tracker.js` 22% → 62%, `deck/files.js` 33% → 48%; 293 tests.

**Left on purpose:** R7.5 (tests that open each view): they need a much fuller page stand-in and would only catch errors you'd see the moment you open the view; none turned up in this review. Worth adding only if such errors start to recur.

## Step 8: accessibility, dashboard usability, docs

With the design:accessibility-review (WCAG 2.1 AA) and dashboard-design:dashboard-review skills. **How it was checked:** accessibility from the code and styles (not with a screen reader or keyboard in Obsidian); the dashboard and Planning from the screenshots in `docs/screenshots` (desktop, light mode, the sample vault). Phone, tablet, dark mode and the empty, loading and error states were not seen.

**What holds up well:** buttons are real `<button>`s with tooltips or names (the `button` and `pills` helpers); every palette is contrast-checked by `tools/palettes.mjs` (text 12:1, secondary text and links 4.5:1, accents 3:1); most animations, the count-up numbers and the pin board honour *reduce motion*; inputs keep a visible focus ring; drag actions have a menu or button alternative (Move / Swap / Shorter / Taller in Edit layout, the task menu on the board); the Planning List view is a text version of the Gantt chart.

### Findings

| Id | Severity | Where | Finding | Suggested fix |
|---|---|---|---|---|
| R8.1 ✅ fixed | Major (WCAG 2.1.1, 4.1.2) | about 55 clickable `div`s and `span`s; only one `tabindex` in `src/` | Many things that act on a click can't be reached or used from the keyboard, and a screen reader doesn't know they do anything: the Tasks card's tick box (no checkbox role or name: a task can't be ticked without a mouse), the Inbox, Research, Projects and Claude rows, board cards, Planning's problem lines, Time entries, the Activity calendar's days, the callout lock. | One shared helper (`clickable(el, onClick, { label, role })`): `tabindex="0"`, a role (`button`, or `checkbox` with `aria-checked` for the tick box), a name, and Enter / Space. Use it in those places. |
| R8.2 ✅ fixed | Major (WCAG 1.4.3) — decision | `--nd-faint` (2.5:1), used as text colour in about 50 rules | Faint text carries information: dates (`.nd-ci-when`, `.nd-inbox-when`), Planning's table headings and ids, folder paths, legends, empty-state messages. Text needs 4.5:1. | Either use `--nd-muted` (4.5:1) for anything that informs and keep faint for borders, disabled and done items; or raise faint to 4.5:1 in `tools/palettes.mjs` (muted to about 6:1 to keep three steps), which changes the theme too. |
| R8.3 ✅ fixed | Medium (WCAG 1.4.1, 1.1.1) | `src/shared/plan-draw.js` (Gantt), `src/time/widget.js` (donut) | A Gantt bar's state (ready, waiting, blocked, due soon, overdue, done) is shown by colour alone; the legend explains it but the bar doesn't say it. The chart SVGs have no name. | Each bar's tooltip and `aria-label` say its task, state and dates; a pattern on blocked and overdue bars; `role="img"` and a one-line summary on each chart. |
| R8.4 ✅ fixed | Low (WCAG 2.2 2.5.8) | `.nt-check` (17 px; 20 px on phones) | The tick box is smaller than the 24 px minimum target. | A 24 px hit area around it (padding or a pseudo-element), the box drawn the same size. |
| R8.5 ✅ fixed | Low (WCAG 2.3.3) | animations in `styles-tracker.css`, `styles-tones.css`, `time/styles.css`, `styles-sidebar.css`, `styles-dashboard.css` | These five files animate without a *reduce motion* rule. | One rule for all of the plugin's views under `prefers-reduced-motion`. |
| R8.6 ✅ fixed | Low | six rules at 8–10.5 px | Very small text (calendar weekday letters, chips). | 11 px at least. |
| R8.7 ✅ fixed | Should fix (dashboard) | Stats card | Numbers without a period: "25m time worked", "1 day worked", "0 tasks done": this month? this week? | The period in the card's subtitle or each tile's label ("this month"). |
| R8.8 ✅ fixed | Should fix (Planning) | `src/tickets/plan-view.js` header | A one-sentence summary of about twelve facts, then up to four warning lines, push the chart down the page and are slow to read. | The summary as a row of short chips; the warnings folded under "4 problems ▾". |
| R8.9 ✅ fixed | Should fix (Planning) | the Gantt's today line | Today is drawn in the same red as overdue bars and the critical-path highlight. | Today in the accent or a neutral colour. |
| R8.10 — not now (your call) | Nice to have (dashboard) | the dashboard's header | Ten buttons repeat the sidebar list; on a narrower window they wrap. | Keep New note, Today, This week and Edit layout; the rest are a click away in the sidebar (or one "Open ▾" menu). |
| R8.11 ✅ fixed | Docs | `FORK.md` | Still describes the *Weekly review template* (replaced by the This week view in 1.8) in the features table and the E2I settings table. | Describe This week instead; drop the template row. |
| R8.12 | Docs | `docs/screenshots/` | Most screenshots predate recent changes: `dashboard.png` (30 Nov: no This week button or Research card, the old clipped Inbox placeholder); Planning, Tasks, Projects, Research and Time (17–19 Nov, before the darker palettes). | Retake when 1.12.0 is out. |

The README's *Settings → …* paths were checked against the setting names in the code: all exist.

**Verdict:** the plugin is usable with a mouse and reads well, but keyboard and screen-reader use is the weak spot (R8.1), and faint text is too faint for what it carries (R8.2). R8.1, R8.3–R8.5, R8.9 and R8.11 can be fixed without design decisions; R8.2, R8.7, R8.8 and R8.10 need your call; R8.12 is yours (screenshots).

### Batch H: what was done

Your calls: R8.2 as "muted for text that informs"; R8.7, R8.8 and R8.9 yes; R8.10 not now.

- **R8.1:** `clickable()` (`src/shared/shared.js`) makes an element focusable, gives it a role and a name, and lets Enter and Space click it; used on about 50 elements (rows in every card and tab, board cards, Gantt bars and link arrows, problem lines, calendar days, Time entries, status-bar items, the callout lock), and on every file row through `bindFileMouse` (the menu key opens its menu). The Tasks card's tick box is a `checkbox` with a name and `aria-checked`. A focus ring shows for keyboard focus only (`src/shared/a11y.css`).
- **R8.2:** 47 rules that used the faint colour for text now use muted (4.5:1); faint stays for done, cancelled, paused and hidden rows. The note theme's level-6 headings too. Planning's problem lines use the link colour (4.5:1) rather than the accent (3:1).
- **R8.3:** each Gantt bar's tooltip and name say its task, state, dates and whether it is on the critical path (`planBarLabel`); blocked and overdue bars, and their legend swatches, are hatched as well as coloured; the chart is a named group.
- **R8.4:** the tick box has a 24 px target around it. **R8.5:** one *reduce motion* rule covers all of the plugin's views. **R8.6:** nothing under 11 px except the Stats tiles' labels (10 px; 9 px on narrow screens), which have no room for more.
- **R8.7:** the Stats card says "totals so far · hover a number for this month"; the tasks tile says "6 wk" when it counts six weeks.
- **R8.8:** Planning's summary is a row of chips (counts, markers, the forecast; the baseline note in the forecast's tooltip); two or more problems fold under "⚠ N things to look at", remembered while the tab is open. The header code moved to `src/tickets/plan-header.js`.
- **R8.9:** today's line is a dashed accent line, with "Dashed line: today" in the key.
- **R8.11:** `FORK.md` describes This week instead of the weekly review template.
- Tests: `test/a11y.test.mjs` (keyboard and names, the checkbox, bar labels, summary chips, no faint text that informs, reduce motion, sizes); 298 tests.

**Still open:** R8.10 (fewer header buttons, not now), R8.12 (screenshots, after 1.12.0). Not seen in Obsidian yet: check the focus ring, the folded problems and the hatching look right in both modes.
