# ✦ Neon Work

A command centre for an Obsidian vault: a dashboard, projects, tasks, time tracking, research notes and a few writing touches, in a neon look with background patterns, now with project planning: Gantt charts, a kanban board and reports.
By Kevin Mulholland, built on [Neon Deck](https://github.com/Yobzs/neon-deck-obsidian) by Yobzs.

> [!NOTE]
> **1.15.0:** new **Calendar** and **Next 7 days** dashboard cards show every task with a date, project tasks included: a marker for each start, scheduled, due or done date, in Planning's colours, with red and amber rings for overdue and late starts; hover for the task, click to open it. See [the release notes](docs/release-notes/1.15.0.md).
>
> **1.14.0:** planning fields (`[duration:: ]`, `[owner:: ]`, 🆔, ⛔…) get a light grey background in project notes; `plan-order: sequence` makes tasks follow the one above them; what follows a milestone starts the next day; a parent task runs for at least its own duration; the task editor has a Parent field and Add subtask; a task waiting for dated work no longer counts as without dates. See [the release notes](docs/release-notes/1.14.0.md).
>
> Earlier releases: see [all the releases on GitHub](https://github.com/27escape/neon-work-obsidian/releases).

Neon Work sits on top of a vault you already have:

- **Read-only by default.** It reads your notes and changes nothing until you switch read-only off, and even then only when you act (tick a task, set a status, create a note). Editing commands you run in the note you're typing in (Insert table, divider and the like) work either way, like typing.
- **It never moves your files**, and creates nothing until a feature needs it.
- **It reads your own conventions**: notes tagged `project`, `#task` lines, a `status` property, customer folders (`1.Customers/<customer>/…`), your templates and your daily (or weekly) note settings.

Everything runs **100% locally**: no network calls, no telemetry, no remote fonts or code, no `eval`. [FORK.md](FORK.md) lists everything that differs from the original plugin; [docs/architecture.md](docs/architecture.md) describes how it is built.

![The Neon Work dashboard](docs/screenshots/dashboard.png)

## What it does

The plugin has six parts (Planning is part of Projects). Each can be switched off in the settings, and the others keep working. A list at the top of the left sidebar (Dashboard, Cards, Inbox, Tasks, Projects, Time, Research, Graph) opens each one in a tab of its own, or goes to its tab if it is already open, as do the dashboard's buttons. A note opened from them opens where Obsidian opens notes from its file explorer (with the Open Tab Settings plugin, in a new tab), but never in place of one of the plugin's pages: then it gets a new tab. Ctrl or Cmd-click always opens a new tab, Shift-click a split. The **?** button at the top of each tab opens this guide inside Obsidian, at the part you are in, with links to the pictures here.

### Dashboard

- **Cards** on one page: Totals, Vault pulse, Recently done, Activity (a month calendar, and this week with two weeks either side), **Inbox** (open inbox notes, by first line, with an Add box), Tasks, Todo, Projects, **Calendar** (below), Time today, **Research** (how many notes are still to research across every research section, and the ones still to research edited most recently, with their status; researched notes are on the Research tab) and the **Claude card** (notes whose `claude` property asks for Claude's work, and notes Claude changed for you to review).
- **Edit layout:** the button in the dashboard's header. The dashboard is a stack of rows, each with **2, 3 or 4 columns** and **its own height**. Drag the bar under a row to make it taller or shorter (double-click it to go back to a share of the window); pick its columns on the same bar. On each card: drag it onto another to swap them (or use Swap), **Move** it to another row or a new one, make it a column narrower or wider (− / +), or **Hide** it. Hidden cards leave their row and wait in rows of their own under the others, four to a row: in Edit layout they're shown faded at the bottom with **Show**, and you can drag one into a row (or drop a card onto them to hide it). A row holds up to four cards, and the last card in a row stretches to fill it. **Row below** adds an empty row to drop cards into; an empty row can be removed. When the rows are taller than the window, the dashboard scrolls. Reset goes back to the standard layout; **Cancel** undoes everything since you opened Edit layout; **Done** keeps it. Narrow panes show one column in the same order. A layout saved with an earlier version becomes rows the first time you open it.
  **Per device:** desktops, tablets and phones each have a layout of their own, synced with the vault, so all your phones share the phone layout; a tablet or phone you haven't set up uses the desktop's until you change it there. *Layout for* in Edit layout's bar can switch this device to **This device only**: a layout kept on the device and not synced, for two phones set up differently. A tablet has the rows in both orientations, with a layout for each: turned to an orientation that has none yet, it starts as a copy of the one you were using (with neither, it starts from the desktop's, cut to rows of two in portrait). On a phone, Edit layout is a list: move cards up or down, hide them, show them again.

  ![Edit layout: each card with − / +, Swap, Move and Hide; under each row, its height and 2, 3 or 4 columns](docs/screenshots/edit-layout.png)

- **Calendar:** every task with a date, in a project or not, whatever the *Tasks in projects* setting, and each open project's own due date. The **Calendar** shows two weeks from this week's Monday (**2w / 4w** switches to four), ‹ › move a page, and the calendar button comes back to this week. Each date is a marker on its day: ● a 🛫 start, ■ a ⏳ scheduled date, ▲ a 📅 due date, ✓ a ✅ done date (with *show done*), ◆ a milestone, ◇ a project's due date. A task with several dates on one day has one marker there: done first, then due, scheduled and start, and its hover text names the others. A marker's colour is the task's state, in Planning's own colours rather than the theme's (ready, waiting, blocked, in progress, paused, done), with a red ring when a task is overdue and an amber one when it should have started and hasn't. Hover a marker for the task, where it is and how it stands; click to open the note at that line (Ctrl or Cmd: a new tab); right-click, or press and hold on a phone or tablet, for the details and *Open in Planning*. A busy day shows its first markers and +N; click the day's number for all of them. Weekends and the days off in your base folder's *Holidays* note are shaded. On a narrow card or a phone the days are a list instead. The filter picks all tasks, project tasks or non-project tasks, and whether to show done and cancelled ones; the range and filter are remembered on each device. Paused tasks (`[~]`) are left out. Only dates written in your notes are shown, never Planning's forecasts. Read only. A layout saved with an earlier version gets the Calendar as a row of its own at the bottom. The Tasks card's *7 days* view shows the same dates as a list.
- **Recently done:** the last 14 days of finished work, read from your notes: tasks ticked with a ✅ date (in the editor, the Tasks plugin or these cards) and projects with a `completed` or `cancelled` date. Works in read-only mode.
- **Help and What's new:** the **?** in the dashboard's header opens this guide inside Obsidian, with a tab per part and a **What's new** tab: what changed in the last five versions, opening at the one you have, with a link to every release on GitHub. After an update, What's new opens by itself the first time the dashboard is in view, and until you've read it the **?** and the version in the dashboard's footer carry a dot and the **?** opens at What's new; clicking the version opens What's new too. Commands: *Open help*, *Show release notes*. Both work offline.
- **Ticker and pin board:** a live line of facts at the top that opens into a pin board. Drop a note, a file or some text on it to pin it; pins live in one note, one line each.
- **Quick capture:** type a thought and send it to an **Inbox note** (a new note in your inbox folder named by the time, `20261119_093015`, holding what you typed, below your inbox template if you have one), the **Todo** note, a new **Project**, a **Time entry** or the pin board. Enter sends; Shift+Enter starts a new line (on the pin board, each line becomes a pin). The **Inbox card**'s Add box works the same way and opens the new note in front, the cursor after what you typed, and the card lists each inbox note by its first line (or its `title`), as much as fits.
- **Card explorer** (sidebar or tab): your folders and notes as cards, coloured by customer, with filter chips per customer.
- **Note graph** (desktop): your notes as clusters of linked topics. Its **Gaps** list shows topics that ought to connect but barely do ("What connects [[A]] with [[B]]?"); **Bridge note** makes a note in the *Bridges* folder with that question and links to both sides, to help you think it through. Its **Structure** scale rates how your notes cluster, from *Biased* (one topic dominates) through *Focused* and *Diversified* to *Dispersed* (many loosely linked islands), from how cleanly they split into topics (modularity) and the share of the largest topic; hover over a level for its meaning.
- **Weave** (in the note graph's panel): notes that name another note, by its name or an alias, in plain text without linking to it, such as a meeting note that mentions *Globex Corporation* when that note exists. Pairs that name each other come first, with the line where the mention is. **Link** turns the first mention into a link (`[[Data Retention Policy]]`, or `[[Data Retention Policy|data retention policy]]` to keep how you wrote it); **Ignore** sets the pair aside; **Skip folder** leaves out the mentioning note's whole folder (logs that name your notes on purpose, for example), which you can also list in *Settings → Dashboard → Graph → Weave: leave out these folders*. It reads the notes in the graph's scope and skips properties, code, comments, existing links and web addresses. It also skips names that would match too much: dates, short or common words, person notes (`@Name`), names more than one note shares, and a one-word name not written with its own capitals (so `CLAUDE.md` isn't named by every "Claude").
- **This week** (in the sidebar list and the dashboard's buttons, or *Open This week*): the week at a glance, without making a note: the week in numbers, what you finished by day (tasks ticked with a ✅ date, projects closed), time by customer, and the notes you created and edited, each one clickable. ‹ › go back up to five weeks; for earlier weeks the edited list shows notes *last* edited that week, since editing a note later moves it on. **Save as note** keeps a copy in the saved weeks folder (*Reviews* in your base folder unless you choose one), with plain names instead of links so it doesn't tangle the graph. It replaces the weekly review note of earlier versions; your old review notes are left as they are.

  ![This week: Done with Time under it, Edited notes and New notes side by side](docs/screenshots/this-week.png)

- **Palettes and patterns:** nine palettes (Harbour, Ember, Moss, Sandstone, Dusk, Terminal, Glacier, Orchard, Neon), each in light and dark and checked for contrast, with a quiet, still pattern behind the dashboard (Hex mesh, Contours, Dot grid, Graph paper, Isometric grid, Pinstripe or Gentle waves; hex cells, squares and triangles have a few shaded in with pencil hatching, and stripes and waves have the odd hand-drawn line); chosen in *Settings → Dashboard*. The companion **[Neon Work theme](https://github.com/27escape/neon-work-theme)** (in *Settings → Appearance → Themes*) uses the same palettes for the whole app and adds alternative checkboxes (`[!]`, `[?]`, `[*]`…), speech bubbles (`[0]`–`[9]`) and Cosy / Compact / Minimal layouts. The palette and pattern can differ by device too (*Settings → Dashboard → Look → Applies to*): all desktops, all tablets, all phones, or this device only. Light or dark is Obsidian's own *Settings → Appearance → Base colour scheme*: with **Adapt to system**, each device follows its own system, so your phone can be dark Terminal while the desktop is light Sandstone.

![Quick capture and the pin board](docs/screenshots/quick-capture.png)

### Tasks

- **Tasks tab and card:** two views, switched by the **7 days / All** button in the card's header (remembered on each device). **7 days** (the first view) lists what is overdue, oldest first, then today and the next six days: every 🛫 start, ⏳ scheduled and 📅 due date on its day, project tasks included. **All** is every open task across the vault (`[ ]` and `[/]`), grouped Overdue · Today · Later by 📅 due or ⏳ scheduled date. In both, each task has the Calendar's marker in Planning's colours (● start, ■ scheduled, ▲ due, ◆ milestone, · no date; a red ring when overdue, amber when it should have started), and the filter picks all tasks, project tasks or non-project tasks (in 7 days, also whether to show done ones). Hover a marker for the details; right-click, or press and hold on a phone or tablet, for *Open in Planning* on a project's task. Paused tasks (`[~]`) are left out. The setting *Tasks in projects* now decides only the Tasks tab's timeline and the open-task counts. Tick, edit or open each one in place; the date and note sit on a small line under the task text. Notes tagged `tasks` and recent daily or weekly notes count every checkbox.
- **Todo card:** the open tasks of your Todo note in file order. New tasks go at the head of that note as `- [ ] #task … ➕ date`; ticking writes `[x] … ✅ date`, as the Tasks plugin does. The Todo note setting names it; empty is `Todo.md` in the base folder.
- **Task tags:** a checkbox line with one of the task tags is a task wherever it is, as in the Tasks plugin; separate several with commas (`#task, #todo`), new tasks get the first. With none set, only notes tagged `tasks`, daily notes and the Todo note count. Tasks in project notes and project folders belong to the project's plan and counts; *Tasks in projects* shows them here as well. *Carry over open tasks* brings open tasks from earlier daily or weekly notes under Today. *Stamp completion date* adds `✅ date` when you tick a task on the dashboard.
- **Timeline:** a card on the Tasks tab draws dated tasks as a Gantt chart, one section per note: a bar from 🛫 start to 📅 due, otherwise a diamond on the due date; in Planning's colours: in progress solid blue, the rest light blue, and overdue ones outlined and hatched in red. A click opens the task. Zoom (3 months, 12 months, all). Can be switched off in settings.
- **New note:** pick a customer and a kind (note, meeting, person, project, research); the note goes in `<customer>/<Meetings | People | Research>/` from that kind's template. People notes are named `@Name` with an `aliases` property. The kinds are a list in settings (*Note kinds*: name, folder, template, tag, person), in the order New note offers them. In a folder, `{group}` stands for `<groups folder>/<group>`; with no group chosen the note goes in *Folder for notes without a group*. Templates fill `{{title}}`, `{{date}}` and `{{time}}`; without one the note gets title, created, modified, the group property and the tag. Projects always go through New project. The optional “No category yet” reminder is a small bar on a note without a category; it appears only for notes created since the plugin was installed, and never for notes in customer folders (the folder is the customer). Tick **Put it in this folder** to keep the note in the folder you opened New note from (the sidebar's folder, or the open note's) instead; the tick is remembered.

![The Tasks tab with its timeline](docs/screenshots/tasks-tab.png)

![New note by customer and kind](docs/screenshots/new-note.png)

### Projects

- **Projects tab and card:** notes with `project` in their tags, grouped by customer (or status, due date and more). The customer is the `customer` property, else the customer folder the note is in.
- **Your status values** in four groups: not started (`init`), active (`inprogress`, `ongoing`), on hold (`paused`, `blocked`) and closed (`completed`, `cancelled`). Changing a status only updates properties: `status`, plus today's date in `completed` (or `cancelled`).
- Each row shows the status, customer, `stage`, start date, `note`, a due-date bar and, for projects with a plan, how its tasks stand and the forecast finish. Postpone, set the due date or a reminder, or edit the note property from the row's menu.
- **Timeline: all projects in one view** above the list on the Projects tab (the *Timeline* button or a setting hides it), one section per customer: a bar from `started` to the plan's forecast finish (else `due`, or `completed` once closed), a diamond on the due date, in Planning's colours: not started, blocked (its status, or blocked tasks), in progress, on hold, completed or cancelled, with a red tick at the end when the forecast finish is after the due date and a red outline once it is past due (on hold: past due only, as nothing is forecast), and a line for today. A click opens the project's Planning view. Zoom (3 months, 12 months, all).
- **New project:** a name and a customer; the note goes in `<customer>/Projects/` from your project template.
- **Reminders** appear inside Obsidian, once a day per project, when a project is overdue, due soon or past its remind date.
- **Settings** (*Settings → Neon Work → Projects*): the *Advanced* group holds the group name (Customer by default, Area for a PARA vault), the group properties (tried in order; a value can be a name, a link such as `[[Photography]]` or a link to a note inside a group folder, and without one the folder the note is in decides), the groups folder (each folder inside it is a group, and a note in one, at any depth, belongs to it), *Not groups*, the project folders (each folder directly inside is a project too, unless it already holds a tagged project note; its status and dates come from a note named like the folder, else one with a status, else its index note), where new projects go (`<groups folder>/<group>/<projects folder name>/`, else *Project folder*), and the project template (`{{title}}`, `{{date}}`, `<% tp.file.title %>` and `<% tp.date.now() %>` are filled in; empty gives title, tags, started, due, completed and status). The status values are comma-separated and in the order offered; their group decides how a project is counted and coloured, unknown values count as not started, and changing a status only updates properties. Planning's *Planning reports folder* is also used when a project has no suitable folder of its own (a note at the vault root, or directly in the project folders); *Copy into reports* never copies tags, aliases, status, started, due, completed and cancelled, so a report never counts as a project; the *Holidays notes* name, the *You* setting, plan problems and field shading are described under Planning below.

![The Projects tab with its timeline](docs/screenshots/projects-tab.png)

### Links to the plugin's tabs

A note can open any of the plugin's tabs with a link: `[Projects](obsidian://neon-work?open=projects)`. `open` can be `dashboard`, `projects`, `tasks`, `research`, `time`, `inbox`, `cards`, `graph`, `week`, or `planning` with `&project=` and the project note's name or path (and `&mode=board`, `graph` or `list`). The command *Copy a link to this tab* copies a ready-made link for the tab in front. Hovering a note's name in the Projects, Research, Tasks and Inbox lists shows Obsidian's page preview (with Ctrl / Cmd, or without: *Settings → Page preview*).

### Planning

A lightweight planner over the tasks already in a project note (or a project folder). Open it with the **Planning** button in the note's header, the project's menu, or *Project: open Planning*.

![Planning: the Gantt chart with phases, milestones and the forecast](docs/screenshots/planning-gantt.png)

- **In the task line**, next to what the Tasks plugin uses: an id `🆔 sdr-4`, what it waits for `⛔ sdr-2,sdr-3`, tasks it runs alongside `[starts-with:: sdr-2]` (starts no earlier than that one starts) and `[ends-with:: sdr-3+2d]` (finishes no earlier than that one finishes, here two working days after), an estimate in working days `[duration:: 3d]` (or `1w`), owners `[owner:: [[@Sam Taylor]]]`, and the tags `#milestone`, `#blocked`, `#risk`, `#issue`, `#decision`. The phase is the heading the task sits under.
- **Gantt, Board, Graph and List** in one tab, in the same colours. Planning has its own fixed colours and doesn't follow your theme or palette, so each colour always means the same thing. The fill is the task's state: ready light blue, waiting (earlier tasks open but on time) yellow, blocked (something upstream is overdue or `#blocked`) orange and hatched, in progress solid blue, paused grey, done green, cancelled an empty grey outline. How late a task is goes on top, so you still see its state: a **late start** (not started and its 🛫 or ⏳ date has passed) has an amber flag at its start, a task that **will be late** (the schedule finishes it after its 📅 date) a red tick at its end, and an **overdue** one (still open after its 📅 date) a red outline and red hatching. Red only ever means late. The critical path is outlined in the text colour; risks, issues and decisions keep their sign (⚠ ‼ ⚖) and a dashed outline in the text colour, with risks and issues in bold. The summary counts tasks that will be late or started late, and the report lists them under *Needs attention*.
- **The project's status counts.** The summary starts with the project's `status`, in the same colours; click it to change it. While a project is on hold (`paused`, `waiting`, `blocked`…), the plan forecasts nothing: no forecast finish, no "will be late" and no late starts, only what is really overdue, and the summary says so. Once it is closed (`completed`, `done`, `cancelled`…) nothing is late any more, and the summary says how many tasks were left open. Before it starts (`init`, `draft`, no status…) there are no late starts yet. A project whose status is `blocked` is drawn blocked rather than on hold, and a cancelled one as an outline.
- **Editing on the Gantt** (desktop and tablet): arrows show what waits for what (faint, strong on the critical path or when the task waited for is late; hover a task to pick out its own). Drag a bar's right end to change its length, drag the bar to start it later (writes 🛫, "not before": what waits for it moves too; it can't go before what it waits for), and **Alt**-drag from one bar onto another to link them by the ends you use: right end to its left end, it waits; left end to left end, it starts with it; right end to right end, it ends with it (dashed arrows). Click an arrow to remove that link. **Undo** puts the last change back.
- **Priority** (the Tasks plugin's 🔺 ⏫ 🔼 🔽 ⏬) shows on cards, Gantt rows and in the List, highest first on the board; it doesn't change the schedule.
- **Board:** drag a card to change its checkbox; rows by phase or by person. **List:** − / + to change a duration, slip against the baseline (saved automatically when the project starts, provisional — following the plan — until every open task has a duration, then locked; lock it early or re-baseline from the tab's ⋯ menu), a filter for risks, issues and decisions.
![Planning: the board, by phase](docs/screenshots/planning-board.png)

![Planning: the list, with priority and slip](docs/screenshots/planning-list.png)

- **Task editor:** click any task (or right-click in the note: *Planning: edit this task*; also a command, so it can have a hotkey). Description, status, priority, phase, owners, duration or milestone, markers, depends on / blocks (loops can't be made), dates (type them, or pick from the plugin's calendar with the button beside each: weekends, holidays and closures greyed, your own time off striped on your tasks (set **You** in *Settings → Projects*) and anyone else's underlined in orange, named on tap, the plan's own start and finish outlined, the reason shown on hover or tap; any day can still be picked; on phones and tablets the field opens this calendar too; a ✅ Done date marks the task done, so finished work can be filled in afterwards), and an id given automatically; a preview shows exactly what will be written. A **Parent** field moves the task under another one (with its own subtasks and steps, one level in) or back out to a task of its own; **Add subtask** opens a new task under the one you are editing. **New task** follows the selected task. **Cancel task** marks it ❌ (it stays in the note); **Delete task…** removes it and its steps, takes its id out of the tasks that depend on it, and asks first, listing all of that.

  ![The task editor's calendar: holidays greyed, time off underlined, the planned start and finish outlined](docs/screenshots/planning-editor-calendar.png)

- **Report** saves a printable note of the plan (a summary first: forecast, the Gantt chart, phases, people, what needs attention, risks, workload; then the project note itself up to its last task, without the plan's ids and links, so research kept below the plan is left out) in the reports folder, or next to the project if you choose that in *Settings → Projects → Save Planning reports* (a `Reports` folder beside the project note, or inside a project folder, so a customer's reports stay with that customer). A report keeps the project's customer (or Area) as a property, and any properties listed in *Copy into reports* (`cssclasses` by default); never its tags, status or dates, so it never counts as a project. Its menu has **Report: concise** (that) and **Report: full**, which keeps the whole project note and is saved as `… (full)`; print it with *Export to PDF*. **Write dates…** records today's planned dates in the tasks you tick (🛫 start, 📅 due): a snapshot that then holds the plan. To have the current plan show in the Tasks plugin and calendars instead, turn on **Keep ⏳ scheduled dates in step with the plan** in the tab's ⋯ menu (per project, stored as `plan-scheduled: true` in the project note): Planning then updates each open task's ⏳ whenever the plan moves it, and never touches 🛫 or 📅. **Forecast finish** against the project's `due` date, a **baseline** to see slip, a person filter with a warning when someone has more than five days of work in a week, and weekend dates flagged.
![A Planning report, ready to print](docs/screenshots/planning-report.png)

- **Subtasks, as deep as you like:** indent a task under another and it is its subtask; the indent is the whole link, nothing else is written and no ⛔ is needed. A checkbox under a task is a subtask when it carries `#task`, `🆔`, `[duration::]`, `[owner::]` or `⛔`; a plain checkbox stays a step. A task with subtasks is a summary: its bar is a bracket from its first subtask's start to its last one's finish, its state and lateness are theirs rolled up, and it shows "2/7" done. It runs for at least its own duration, so a parent with `[duration:: 5d]` and only a milestone or two under it is still five days; the List shows its own estimate beside what its subtasks add up to ("Σ 7 · est. 5"). A ⛔ on a summary holds back everything under it, and waiting for a summary means waiting for the last task under it. **Levels** (Fit, 1, 2, 3, All) on the Gantt and the List say how deep to show; ▸ / ▾ beside a summary opens or folds just that one. A folded summary is one bar standing for everything under it, and arrows to and from what is hidden are drawn to it. *Fit*, the default, folds what is finished and keeps open what is late or blocked. On the Board, cards are the tasks that do the work, each with its parent's name; on the Graph, a summary is a box round its subtasks. When everything under a summary is done, Planning offers to tick it; ticking it while some are still open is flagged.
- **In sequence:** with the property `plan-order: sequence` on a project note, a task with no ⛔ of its own follows the task above it at its own level (subtasks one after another under their parent), as if it had a ⛔; nothing is written. What follows a milestone starts the next working day, so a plan without dates still shows its flow. Without it, only ⛔ orders tasks, and a task with none starts as soon as it can.
- **Planning fields shaded:** in a project note, a task's `[duration:: ]`, `[owner:: ]`, `[starts-with:: ]`, `[ends-with:: ]`, 🆔 and ⛔ get a light grey background while you edit and where Dataview or the Tasks plugin draw them, so they read as planning information (setting *Shade planning fields in project notes*; only the display changes).
- **Not planned yet:** an open task whose place is only a guess has a faint grey cross-hatch across its row on the Gantt and in the List; Board cards say "no dates" and the summary counts them. A task counts as planned when its place follows from a real date: a 🛫, ⏳ or 📅 of its own, a parent with a 🛫 or ⏳, or waiting (by ⛔, in sequence, or through its parent) for something that has one or is done. So dating one task firms up the chain behind it. An in-progress task with no 🛫 date runs from today, as when it started isn't known.
- **Paused tasks:** `- [~]` marks a task as paused (maybe never). It stays in the plan, shown in grey and counted as paused, but takes no time on the schedule and is never overdue; tasks waiting on it wait. Set it in the task editor's Status, or type `[~]`.
- **Steps:** the checkboxes directly under a task (`- [ ]` / `- [x]`, or `- ( )` / `- (x)`) are its steps, shown as 2/4 on its bar (with a progress line), in the List and on its card; cancelled ones (`[-]`, `(-)`) and notes such as `[?]` don't count. When every step is done but the task isn't, Planning offers to tick it (it never does so by itself). A task tagged `#task` (or with a 🆔) inside another task is flagged: make it a plain checkbox or its own task.
- **Holidays and time off:** Planning reads working days, holidays and time off from a **Holidays** note (the name is a setting in *Settings → Projects*). It looks in the project's folder, then each folder above it, then the project's customer or Area folder (also when a property names it, as in a PARA vault: `area: [[Work]]`), then the base folder, so a customer or Area can have its own (say, another country, or Work but not Home) and the base folder holds the shared one:

  ```
  ## All
  - public holidays: England and Wales
  - working days: Mon-Fri
  - 2026-12-29 to 2026-12-31 Office closed

  ## People
  - [[@Sam Taylor]]
      - 2026-12-24 to 2027-01-02
      - every Tuesday
  ```

  **All** is for everyone: public holidays built in for England and Wales, Scotland or Northern Ireland (worked out each year, substitute days included), the working week, and any dated day off with its name: closures, one-off bank holidays, or another country's public holidays, which you add each year (Planning warns when a plan runs past the last year listed). The calendar comes from the nearest Holidays note with an All section; people's time off is gathered from all of them and from a project note's own `## Holidays` section. Write a person as in `[owner:: …]` (or just their first name). Planning skips days off in every date it works out and shades them on the Gantt; a task takes longer when its owner is off (with several owners, a day counts when all of them work); the workload warning counts each person's own days available that week; the report lists the plan's holidays and each person's time off. Dates are always YYYY-MM-DD. Weeks view has no dates, so it keeps plain Monday to Friday.
- **Plan problems:** a ⛔ id no task has (say, after folding tasks into a holding task), an id used twice or a dependency loop is listed at the top of the Planning view, naming the task (click to open the note at that line), in the report's *Needs attention*, as a pill on the project's card and row, and underlined in the note itself while you edit it (hover for the reason; nothing is written).
- **Plan template:** `project_plan.md` (in the sample vault's templates) gives four phases of example tasks with ids filled in by New project.

Planning writes only when you act (a drag, a save, a menu choice), only the task lines involved, and never with read-only on. The Tasks plugin's `is blocked` means what Planning calls *waiting*.

### Research

- **Research tab:** each section is a folder shown as a topic tree. A pattern such as `1.Customers/*/Research` gathers every customer's research folder into one section, labelled by customer.
- **Sections:** switch between them at the top of the tab; a `*` in a folder path stands for any one folder; removing a section never touches its notes.
- **Status:** the status property is only read, never written (except for new notes made from the tab); *Done statuses* are the values that count as researched, any other value is still to research.
- **New notes:** an optional template note (`{{title}}`, `{{date}}` and `{{time}}` are filled in); with no template, notes get title, created, modified, status and tags properties. *Count research as work time* off adds `untracked: true`, so time tracking skips them.
- **By status:** the section's notes grouped by their `status` property, with "N to research · N researched" in the header.
- **Link suggestions:** the status bar offers to link words that match the titles of other research notes.
- New research notes start from your research template.

![The Research tab](docs/screenshots/research-tab.png)

### People

Keep in touch with the people you work with, from notes as you already write them.

- **Who:** any note with the `person` tag (*Settings → People*; optionally only in some folders), named by its file name (a leading `@` dropped); notes in the folders the dashboard leaves out (templates, archive, excluded) are not people. It works well with the [At People](https://github.com/backmind/obsidian-at-people) plugin's `@Name` notes and `[[@Name]]` links, but doesn't need it.
- **Last contact** is the latest of: a dated heading in the person's own note (`## 2026-11-19 Thu quick call`); a dated note in a **contact folder** that links them (each folder is either *every link counts*, as in a time log, or *attendees only*, as in meeting notes: the `attendees` property or a link in a dated heading itself, so passing mentions don't count). In a recurring meeting note, an `attendees: kevin, [[@Sam Taylor]]` line (or `attendees::`) under a dated heading counts at that date; plain names match a person's name, an alias, or a first name only one person has. A meeting with more than four attendees (*Largest conversation*) shows on each person's page as "in a meeting" but doesn't count as speaking to them; `contact: direct`, `group` or `none` on the note, or as a line in a dated section, overrides that. And the `last_contact` property, which **Spoke today** sets. Dates after today never count.
- **Due:** *Contact every* (`1w`, `2w`, `4w`, `10d`, `3m`) for everyone, or a person's own `contact_every` (`never` to stop). Due soon is within three days; overdue is past due, or never contacted.
- **Dates:** the date properties you choose, written `YYYY-MM-DD`, each yearly (a birthday or a start date, with the years since: "Jordan Lee · 10 years · 3 Mar") or once (a leaving date), two weeks ahead.
- **The People card** on the dashboard: who is overdue, due soon and dates coming up; a name opens the **People tab**: a grid of everyone by customer, each box coloured by status with their last contact; click one for their page (‹ Everyone goes back), with their details, last contact, dates, open tasks that link them, projects they own tasks in (with their late tasks), coming time off from the Holidays notes, and the last dated heading in their note.
- Read only, apart from **Spoke today**, which writes `last_contact` (refused while read-only is on).

### Time

- **Automatic time** per customer while you work in a note, plus manual entries, breaks, a workday timer and overtime.
- **Time tab** and a **Time today** card; *Wrap up the day* at the end.
- An optional **daily time log note** with totals per customer and a table of entries, for you or an AI agent to read. Nothing is sent anywhere.

![The Time tab](docs/screenshots/time-tab.png)

### Write

- **Table picker** (`Insert table…`), merged table cells, styled tables, lime dividers, sub-titles and page breaks for PDF export.
- **Locked callouts and maths blocks:** lock one so it can't be edited by accident.
- **Lifted writing window:** the note sits on a raised card over the dashboard pattern (full width when Obsidian's *Readable line length* is off).

## Other vault layouts

Neon Work started with a vault organised by customer, but the customer is just a group: rename it (Area, Client, Team…), choose the property it's read from and the folder whose subfolders are the groups, in *Settings → Neon Work → Projects*. For a PARA vault, for example: group name `Area`, group properties `area, parent` (names or links such as `[[Photography]]`), groups folder `2.Areas`, project tag `projects`, project folders `1.Projects` (each folder there is a project too), New note types for area notes and resources, and the **Areas card** on the dashboard (projects, tasks and recent notes per area, quietest first). Several task tags (`#task, #todo`) and ignored tags (e.g. `vault_index` folder index notes) help with vaults that have many checklists or generated notes. Folders whose name starts with `_` (such as `_claude`, for tools and scripts) are left out of stats, Recently touched, the Activity calendar, tasks, projects and the graph, like excluded folders (*Settings → Dashboard → Leave out folders starting with _*).

## On phones and tablets

Dashboard, Tasks, Projects and Research also run on mobile: one column on a phone held upright, two on a phone turned sideways or a tablet, and long press for the menus that right-click opens on the desktop. The dashboard's buttons along the top are icons only there (press and hold one for its name), or short labels if you prefer (*New / note*, *This / week*, *Edit*): *Settings → Dashboard → Buttons on phones and tablets*. Time tracking, Write, the card explorer and the note graph are desktop-only. To preview the mobile layouts on the desktop, run `app.emulateMobile(true)` in the developer console.

## Settings

Everything is on one page, *Settings → Neon Work*, on three levels:

- **Basic:** *Do this first* (Detect settings from my vault, the base folder, read-only), the switches for each part, the dashboard's look, and which notes are projects.
- **Customize:** each part's options (inbox, cards, tasks, New note, Planning, reminders, research, time tracking, writing).
- **Advanced:** locations, groups and project folders, status values, daily notes, the graph, start-up and safe mode.

Each part is a folding group with a one-line summary, and the search box at the top finds any setting on any level. **Detect settings from my vault** looks at your folders, properties, tags and task lines and suggests your groups folder, project and task tags, templates, inbox and base folder, showing what is set now; only the rows you tick change, and never your notes. Folder and file fields suggest matching vault paths as you type.

**Synced settings:** the settings live in the plugin's folder and sync with the vault. When another device changes them (a tablet's layout, say), this device takes the change in within half a minute or when you come back to Obsidian, and its own next save merges rather than overwrites: what each device changed is kept.

The **base folder** (asked on first start) is where the plugin keeps what it makes for itself when a location is left empty: Projects without a customer, Reviews, Time Log, `Todo.md`, the pin board and graph bridges.

![Settings: search, the Basic / Customize / Advanced levels, Do this first, and folding groups](docs/screenshots/settings.png)

## Try it first

The repo includes a **sample vault** (`sample vault/`) with made-up customers, projects, meetings, people, research and tasks (open *Service Desk Rollout* and press **Planning** to try the planner), and the plugin already installed and set up (read-only off). In Obsidian choose **Open folder as vault**, pick the `sample vault` folder, and trust its plugins when asked. Your own vaults are not touched. It uses the **Neon Work theme** (Sandstone, Compact layout); *2.Resources/Theme showcase* shows its checkboxes and speech bubbles. The theme's options come from the **Style Settings** plugin by mgmeyers, included unchanged in the sample vault under its own licence (GPL-3.0, `sample vault/.obsidian/plugins/obsidian-style-settings/LICENSE.md`).

## Install

1. Build it (`node tools/build.mjs`) or take the three files from a release: `main.js`, `manifest.json`, `styles.css`.
2. Put them in `<your vault>/.obsidian/plugins/neon-work/` (create the folder if needed).
3. In Obsidian, open **Settings → Community plugins**, turn off Restricted mode if needed, and enable **Neon Work**.
4. On first start it asks for a **base folder** (for example `2.Resources`). Read-only stays on until you switch it off in *Overview*; commit or back up your vault first, so you can see exactly what changes.

**Updating:** copy the three files over the ones in `.obsidian/plugins/neon-work/` and switch the plugin off and on. Keep the folder: it also holds your settings.

**Safe mode:** if the plugin fails while starting, the next start keeps every part off; switch them back on in *Overview*.

**Hotkeys:** none by default (community plugin rule); set them in *Settings → Hotkeys*. *Project: open Planning* is a good one to give a key (for example Ctrl/Cmd+Shift+G), and so are the task editor's *Planning: edit this task*, *Planning: new task here* and *Planning: new task after this* (in a project note, on the line under the cursor). Commands are listed as "Neon Work – Tasks: …", "… – Projects: …" and so on.

## For developers

- **Sources** are in `src/` (one job per file); `MAP.md` lists every file with its functions, `docs/architecture.md` explains the design and `CLAUDE.md` has the working rules.
- **Build:** `node tools/build.mjs` → `dist/neon-work/` (no dependencies).
- **Check:** `node --test test/*.test.mjs` (unit tests) and `node tools/check.mjs dist` (local-only rules, cleanup, timers, writes, CSS…).
- **Saved data** (`data.json`, `modules.json`) is personal and isn't in this repo.

## License

[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), as the original: you may use, share and fork it with credit, but not sell it or use it commercially, and forks keep the same licence. See [LICENSE](LICENSE). The bundled fonts keep their own licence.

## Credits

Original Neon Deck made by [Yobzs](https://github.com/Yobzs) with Claude. Fork changes by Kevin Mulholland with Claude.

Planning takes ideas from the [Project Planner](https://github.com/hmil1151/project-planner) plugin (Harrison Milburn, MIT); no code taken.

Bundled fonts (in `src/deck/fonts/`, embedded in `styles.css`): JetBrains Mono, Space Grotesk and Unbounded, all under the SIL Open Font License 1.1. See [`src/deck/fonts/OFL.txt`](src/deck/fonts/OFL.txt).
