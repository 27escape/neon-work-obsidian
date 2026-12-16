# Neon Work

**Plugin id:** `neon-work` · **Name:** Neon Work · **Version:** 1.5.0 ([release notes](docs/release-notes/1.5.0.md); its own numbering, starting again from upstream Neon Deck 2.2.0)
**Fork by:** Kevin Mulholland, with Claude
**Repository:** <https://github.com/27escape/neon-work-obsidian>
**Based on:** [Neon Deck](https://github.com/Yobzs/neon-deck-obsidian) by Yobzs, version 2.2.0 (CC BY-NC-SA 4.0). The same licence applies to this fork; the changes are listed below.

The aim is to use Neon Deck with an existing vault without it changing, moving or creating notes, and to fit a vault organised by customer (`1.Customers/<customer>/Meetings|People|Projects|Research`).

Work happens on the `claudeai` branch.

## Renaming

To rename the plugin, change `id` and `name` in `src/kernel/manifest.json`, along with the file paths in `.github/workflows/release.yml`. The build folder and the checks follow the id. The id is also the plugin's folder name in `.obsidian/plugins/`, which holds the settings, so renaming it means moving that folder.

## What is different from upstream

| Change | What it means |
|---|---|
| **Own plugin id and name** | Installs next to, not over, the original. If the original Neon Deck is also on, the fork refuses to start (they share views and commands). |
| **Read-only, on by default** | The plugin only reads the vault: every create, change, move, rename or delete is refused, apart from its own settings files. Background jobs are refused quietly; a notice appears when a write follows your click or key press. Switch it off in *Overview*. |
| **One settings page** | Sections for Overview, Dashboard, Tasks, Projects, Research, Time and Theme. Folder and file fields suggest vault paths as you type. |
| **No `Core` folder, a base folder instead** | Nothing is moved, ever. Asked once on first start: the folder where the plugin keeps what it makes for itself (Projects without a customer, Reviews, Time Log, `Todo.md`, the pin board, Bridges). Every location can also be set on its own. Nothing is created until a feature needs it. |
| **Projects, not tickets** | Notes tagged `project` are the projects. Your own status values in four groups (not started, active, on hold, closed); customer from the `customer` property or the customer folder; `stage`, `note`, `started`, `due` shown. Status changes write properties only (`completed` / `cancelled` dates). New projects go in `<customer>/Projects/` from your template. All upstream ticket features (ticket view, templates, PDF export, screenshots, priority, Jira, filing) are removed. |
| **Tasks as in the Tasks plugin** | Any checkbox line with `#task` is a task; `[/]` counts as open; grouped by 📅 due or ⏳ scheduled. A **Tasks tab** in the sidebar list shows them full size next to the Todo card. The Todo card is your Todo note: new tasks go at its head as `- [ ] #task … ➕ date`. |
| **Planning (1.4.0)** | A Planning view per project (Gantt, board, dependency graph, list) and a task editor, over the project's own task lines: the Tasks plugin's 🆔 ids and ⛔ dependencies plus `[duration:: 3d]`, `[owner:: …]` and the tags `#milestone`, `#blocked`, `#risk`, `#issue`, `#decision`. Tasks in a project note or project folder are left off the Tasks card and tab (setting *Tasks in projects*); each project's row and card shows how its tasks stand and the forecast finish. Writes only task lines you act on. Design: `docs/project-plans.md`; ideas from the Project Planner plugin (Harrison Milburn, MIT), no code taken. |
| **Recently done from your notes** | The dashboard's Recently done card reads ✅ dates on ticked tasks and `completed` / `cancelled` dates on projects, instead of keeping its own log of clicks, so work finished anywhere in Obsidian shows and the card works in read-only mode. The Totals tile and weekly review count tasks the same way. |
| **Timelines** | The Projects tab shows all projects on one timeline by customer (drawn by the plugin: start to forecast finish, due-date diamonds, coloured by how each stands); the Tasks tab has a timeline card of dated tasks (drawn the same way, in Planning's fixed colours, overdue marked in red). Both can be copied as a Mermaid block. Nothing is written to the vault. |
| **Daily and weekly notes** | Folder, format and template come from the core Daily notes plugin while it is on (the plugin's own settings, copied from it, otherwise). Formats with folders (`YYYY/YYYY-ww`) work. |
| **Research, not Study** | Sections are folders you choose (a `*` pattern such as `1.Customers/*/Research` gathers every customer's folder); notes grouped by their `status` property; new notes from a template. Quizzes and flashcards are removed. |
| **Customers are the categories** | Colours, card explorer chips and time tracking use the folders in the customers folder. |
| **New note by customer and kind** | Note, meeting, person (`@Name` with aliases), project or research, filed under `<customer>/<Meetings, People, Research>/` from a template per kind. |
| **Claude card** | Dashboard card listing notes by their `claude` property: waiting for Claude (`process`, `refine`) and to review (`updated`). Read only. |
| **This week, not a weekly note** | Since 1.8 the week is a view, not a note: done, edited and new notes and time, for this week or an earlier one, with *Save as note* for a copy (plain names) in the review folder. The weekly review template of 1.0–1.7 is no longer used. |
| **Inbox capture** | Quick capture and the Inbox card save a thought as a new note in your inbox folder, named `YYYYMMDD_HHmmss`, with the text in the note (below your inbox template, if set); the card shows each note's title or first line. Templater's `tp.file.title` and `tp.date.now()` are filled in. |
| **Trimmed** | Theme (the Write module) keeps the table picker, styled tables, dividers, locked callouts and the note pattern; the slash menu, selection toolbar and image moving are gone. The Revisit feature for "school" notes is gone. Time has no Jira field or column. Templates folders and top-level archive folders are left out of stats, tasks and projects. The lifted writing window is full width when *Readable line length* is off. "Fix properties" and the automatic category rename are removed (they deleted empty template properties). |
| **Dashboard layout** | A card's title opens its tab (Inbox, Tasks, Todo, Projects, Time). The header is one line (greeting, date, clock and buttons, smaller), without the Theme, Pattern and Strength selectors, which are in settings. Task rows put the date and note under the text. The Activity card's week buttons are this week and two either side. |
| **Phones and tablets** | Not desktop-only any more (1.1.0). Dashboard, Tasks, Projects and Research run on mobile with one- or two-column layouts, larger touch targets and long press for menus; Time, the theme in notes, the card explorer and the graph stay desktop-only. Every mobile style is scoped to Obsidian's `is-mobile` class, so desktop is unchanged. |
| **Other vault layouts** | 1.2.0–1.3.0: groups read from links (`area: [[Photography]]`), folders that aren't groups left out, project folders as projects, New note types as a table, an Areas card; the customer is a renameable group (label, property, folder), so a PARA vault can group by area; several task tags (`#task, #todo`); notes with ignored tags (e.g. `vault_index`) are left out everywhere. |
| **Naming** | The UI names the plugin by its manifest name and the parts by their section (Dashboard, Tasks, Projects, Research, Time, Theme); commands read "Neon Work – Tasks: …". Module ids and folders keep upstream's names, so saved data carries on. |

## How the read-only guard works

`src/shared/guard.js`. The kernel gives every module a stand-in for Obsidian's `app` whose `vault`, `fileManager` and `vault.adapter` refuse write calls while read-only is on. `writeNote` (which can edit an open note through the editor) and Write's automatic edits check it too. Obsidian's real `app` is untouched, so other plugins are unaffected. `test/guard.test.mjs` checks every write path.

## Build and install

```bash
node tools/build.mjs              # → dist/neon-work/{main.js,manifest.json,styles.css}
node --test test/*.test.mjs       # unit tests
node tools/check.mjs dist         # project checks
```

Copy the three files from `dist/neon-work/` into `<vault>/.obsidian/plugins/neon-work/`, then enable **Neon Work** in Community plugins (or reload it). Before turning read-only off, commit the vault so `git status` shows exactly what changed.

## Settings for a vault laid out like the sample vault

| Section | Setting | Value |
|---|---|---|
| Overview | Base folder | `2.Resources` |
| Dashboard | Inbox folder / Inbox template | `2.Resources/Inbox` / `2.Resources/templates/inbox_template.md` |
| Tasks | Folder for notes without a customer | `2.Resources` |
| Tasks | Note / Meeting / Person / Research template | `2.Resources/templates/note_template.md` / `meeting_template.md` / `person_template.md` / `research_template.md` |
| Projects | Project template | `2.Resources/templates/project_template.md` |
| Projects | Save Planning reports | Next to the project (reports go in `1.Customers/<customer>/Projects/Reports`) |
| Research | Sections | `2.Resources/Research` and `1.Customers/*/Research` |
| Research | Template note | `2.Resources/templates/research_template.md` |

Working days and holidays: `2.Resources/Holidays.md` (the shared Holidays note), with `- public holidays: England and Wales` in its `## All` section; a customer in another country gets its own `1.Customers/<customer>/Holidays.md`.

With the base folder set to `2.Resources`, the Todo note is `2.Resources/Todo.md` without further settings. The project tag, status values, customers folder, `#task` and the daily-notes settings already match by default.
