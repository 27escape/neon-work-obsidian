# Help and Release notes on the Dashboard — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Help and Release notes buttons (and commands) on the Dashboard; the last five releases' notes built into the plugin; a dot on Release notes after an update.

**Architecture:** The build cuts `docs/release-notes/*.md` into a `NEON_NOTES` constant beside `NEON_HELP` (new `tools/release-notes.mjs`). A new shared file `src/shared/release-notes.js` holds the pure version helpers and the `ReleaseNotesModal` (same look as `HelpModal`). The Dashboard's hero gets two buttons; the Dashboard module gets two commands and a `notesSeen` setting.

**Tech Stack:** plain JavaScript, Obsidian API, `node --test`, `tools/build.mjs` (no bundler).

**Spec:** `docs/superpowers/specs/2026-12-15-help-release-notes-design.md`

## Global Constraints

- 100% local: nothing loaded from the network; pictures/relative links become GitHub links at the version's tag (reuse `helpLinks`).
- No pop-ups, no system notifications.
- Last **five** releases, newest first **by version number**.
- Fresh install: no dot (`notesSeen` set silently to the installed version).
- UI text names the plugin with `appName()`; no "Neon Deck".
- Files: one job each, under 400 lines; new file = entry in `tools/files.json` + `node tools/map.mjs`.
- Commits: author Kevin Mulholland <kevin@27escape.com>, no Claude attribution lines; work on `claudeai`.

## Review Focus

1. **Version sort:** `1.10.0` is newer than `1.9.0` (string sort gets this wrong). Test in Task 1 and Task 2.
2. **Installed version has no notes file** (a dev build, or the manifest behind the newest note): the window opens at the newest note it has; no error. Test in Task 2 (`notesStart`).
3. **Synced `notesSeen` newer than this device's build** (phone on an older build): no dot, and opening the notes doesn't move `notesSeen` backwards. Test in Task 2.
4. **Non-release files in the folder** (anything not named `X.Y.Z.md`): ignored. Test in Task 1.
5. **Phones and tablets, icons-only buttons:** the Release notes button keeps its dot and its name on a long press; the short label is "Notes". Checked by hand in Task 3 (sample vault, phone width).

---

### Task 1: Cut the release notes at build time

**Files:**
- Create: `tools/release-notes.mjs`
- Modify: `tools/build.mjs` (emit `NEON_NOTES` after `NEON_HELP`)
- Test: `test/release-notes.test.mjs`

**Interfaces:**
- Consumes: `helpLinks(text, base)` from `tools/help.mjs`.
- Produces: `releaseNotes(files, repo, count = 5)` where `files` is `{ 'X.Y.Z.md': text }`; returns `[{ version, md, url }]` newest first, `url = ${repo}/blob/${version}/docs/release-notes/${version}.md`, `md` = text without its first `# ` line, links rewritten with `helpLinks(md, `${repo}/blob/${version}`)`. Also `cmpVersion(a, b)` (negative/0/positive, numeric by part). Build line: `const NEON_NOTES = ${JSON.stringify(releaseNotes(...))};`

- [ ] **Step 1: Write the failing tests** in `test/release-notes.test.mjs`:
  - `cmpVersion('1.10.0','1.9.0') > 0`, `cmpVersion('1.9.0','1.9.0') === 0`.
  - With files `1.9.0.md`, `1.10.0.md`, `1.15.1.md`, `1.2.0.md`, `1.3.0.md`, `1.4.0.md`, `notes.md`: result versions are `['1.15.1','1.10.0','1.9.0','1.4.0','1.3.0']`.
  - A note `# Neon Work 1.9.0 — release notes\n\n- **X** see [doc](docs/a.md) ![p](docs/s.png)`: `md` doesn't start with `#`, contains `https://github.com/27escape/neon-work-obsidian/blob/1.9.0/docs/a.md` and no `![`.
  - The real folder: `releaseNotes(<docs/release-notes read>, HELP_REPO)` has length 5 and every `md.length > 40`.
- [ ] **Step 2: Run** `node --test test/release-notes.test.mjs` — expected FAIL (module not found).
- [ ] **Step 3: Implement** `tools/release-notes.mjs` (filter `/^\d+\.\d+\.\d+\.md$/`) and add to `tools/build.mjs` reading the folder with `fs.readdirSync`.
- [ ] **Step 4: Run** `node --test test/release-notes.test.mjs test/help.test.mjs` — PASS; `node tools/build.mjs` succeeds and `grep -c "const NEON_NOTES" dist/neon-work/main.js` prints 1.
- [ ] **Step 5: Commit** `git add -- tools/release-notes.mjs tools/build.mjs test/release-notes.test.mjs && git commit -m "Build: the last five release notes inside main.js"`

### Task 2: Version helpers, the dot rule and the setting

**Files:**
- Create: `src/shared/release-notes.js` (pure helpers now; the modal joins it in Task 3)
- Modify: `tools/files.json` (add after `src/shared/help.js`), `src/deck/constants.js` (`notesSeen: ''` in `DEFAULT_SETTINGS`, comment "1.16: last version whose release notes were opened"), `src/deck/plugin.js` (`loadSettings`: when the saved data is empty — a fresh install — set `notesSeen = ND_VERSION`)
- Test: `test/release-notes-dot.test.mjs` (via `load('neon-deck', [...])`)

**Interfaces:**
- Produces (shared, top level): `notesCmp(a, b)` (same rule as `cmpVersion`), `notesDot(installed, seen) -> boolean` (true only when `seen` is set and `installed` is newer, or `seen` is empty), `notesStart(notes, installed) -> version` (installed if present, else `notes[0].version`, else `''`), `notesSeenAfter(installed, seen) -> string` (the newer of the two), `releaseNotesList() -> NEON_NOTES or []`.

- [ ] **Step 1: Write the failing tests:**
  - `notesDot('1.16.0','1.15.1') === true`; `notesDot('1.15.1','1.15.1') === false`; `notesDot('1.15.0','1.16.0') === false`; `notesDot('1.16.0','') === true`.
  - `notesCmp('1.10.0','1.9.0') > 0`.
  - `notesStart([{version:'1.15.1'},{version:'1.15.0'}],'1.15.0') === '1.15.0'`; `notesStart([{version:'1.15.1'}],'1.16.0-dev') === '1.15.1'`; `notesStart([], '1.0.0') === ''`.
  - `notesSeenAfter('1.15.0','1.16.0') === '1.16.0'`.
- [ ] **Step 2: Run** `node --test test/release-notes-dot.test.mjs` — FAIL.
- [ ] **Step 3: Implement** the helpers, the default and the fresh-install line.
- [ ] **Step 4: Run** `node --test test/*.test.mjs` — all PASS.
- [ ] **Step 5: Commit** "Release notes: version helpers, the new-version dot rule and the notesSeen setting".

### Task 3: The window, the buttons and the commands

**Files:**
- Modify: `src/shared/release-notes.js` (add `ReleaseNotesModal`), `src/shared/help.css` (dot: `.nd-action.has-dot` with a small accent dot at the top right; reuse `.nd-help-*` classes for the window), `src/deck/dashboard.js` (hero actions + `DASH_MOBILE_LABELS['Release notes'] = 'Notes'`), `src/deck/plugin.js` (commands, `openHelp()`, `openReleaseNotes()`), `README.md` (one line under Dashboard on the two buttons), `NEXT-STEPS.md`, `MAP.md` (`node tools/map.mjs`)
- Test: extend `test/release-notes-dot.test.mjs` only if a pure piece appears; the window is checked by hand.

**Interfaces:**
- Consumes: Task 2 helpers; `HelpModal(app, key)` from `src/shared/help.js`.
- Produces: `ReleaseNotesModal(app, onSeen)`: title `${appName()} release notes`; a pill per release (`v1.15.1`…), the body rendered with `MarkdownRenderer`, footer link "All the releases on GitHub" → `https://github.com/27escape/neon-work-obsidian/releases`; opens at `notesStart(list, ND_VERSION)`; calls `onSeen()` on open. Plugin methods `openHelp()` → `new HelpModal(this.app, 'overview').open()`; `openReleaseNotes()` → opens the modal, then `settings.notesSeen = notesSeenAfter(ND_VERSION, settings.notesSeen)`, save, re-render hero actions. Commands: `['open-help', 'Open help', …]`, `['show-release-notes', 'Show release notes', …]` (both on mobile).
- Hero actions (before Edit layout): `{ icon: 'help-circle', label: 'Help', run: () => p.openHelp() }`, `{ icon: 'scroll-text', label: 'Release notes', dot: notesDot(ND_VERSION, p.settings.notesSeen), run: () => p.openReleaseNotes() }`; `renderHeroActions` adds class `has-dot` when `a.dot`.

- [ ] **Step 1: Implement** the modal, buttons, commands, CSS, labels.
- [ ] **Step 2: Run** `node tools/build.mjs && node --test test/*.test.mjs && node tools/check.mjs dist` — all pass, no new WARN.
- [ ] **Step 3: Check by hand** in the sample vault (copy `dist/neon-work/*` into `sample vault/.obsidian/plugins/neon-work/`, switch off and on): both buttons show; Help opens at Overview; Release notes opens at the installed version (or newest) with five pills; the dot shows with `notesSeen` set to an older version and clears on opening; at phone width (icons only) the dot shows and a long press names the button. Reset afterwards: `git restore -- "sample vault/.obsidian"`.
- [ ] **Step 4: Docs** — README line, `node tools/map.mjs`, NEXT-STEPS entry (newest first).
- [ ] **Step 5: Commit** "Dashboard: Help and Release notes buttons and commands, with a dot after an update"; then copy the build into the E2I vault's `.obsidian/plugins/neon-work/` for Kevin to try.
