# Next steps (working notes for Claude and Kevin)

Kept in the repository so a session on any computer can pick up. Newest first. Examples use the sample vault's
fictional names only.

## Now

- **For 2.0.2** (20 Dec, not released): paused (hold), done and cancelled projects' open tasks off the Tasks card (both
  views) and the Calendar (a paused project's ◇ due date stays); blocked stays; a quiet line on the Tasks card counts
  them and opens Projects (calQuiet, cal.quiet, tasksQuiet; 'openProjects' service).
- **Theme named colours** (18 Dec): `tools/palettes.mjs` makes Obsidian's eight named colours for the theme (NAMED,
  `--nwt-c-*`): own hues, red = danger, contrast ≥ 2.6 on each background. Theme 1.1.3 (notes written) uses them for
  `--color-*`; the plugin's own palette CSS is unchanged.
- **2.0.0 ready to release** (16 Dec): everything below marked "in 2.0.0" plus settings on Obsidian's declarative
  pages (a page per section, Write renamed Theme with the palette and pattern; needs Obsidian 1.13.1), links to People,
  a person and a week (`open=people&person=`, `open=week&week=`), This week's time ring and day bars, every open task
  status on the Tasks and Todo cards (drawn by the theme), Planning's tinted board cards, list chips and graph boxes,
  People's Properties to show list (five at most), new screenshots. Release with `tools/release.sh major`.
  Deferred minors from the settings review are in the 2.0.0 work's ledger notes: FORK.md still mentions Overview,
  two dead local keys in mother.js (setLevel, setOpen), number fields handled slightly differently per section.
- **People section** (15 Dec, not released, in 2.0.0): `src/people/` (model, contact, collect, read, card, view, detail,
  settings); services from Tasks and Projects (`people-service.js`); People card beside Research in the standard layout.
  Design and plan in `docs/superpowers/`. Sample vault: Sam (dated heading, start date), Priya (birthday, 4w, Time Log),
  Jordan (never: "you"); People settings in the sample vault's `people/data.json`. Kevin to try on desktop and phone;
  set his E2I contact folders (Time Log: every link; Meetings: attendees only).
  Sample vault for README screenshots (15 Dec): every status shows on 14–17 Dec (Alex, Marcus overdue; Tom never,
  his only meeting is the ERP Kick-off, marked contact: group; Lena due soon; Sam, Sofia, Priya in touch; Jordan not
  followed); Sam's page has the fullest history (Contoso Delivery Review, the All Hands as in a meeting, his 121s),
  his 10 years on 22 Dec and his time off; Priya's birthday 28 Dec. After 17 Dec Lena turns overdue and Sam due soon.
- **Help and What's new** (15 Dec, not released): the last five release notes built into main.js (`tools/release-notes.mjs`,
  `NEON_NOTES`) as the help window's What's new tab; a dot on the Dashboard's ? and footer version until read
  (`notesSeen`, synced; fresh installs get no dot); commands *Open help* / *Show release notes*; no Install topic;
  no buttons in the button bar (Kevin: that bar is for doing work); What's new opens by itself once after an update,
  when a dashboard is first in view. Builds between releases are `<next>-beta.<commits since the last tag>`
  (`tools/version.mjs`); `release.sh` and the workflow build with `--release`. Design and plan: `docs/superpowers/`. Kevin to try it in the
  sample vault and on his phone. Next: the People card (design discussion started 15 Dec: last contact from dated
  headings, chosen folders and a `last_contact` property; yearly dates with years since; person tag setting).
- **1.15.0 released** (11 Dec, minor): Calendar and Next 7 days cards.
- **For 2.0.0** (not released; was 1.15.1, then 1.16.0; 2.0.0 from 16 Dec for the new settings and Obsidian 1.13.1): the Tasks card took in Next 7 days (7 days / All button, 7 days first; markers and
  Planning colours in both views; filter all / projects / other; Next 7 days card removed, the Calendar row stays).
  Also: the plugin's pages open in a tab of their own and take the focus (activateView; Kevin's choice after Back couldn't be made to work without Obsidian internals); Edit layout's
  icon is a pencil, Planning's the four-panel one. Closing a tab still closes it (not a step back). Also: on phones and tablets the dashboard's buttons are icons only (long press: the name), or
  short labels (New / note, This / week, Edit) by a Dashboard setting. Kevin to compare them on his phone.
- **Calendar and Next 7 days cards** (11 Dec, released in 1.15.0): Projects module (`src/tickets/calendar-*.js`,
  `styles-calendar.css`), registered as dashboard cards `calendar` and `next7`; a saved layout gets them as a new row.
  Kevin chose: Planning's colours (not the theme's, not urgency), 2 weeks by default with a 2w / 4w button, both
  cards, no forecast dates. Still to try in Obsidian: how the grid looks on a real dashboard, phones (the list).
  Later, if wanted: a customer filter; forecast dates as hollow markers; tasks in daily notes without the task tag.
- **1.14.0 released** (10 Dec, minor): planning fields shaded, `plan-order: sequence`, parents keep their duration,
  the day after a milestone, Parent field and Add subtask, anchored hatching, arrows fixed over milestones and phase bands.
- Critical path: a milestone a summary waits for (its ⛔ on the summary) isn't marked critical, as the ⛔ applies to
  the summary's tasks and they have slack while the summary's own duration sets the end.
- Sequence: no arrows drawn for the implied order (by design, as for the indent); maybe a faint arrow later.

## Decided (10 Dec)

- Anchored: a task counts as planned when its place follows from a real date (own 🛫 / ⏳ / 📅, a parent's 🛫 / ⏳, done,
  or waiting through ⛔ / sequence / its parent for one of those). A missing duration is a separate signal (the List's
  grey italic), not the hatching.
- A 📅 alone doesn't make a checkbox a subtask: a dated checklist item stays a step (add #task to promote it).
- Summaries aren't Board cards; each card shows its parent's name.
- The default level stays Fit as built (folds finished groups, three levels, late or blocked kept open); the "deepest
  level that fits the tab" refinement only if real plans feel cluttered.
- A summary runs at least its own duration (not extra on top of its subtasks).

## Subtasks: still to do

- Fit: "deepest level that fits the tab" isn't done; it is "open unless finished, at most three levels, late or
  blocked always open".
- A summary's own 🛫 after its subtasks started: warn ("starts after its subtasks have").
- A ⛔ from a subtask to its own parent is ignored; maybe a quiet tidy-up hint.
- Report: a tree for summaries (progress by group); now it counts the tasks that do the work.
- Gantt drag on a folded summary is off (its dates come from what is under it); dragging an open summary's bracket
  to move the whole group could come later.
- Graph: summaries are Mermaid subgraphs with arrows to them; check that Obsidian's engine (Pele) draws nested
  subgraphs and edges to them.
- `src/shared/plan.js` is 410 lines (target 400): move the schedule out to its own file.
- Fold arrows (16:45): bigger, with their own click area on the Gantt (22 px wide, the row's height) and in the List; Kevin: much better (9 Dec).
