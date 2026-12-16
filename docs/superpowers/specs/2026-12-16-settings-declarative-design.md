# Settings on Obsidian's settings API — design

Date: 16 Dec 2026 · Size: a project · Status: draft for Kevin's approval

## Why

The settings page is messy, worst on phones and tablets: a search box, three levels (Basic, Customize, Advanced), a
"Do this first" block, then folding bars titled "Section · Group" with summaries, and descriptions of a paragraph or
more. Obsidian 1.13 (May 2026) brought its own settings window with search and keyboard navigation, and a settings API
(`getSettingDefinitions()`: groups, lists, sub-pages, conditional rows) that community plugins use to appear in that
search and look like Obsidian everywhere. Kevin's devices run 1.15 or later.

## Goals

- Neon Work's settings drawn by Obsidian from definitions: Obsidian's look on desktop, tablet and phone, and every
  setting found by Obsidian's settings search.
- A short main page; one sub-page per section; one short sentence per setting.
- Nothing lost: every setting keeps its key and value (settings keys are kept, per CLAUDE.md).

## Non-goals and anti-goals

- No settings for Obsidian older than 1.13 (`minAppVersion` goes to 1.13.0; no `display()` fallback).
- No new settings and no changed defaults in this work.
- Anti-goal: long explanations in the settings. Detail belongs in the help (each section page links to its topic).

## Constraints

- One plugin, a kernel and child modules: Obsidian sees one settings tab (the kernel's). Each module's settings stay in
  its own `data.json` and keep their side effects (rescans, refreshes, migrations) when changed.
- Read-only, 100% local, no `innerHTML` with data, `appName()` in UI text, one job per file (CLAUDE.md).
- Obsidian's guidance: sentence case, no top-level heading, no "settings" in headings, one control per row, short
  descriptions, sub-pages used sparingly, no textareas on the main page.

## Approaches

1. **Declarative, one tab with a sub-page per section (chosen).** The kernel's tab returns the definitions; each
   module provides its section's items; control keys are routed to the module's settings by a prefix.
2. Keep our own page and only tidy the wording: quick, but stays outside Obsidian's search and look.
3. Sub-pages built by hand: works on old versions, which no longer matters (1.15 everywhere).

## Design

**Main page** (no top-level heading):
- *Read-only* (toggle), *Base folder* (folder), *Detect settings from my vault* (action → the existing Detect modal).
- Group **Sections**: a page per section — Dashboard, Tasks, Projects, People, Research, Time, Write — each showing
  "Off" (`displayValue`) when switched off. Time and Write are hidden on phones and tablets, as the modules are.
- Group **Start-up**: a page *Start-up and safe mode*.

**Section page** (e.g. People):
- First row: *Use People* (the module's switch; moving it here replaces the Modules group). When off, only this row
  and a one-line note show (`visible` predicates).
- The section's groups, from its current headings, everyday ones first; the ones now marked Advanced in
  `settings-groups.js` go last, under a heading **Advanced**.
- Last row: *Help for People* (action → the help window at that topic).
- Lists of rows (contact folders, date properties, research sections, note kinds, status values…) become
  `type: 'list'` groups with add, delete and, where order matters, reorder.

**Routing values:** control keys are `<module id>.<key>` (e.g. `neon-people.every`). The kernel's tab overrides
`getControlValue` / `setControlValue` to read and write that module's settings and save them; a module may provide
`onSettingChanged(key)` for side effects (today's `onChange` bodies). Kernel keys (`readOnly`, `baseFolder`, module
switches) are routed to the kernel state.

**Each module** provides `settingItems()` returning its items (plain objects; no DOM), plus `onSettingChanged`.
Controls that need more than the built-in types (path with patterns such as `1.Customers/*/Research`, colour
pickers already used, buttons that open modals) use `render` or `action` rows. Descriptions: one short sentence
each; anything longer moves to the README section the help shows.

**Removed:** our search box, levels, "Do this first" block, folding groups, `settings-groups.js`, the module tabs'
`display()` code and `SettingsCapture` in the kernel. Settings synced from another device call the tab's `update()`.

## Theme (Kevin, 16 Dec)

- The Write section is renamed **Theme** in the UI (section label, module name in `tools/files.json` with `old` kept,
  README heading and help topic title); its id stays `neon-write`, so saved settings carry on.
- The **Theme** page has two groups: **Palette and pattern** — the Dashboard's *Applies to*, *Theme* (shown as
  *Palette*) and *Pattern*, moved from the Dashboard's Look group, still stored in the Dashboard's settings (keys routed
  to `neon-deck`) — and **In notes** — today's Write settings, with *Use theme in notes* as the module switch.
- The Theme page shows on phones and tablets (palettes are set per device kind); *In notes* is desktop only, as Write is.
- The Dashboard keeps *Your name*, *Buttons on phones and tablets* and *Open dashboard on startup*.
- Kevin's calls: the module switch is the first row inside each section page; *Detect settings* stays on the main page.

## Tests

- Every module's `settingItems()` is pure and loads in the unit tests: each control key exists in that module's
  defaults (no setting lost, none invented); every `name` is sentence case; every `desc` is one sentence under about
  120 characters; no heading contains "settings".
- Routing: `getControlValue('neon-people.every')` reads the People module's value; `setControlValue` writes, saves and
  calls `onSettingChanged('every')`; unknown prefixes are ignored.
- Every key that today's settings tabs can change is reachable from the definitions (a list kept in the test, from the
  current code).

## Left to the builder

- The exact grouping inside each section page, within the rules above.
- Wording of each one-sentence description.
- Which list groups allow reordering (where order is meaningful: research sections, note kinds, status values).
