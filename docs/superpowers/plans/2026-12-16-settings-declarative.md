# Settings on Obsidian's settings API — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Neon Work's settings drawn by Obsidian from definitions (`getSettingDefinitions()`), a short main page with a sub-page per section, found by Obsidian's settings search.

**Architecture:** The kernel's one `PluginSettingTab` returns the definitions. Each module provides `settingItems()` (plain objects) and optional `onSettingChanged(key, value)`; the kernel prefixes control keys with the module id and routes `getControlValue` / `setControlValue` to that module's settings. Modules not yet converted are shown through a `SettingPage` that runs their old tab (temporary, removed in Task 8), so every task leaves a working plugin.

**Tech Stack:** plain JavaScript, Obsidian 1.13+ settings API (`SettingDefinitionItem`, `SettingPage`), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-16-settings-declarative-design.md`

## Global Constraints

- `minAppVersion` 1.13.0; no `display()` fallback once Task 8 is done.
- Every existing settings key keeps its name and value; no new settings, no changed defaults.
- Sentence case; no top-level heading; no "settings" in a heading; one short sentence per `desc` (≤ 120 characters); no textarea on the main page.
- Section page: first row *Use <Section>* (the module switch), the section's groups, an **Advanced** group last (the groups marked `adv` in today's `settings-groups.js`), last row *Help for <Section>* (opens the help at that topic).
- Time and Write pages hidden on phones and tablets (`DESKTOP_ONLY_MODULES`).
- One job per file; new files in `tools/files.json`; `node tools/map.mjs`; commits by Kevin, no Claude lines.

## Review Focus

1. **A setting whose change has side effects** (rescans, palettes, project config, Planning folders): changed through the new page, the module behaves as before (each module's `onSettingChanged` carries today's `onChange` bodies; tests call it).
2. **A module switched off and on** while Settings is open: its page shows only *Use …* when off and all its settings when on (`update()` after the switch).
3. **Settings synced from another device** while Settings is open: the page shows the new values (`update()` from `onExternalSettingsChange`).
4. **List rows** (contact folders, date properties, research sections, note kinds, status values): add, delete and reorder save and redraw (`update()`).
5. **A value that today's code repairs on load** (e.g. palettes, status order): still repaired; validation lives in load code, not in the page.

---

### Task 1: The kernel's declarative tab, routing and the fallback for unconverted modules

**Files:** Create `src/kernel/settings-defs.js` (pure: `settingsPrefix(items, id)`, `settingsRoute(key)`, `settingsLint(items)`, `settingsKeys(items)`); rewrite `src/kernel/settings-page.js` (`NeonModulesTab.getSettingDefinitions()`, `getControlValue`, `setControlValue`, main page, Sections group, Start-up page, `LegacySettingsPage extends SettingPage`); `src/kernel/manifest.json` and `manifest.json` (`minAppVersion` 1.13.0); `tools/files.json`; Test `test/settings-defs.test.mjs`.

**Interfaces — Produces:**
- `settingsPrefix(items, id) -> items` (deep copy; every `control.key` becomes `${id}.${key}`; groups, lists, pages walked).
- `settingsRoute(key) -> { owner, key }` (`'neon-people.every'` → `{ owner: 'neon-people', key: 'every' }`; `'kernel.readOnly'` → `{ owner: 'kernel', key: 'readOnly' }`; no dot → `null`).
- `settingsKeys(items) -> string[]` (every control key, deep).
- `settingsLint(items) -> string[]` (problems: a name or heading not in sentence case — first letter capital, no other word capitalised except a list of proper words: Obsidian, Neon Work, Templater, Dataview, At People, Planning, Todo, Inbox, Claude, PARA, UK, Mon–Sun, ISO; "settings" in a heading; a `desc` string over 120 characters or with more than one sentence; a `textarea` control at the top level).
- Module contract: `child.settingItems() -> SettingDefinitionItem[]` (keys local), optional `child.onSettingChanged(key, value)`; `child.helpTopic` (string, the help topic key).
- Kernel keys: `kernel.readOnly`, `kernel.baseFolder`, `kernel.on.<module id>`, `kernel.safeMode`.

- [ ] **Step 1: Write the failing tests** (`test/settings-defs.test.mjs`, loading `src/kernel/settings-defs.js` like `test/settings-page.test.mjs` does): `settingsPrefix` on `[{ name: 'A', control: { type: 'toggle', key: 'x' } }, { type: 'group', heading: 'G', items: [{ name: 'B', control: { type: 'text', key: 'y' } }] }, { type: 'page', name: 'P', items: [{ type: 'list', heading: 'L', items: [{ name: 'C', control: { type: 'text', key: 'z' } }] }] }]` with `'neon-tasks'` gives keys `neon-tasks.x`, `neon-tasks.y`, `neon-tasks.z` and leaves the input unchanged; `settingsRoute` cases above; `settingsLint` flags `'Task Tag'`, heading `'Tasks settings'`, a 130-character desc and `'One. Two.'`, and passes `'Task tag'`, `'Use People'`, `'Help for Planning'`.
- [ ] **Step 2: Run** `node --test test/settings-defs.test.mjs` — FAIL (no file).
- [ ] **Step 3: Implement** `settings-defs.js`, then the tab: main page items (*Read-only* toggle, *Base folder* folder control, *Detect settings from my vault* action → `DetectModal`), group **Sections** with a page per module (`displayValue: () => isOn ? '' : 'Off'`, `visible` false for desktop-only modules on mobile; items: *Use <Section>* toggle `kernel.on.<id>` (after change: `setOn`, then `this.update()`), then the module's prefixed `settingItems()` when it is running and has them, else `{ type: 'page', name: '<Section>', page: () => new LegacySettingsPage(tab) }` when it has an old tab, then *Help for <Section>* action), group **Start-up** with a page *Start-up and safe mode* (safe mode toggle `kernel.safeMode`; the stopped / timing / error rows as `render` rows with their Clear buttons). `setControlValue` for a module key: set `child.settings[key]`, `await child.saveSettings()`, `child.onSettingChanged?.(key, value)`. Keep `BaseFolderModal`. Remove levels, search, folding groups from the tab (the CSS goes in Task 8).
- [ ] **Step 4: Run** all tests, build, check — pass; in the sample vault (Obsidian 1.15), Settings → Neon Work shows the main page and each section through the fallback page.
- [ ] **Step 5: Commit** "Settings: the kernel's tab on Obsidian's settings API, routing to the modules' settings".

### Task 2: People
**Files:** Rewrite `src/people/settings.js` as `NeonPeople.prototype.settingItems()` / `onSettingChanged` (no `PluginSettingTab`); `src/people/plugin.js` (drop `addSettingTab`); Test `test/people-settings.test.mjs`.
- Groups: **Who is a person** (person tag, folders), **Keeping in touch** (contact every, dated headings, largest conversation, list **Contact folders** — each item a `render` row with a folder path and the rule dropdown; `addItem`, `onDelete`), **What to show** (properties as `text`, list **Date properties** — render rows with name + yearly/once; `addItem`, `onDelete`), notice for dates), **Advanced** (interval, last contact and attendees property names).
- `onSettingChanged`: `emitSoon()`.
- [ ] **Step 1: Failing test:** `settingsKeys(P.settingItems())` ⊇ `personTag, folders, every, ownHeadings, groupSize, showProps, notice, everyProp, lastProp, attendeesProp` and each is in `NP_DEFAULTS`; `settingsLint` returns `[]`.
- [ ] **Step 2–4:** fail, implement, pass (all tests, build, check).
- [ ] **Step 5: Commit** "Settings: People on the new page".

### Task 3: Tasks · Task 4: Projects (incl. Planning) · Task 5: Research · Task 6: Dashboard · Task 7: Time and Theme
Task 6 (Dashboard) leaves *Applies to*, *Theme* and *Pattern* out of its own page and offers them as `themeItems()` (keys
local to `neon-deck`). Task 7 renames Write to **Theme** (SECTION_LABEL, `tools/files.json` module name with `old: 'Write'`
kept, README heading `### Theme`, help topic title) and builds the Theme page: group **Palette and pattern** = the
Dashboard's `themeItems()` prefixed `neon-deck`, shown whenever the Dashboard runs; group **In notes** = *Use theme in
notes* (the `neon-write` switch, hidden on phones and tablets) and Write's own items. The Theme page is visible on every
device; the kernel's page builder allows a page to take items from more than one module (each prefixed by its own id).
Each as Task 2: rewrite the module's `settings.js` into `settingItems()` + `onSettingChanged` (today's `onChange` side effects), drop its `addSettingTab`, keep every key the old tab set (the test lists them, taken from the old file's `s.<key> =` assignments before it is rewritten), `settingsLint` clean, descriptions cut to one sentence (anything longer moves into the README section the help shows), groups marked `adv` today go under **Advanced**, lists use `type: 'list'`. Test files `test/<module>-settings.test.mjs`. Commit per module.

### Task 8: Remove the old page; docs
**Files:** Delete `src/kernel/settings-groups.js` and its test parts; remove `LegacySettingsPage` and `moduleTabs` capture from `mother.js` / `settings-page.js`; remove the old page's CSS (`src/shared/settings.css` rules for `nd-set-*`, `nd-sg*`); `settings-sync.js` calls the tab's `update()`; README *Settings* section rewritten (main page, a page per section, Obsidian's search); `docs/architecture.md`; release notes 1.16.0; MAP.
- [ ] **Step 1:** Test: every module in `NEON_MODULES` has `settingItems`; no `PluginSettingTab` subclass left in `src/` except the kernel's (a check in `test/settings-defs.test.mjs`).
- [ ] **Steps 2–4:** fail, remove, pass; build into the sample vault and E2I vault; check by hand on desktop and phone.
- [ ] **Step 5: Commit** "Settings: the old page removed; README and release notes".
