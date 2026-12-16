# Neon Work — architecture

One Obsidian plugin (`neon-work`) made of a kernel and six modules. This page is the current design; `MAP.md` lists every file and function, `FORK.md` what differs from upstream Neon Deck 2.2.0.

## Shape

```mermaid
flowchart TB
  O[Obsidian] --> K["Kernel: NeonMother<br/>src/kernel/mother.js"]
  K -->|guarded app| D["Dashboard<br/>src/deck"]
  K -->|guarded app| T["Tasks<br/>src/tasks"]
  K -->|guarded app| P["Projects<br/>src/tickets"]
  K -->|guarded app| R["Research<br/>src/research"]
  K -->|guarded app| TI["Time<br/>src/time"]
  K -->|guarded app| W["Theme<br/>src/write"]
  K --> S["Settings page<br/>src/kernel/settings-page.js"]
  T & P & R & TI & W -->|deckApi: widgets, captures, actions, facts| D
  SH["Shared helpers<br/>src/shared/shared*.js, guard.js"] -.-> K & D & T & P & R & TI & W
```

- **Kernel** (`src/kernel/mother.js`): the plugin Obsidian loads. It runs each module as a **child `Plugin`** with its own id, data folder and settings, so Obsidian's Plugin lifecycle removes everything a module registered when it is switched off. It also:
  - gives every module a **guarded `app`** (see *Read-only guard*);
  - keeps the kernel state in `modules.json`: module switches, safe mode, read-only, the base folder and the open settings section;
  - names each module `<plugin name> – <section>` (command palette, notices) and sets `NEON_APP.name`, so the UI always uses the plugin's manifest name;
  - refuses to start when the original Neon Deck is also enabled (same views and commands);
  - gives every **view** a module builds the module's guarded `app` too (`hookViews` in `src/kernel/views.js`; Obsidian would build it with its own);
  - **merges settings changed on another device** (`src/kernel/settings-sync.js`, 1.11): before a module saves, its `data.json` is read and, if another device changed it, merged three ways (what this device changed wins, the rest comes from the file); every 30 s, on window focus and when Obsidian reports a change, the files are checked and the module is told (`onExternalSettingsChange`).
- **Settings page** (`src/kernel/settings-page.js`, `settings-defs.js`; minAppVersion 1.13.0): the plugin's only page in Settings, one `PluginSettingTab` whose `getSettingDefinitions()` Obsidian draws and searches (no `display()`). It returns a short main page (read-only, base folder, Detect, Sections, Start-up, Version) and a page per module: *Use <Section>*, the module's items, *Help for <Section>*. Each module gives plain objects from `settingItems()` (local keys, an Advanced group last) and optionally `onSettingChanged(key, value)`, which carries what a change must do (rescans, palettes, folders); validation stays in the module's load code. The kernel prefixes every control key with the module id (`neon-tasks.taskTag`, `settingsPrefix`) and routes `getControlValue` / `setControlValue` back by `settingsRoute`; kernel keys are `kernel.*` (switches are `kernel.on.<id>`). A module whose value is not simply `settings[key]` answers through `getSettingValue(key)` / `setSettingValue(key, value)` (the Dashboard's look, kept per device kind). The **Theme** page (Write's section) combines the Dashboard's `themeItems()` (palette and pattern) with Write's own items under *In notes*. After a module is switched or another device changes its settings, `redrawSettings()` calls the tab's `update()`. `settingsLint` (tested) keeps names in sentence case and descriptions to one short sentence. `BaseFolderModal` asks for the base folder on first start.
- **Modules** (`src/<module>/`). Each has `plugin.js` (the Plugin class: load, settings, events) and job files that add methods with `Object.assign(Class.prototype, { ... })`. Module ids and folders keep upstream's names, so saved data and layouts carry on:

| Section | Module id | Folder | Class | Main view type |
|---|---|---|---|---|
| Dashboard | `neon-deck` | `src/deck` | `NeonDeck` | `neon-deck-dashboard`, `neon-deck-cards`, `neon-deck-graph` |
| Tasks | `neon-tasks` | `src/tasks` | `NeonTasks` | `neon-tasks-view` |
| Projects | `neon-tickets` | `src/tickets` | `NeonProjects` | `neon-deck-tickets` |
| Research | `neon-research` | `src/research` | `NeonResearch` | `neon-research` |
| Time | `neon-time` | `src/time` | `NeonTime` | `neon-time` |
| Theme (was Write) | `neon-write` | `src/write` | `NeonWrite` | — |
| People | `neon-people` | `src/people` | `NeonPeople` | `neon-people` |

- **Shared** (`src/shared/shared.js`: format, DOM, categories, mobile; `shared-notes.js`: files, daily notes, `writeNote`, the base folder, ignored tags; `shared-ui.js`: modals, path suggestions, long press; plus `guard.js`, `note-index.js`, `task-done.js` (completing a task line: ✅ before a block id, recurring tasks through the Tasks plugin's API) and the `plan*.js` planning helpers): helpers every module uses, the read-only guard and the note index. One copy, loaded before the modules.
- **Recently done** (`src/tasks/done.js`, `closedActivity` in `src/tickets/actions.js`): finished work is read from the notes, not logged. The index flags notes with ticked tasks (`withDoneTasks(since)` uses the note's modified time to skip old ones); the Tasks module reads their ✅ dates (six weeks), the Projects module their closed dates, and both hand rows to the Dashboard.
- **Help** (`src/shared/help.js`, `help.css`; `tools/help.mjs`): the build cuts the README into topics (`NEON_HELP` in main.js); a ? button in every tab's header opens that part's topic in a modal. Pictures and relative links become links to the files on GitHub at the version's tag; nothing is loaded from the network.
- **Mobile** (`NEON_MOBILE`, `DESKTOP_ONLY_MODULES` and `installLongPress` in `src/shared/shared.js` and `shared-ui.js`, styles in `src/shared/mobile.css`, built last): Obsidian's `Platform` decides at start-up. The kernel skips the Time and Write modules on mobile without changing the saved switches; the Dashboard drops the card explorer and graph; a long press inside Neon Work's views sends a `contextmenu` event. Every mobile rule is scoped to `body.is-mobile` / `.is-phone` / `.is-tablet`.
- **Planning** (`src/shared/plan.js`, `plan-scope.js`; `src/tickets/plan-*.js`): a project's task lines read as a plan (ids, dependencies, durations, owners, markers), scheduled in working days with the critical path; the Planning view (Gantt drawn by the plugin as SVG, board, graph, list), the task editor and the project rows' summaries. Design and decisions: `docs/project-plans.md`. A task's duration is its estimate and is never changed: a done task's real length comes from its 🛫 and ✅ dates (`src/shared/plan-actual.js`, 1.13.0), and the schedule places it there, so what follows starts after its real finish; the editor, the List's Days cell and the Gantt's tooltip show the estimate against it. ⏳ scheduled isn't a real start. Colours (`src/shared/plan-colours.js` and `plan-colours.css`, 1.13.0) are Planning's own and fixed, never the theme's or a palette's: a bar's `kind` is its state only (its fill), and `late` ('overdue' | 'forecast') and `lateStart` are marks drawn on top (red outline and hatching, a red tick at the end, an amber flag at the start). Markers and the critical path are in ink (the theme's text colour, the only theme colour used, for contrast). The Planning views and both timelines share the table and the legend (`planLegend`); `test/plan-colours.test.mjs` fails if a theme colour comes back. The project's status (`projectStage`: not started, active, on hold, blocked, done, cancelled) is passed to `planGanttText` as `stage`: on hold nothing is forecast, closed nothing is late, not started no late starts (`test/plan-stage.test.mjs`). Subtasks (1.13.0, `src/shared/plan-tree.js`): a task indented under a task is its subtask (`parent`, `children`, `depth`, set by `planAddSteps` / `planLinkTree`); a summary isn't scheduled itself but spans its subtasks (`planSchedule`), its state is theirs rolled up (`planState`), a ⛔ on it holds its subtasks and a link to it means its last task; `planGanttText` builds summary bars from their subtasks' bars and takes `open(t)` for folding (`src/tickets/plan-levels.js`: Levels and ▸ / ▾, kept with the tab); arrows to hidden tasks go to the folded summary (`planGanttLinks`). `test/plan-tree.test.mjs`. A summary runs at least its own duration (`fsum` links in `planSchedule`, 1.14.0). `plan-order: sequence` on a project note (`planSequenceOn`, read in `planCollect`): `planSequence` gives each task with no ⛔ `t.after` = the task above it at its level, used like a ⛔ by the schedule and the states, never written or drawn. Moving under a parent: `src/tickets/plan-move.js` (pure: `planMoveBlock`, `planInsertUnder`), used by `planEditFile`; the editor's Parent field and Add subtask: `plan-editor-parent.js`. Tasks without dates: `planAnchored` (plan-colours.js) decides which tasks' places follow from a real date; the rest are hatched.
- **Timelines** (`src/shared/gantt.js`): builds Mermaid Gantt text from sections of dated items (`ganttText`, window clipping, safe names, today marker) and draws it with Obsidian's own Markdown renderer, so no chart library is bundled. `timelinePanel` adds the zoom pills and *Copy as Mermaid*. Projects (`src/tickets/timeline.js`) and Tasks (`src/tasks/timeline.js`) only turn their items into sections.
- **Note index** (`src/shared/note-index.js`): one list of the vault's notes with their metadata, tags and whether they hold open tasks. The kernel keeps it current from Obsidian's events (`changed`, `delete`, `rename`, the first `resolved`); modules ask `noteIndex(app)` for `projects()`, `withOpenTasks()` and `withProperty(key)` instead of each walking every note. Each module still caches its own results (for example the project list until a project note changes).
- **Weave** (`src/deck/weave.js`, 1.7): in the Graph tab's panel, pairs of notes that name each other (file name or alias) in plain text without a link. Names are indexed by their first two words; the view works through the notes in batches of 100, pausing between them. *Link* writes the first mention as a link through `writeNote`; *Ignore* and *Skip folder* are settings (`weaveIgnore`, `weaveSkip`).
- **This week** (`src/deck/week.js`, `week-view.js`, 1.8): a view, not a note: done, edited and new notes, and time, for the current or an earlier week (`WEEK_BACK`); *Save as note* writes a copy with plain names into the review folder.
- **Per device** (`src/deck/device.js`, 1.11): the dashboard's layout and look can differ by kind of device (desktop, tablet, phone; settings `dashByKind`, `lookByKind`, synced) or for this device only (Obsidian's local storage: `neon-work-layout`, `neon-work-look`, not synced). A tablet keeps one layout per orientation; a phone edits a simple list. `devicePick` chooses: this device, else its kind, else the desktop's.

## Shared configuration

Settings that several modules need live in small shared objects, filled by whichever part owns the setting:

| Object | Set by | Holds |
|---|---|---|
| `NEON_APP` | kernel | the plugin's display name (`appName()`) |
| `NEON_GUARD` | kernel | read-only on/off, the plugin's own folder, notice timing |
| `NEON_BASE` | kernel | the base folder; `basePath(name)` and `locPath(setting, name)` turn an empty location into `<base>/<name>` |
| `NEON_PROJECTS` | Projects | the project tag, status value → group map, status order, cancelled value |
| `NEON_CATS` + `CATS`, `CAT_LABEL` | Projects / Dashboard (`refreshCategories`) | customers as categories, from the folders in the customers folder; the upstream four categories when there is none |
| `NEON_DAILY_FALLBACK` | Dashboard | daily-note folder, format and template used while the core Daily notes plugin is off |
| `neonIndex` | kernel | the shared note index (`noteIndex(app)`) |
| `NEON_PLAN` | Tasks, Projects | Planning's task tags, project folders, Holidays note name, "me", and the plan's working calendar while one is drawn |
| `NEON_MOBILE` | shared (start-up) | phone or tablet, and which modules and views are desktop only |
| `NEON_IGNORE` | Dashboard (`setIgnoredTags`) | tags whose notes every module leaves out (`isIgnoredNote`) |

## How the parts meet

- **Modules never import each other.** They meet through the Deck API (`deckApi(app)`: widgets, capture targets, sidebar actions, facts, week lines, recently done, exclusions, services) and workspace events (`neon:task-done`, `neon:project-changed`, `neon:time-entry`). A module that is off is simply absent; every caller handles `null`.
- **Calls between modules.** Besides the Deck API's services (`provide` / `service`: `newNote` from Tasks, `inboxNote` from the Dashboard, `timeDay` and `timeRange` from Time; 1.16: `peopleTasks` from Tasks, `peopleProjects` and `peopleTimeOff` from Projects, for the People section), modules call a few of each other's methods through `neonPlugin(app, id)`, always checking for `null` (the module is off). These are the methods other modules may rely on; keep them stable or change their callers too:

| Module | Methods other modules call | Called from |
|---|---|---|
| Dashboard (`neon-deck`) | `isExcluded(file)`, `inboxFolder()`, `reviewFolder()` | Tasks (`collect.js`, `done.js`, `new-note.js`, `props.js`), Projects (`model.js`), Planning (`plan-scope.js`) |
| Tasks (`neon-tasks`) | `openTasks`, `doneTasks` (lists it keeps), `quickPath()`, `isTaskSource(…)` | Dashboard (`areas-card.js`, `dash-ticker.js`), Projects (`calendar-data.js`) |
| Projects (`neon-tickets`) | `activeProjects()`, `collectProjects()`, `newTicket(…)`, `projectFolder()` | Dashboard (`areas-card.js`, `dash-ticker.js`), Tasks (`plugin.js`, `props.js`) |
| Time (`neon-time`) | `days` (its saved day records), `logFolder()` | Dashboard (`dash-ticker.js`), Tasks (`props.js`) |

  Reading another module's data directly (`days`, `openTasks`) ties the reader to its shape; a service is the better route for anything new (review R6.3).
- **The sidebar list** (Dashboard, Cards, then each module's action by `order`, then Graph) opens views in one main pane; `MAIN_VIEWS` lists the views that share it.
- **The dashboard** (1.8) is a stack of rows (`dashRows`, `src/deck/dash-layout.js`): each row has 2 to 4 columns and its own height (dragged in pixels, at least `DASH_MIN_ROW`, or a share of the window) and holds cards side by side, drawn on one 12-column CSS grid. Hidden cards go to hidden rows under the rest. A module provides a card with `registerWidget`; *Edit layout* (`dash-edit.js`) moves, widens, hides and sizes them, with Cancel. Layouts saved by 1.6–1.7 (a 4 × 4 grid of named areas) are turned into rows on load (`dashFromGrid`). A standard row added later (`DASH_LATER_ROWS`: the Calendar's, 1.15.0) that none of a saved layout's cards are in is added whole, after the others; any other new card joins the last row with room.
- **The Calendar card** (1.15.0) belongs to the Projects module (`src/tickets/calendar-*.js`), since it needs the projects and their plans: project tasks come from `planCollect` with their Planning state (cached until a project note changes), other dated tasks from the note index (cached by each note's last change). The same data reaches the **Tasks card** (1.15.1: its 7 days view, and the colours of project tasks in All) through the Dashboard's `calendar` service; without the Projects module the card works from its own tasks. Markers and their rules are shared (`src/shared/cal-marks.js`), in Planning's fixed colours. Read only.
- **Exclusions:** stats, the graph, tasks and projects skip the excluded folders: the setting, the templates folders (core Templates and Templater), top-level archive folders, and any a module registers.

## Notes the plugin reads

| What | How it is recognised |
|---|---|
| Project | `project` (setting) in the `tags` property; status from `status`, customer from `customer` or the customer folder; `started`, `due`, `completed`, `cancelled`, `remind`, `stage`, `note` |
| Task | a checkbox line (`[ ]`, `[/]`) with `#task` (setting) anywhere; every checkbox in notes tagged `tasks`, in recent daily notes and in the Todo note; dates as in the Tasks plugin (📅 ⏳ 🛫 ➕ ✅) |
| Daily or weekly note | the core Daily notes plugin's folder and format (formats with folders, e.g. `YYYY/YYYY-ww`, match the path) |
| Research note | any note in a research section (folder or `*` pattern); status from `status` (setting) |
| Category | the `customer` property, else the folder under the customers folder |
| Claude card | the `claude` property (`process`, `refine` → waiting; `updated` → to review) |

## Writing

- **Read-only guard** (`src/shared/guard.js`): while read-only is on (the default), the guarded `app` given to every module refuses `vault` (create, modify, process, append, delete, trash, rename, copy), `fileManager` (renameFile, processFrontMatter, trashFile) and `vault.adapter` writes, apart from the plugin's own folder under `.obsidian/plugins/`. `writeNote` checks it too. A refused write after a click or key press shows a notice; background jobs are refused quietly. Obsidian's real `app` is never changed. Views get the guarded `app` too (1.12.0), so a write started from a tab (a Planning report, a graph's *Create note*) is refused like any other. Editing commands run in the note being typed in (Write's Insert table, divider and the like) are typing aids and work either way.
- **When writes are allowed**, the plugin writes only for an action you take (tick or add a task, change a project's status, create a note, pin something) or for its own notes (time log, weekly review, pin board). It never moves or renames notes on its own.
- **One write path:** text changes go through `writeNote(app, file, fn)`: one write at a time per note; when the note is open in an editor, the change is applied there as a minimal edit, so the cursor and undo stay. Property changes go through `processFrontMatter`.
- **Templater** runs only over text that came from one of your templates (`createUnique(…, { templater: true })`, `ensureToday`), never over captured text, task text or note names (1.12.0), so `<% … %>` in those stays text. An Inbox note from the Inbox template gets Templater first; the captured text is added after.
- **Templates** are filled by `applyTemplate`: `{{title}}`, `{{date}}`, `{{date:FORMAT}}`, `{{time}}`, `<% tp.file.title %>` and `<% tp.date.now("FORMAT") %>`.

## Rules the code relies on

- **100% local:** no network, no system notifications, no `child_process`, no `eval`, no `innerHTML` with data. Fonts are embedded in `styles.css`.
- **Isolation:** a module that throws while starting is stopped alone; if the plugin crashed while starting, the next start is safe mode (all modules off).
- **Keep formats:** settings keys, note formats, command ids and view types don't change without a migration. Settings from earlier builds are migrated on load (for example `dropOldDefaults` clears unused `Neon/…` paths).
- **UI text** names the plugin with `appName()` and the parts by their section names (Dashboard, Tasks, Projects, Research, Time, Theme).

## Build and checks

- `node tools/build.mjs` joins `src/` (order in `tools/files.json`) into `dist/<manifest id>/{main.js,styles.css,manifest.json}`; each module is wrapped in its own scope, and the kernel comes last.
- `node --test test/*.test.mjs`: unit tests on the real source files with a small Obsidian stand-in (`test/load.mjs`, which runs each file as its own script in one shared context, so coverage and stack traces name the file; add `--experimental-test-coverage --test-coverage-include='src/**'` for coverage).
- `node tools/check.mjs dist`: local-only rules, cleanup, timers, writes, CSS, file sizes.
- `node tools/map.mjs` regenerates `MAP.md`.

## Open

- **One task-line reader** (review R6.2): the Tasks module (`src/tasks/helpers.js`) and Planning (`src/shared/plan.js`) each read the Tasks plugin's line format.
- **Note index for the rest of the dashboard:** stats, the graph and the card explorer still list notes themselves (cheap, but they could use the index too).
