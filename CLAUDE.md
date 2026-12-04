# Neon Work — notes for Claude

Obsidian plugin: a kernel and six modules (Dashboard, Tasks, Projects, Research, Time, Write), forked from Neon Deck 2.2.0 by Yobzs. Plain JavaScript, no runtime dependencies, no bundler: `tools/build.mjs` joins `src/` files in the order listed in `tools/files.json`. Work on the `claudeai` branch.

## Read first
- `docs/architecture.md`: the design (kernel, modules, shared configuration, what notes the plugin reads, how it writes, rules).
- `FORK.md`: what differs from upstream, and the settings for a vault laid out like the sample vault.
- `MAP.md`: every source file with its functions, classes and methods (regenerate: `node tools/map.mjs`). Find code there first, then open only that file.
- If a Graphify graph exists for this repo, query it before reading code.

## Where things are
- `src/kernel/`: `mother.js` (runs the modules as child plugins; switches, safe mode, read-only, base folder, data adoption) and `settings-page.js` (the one settings page with a section per module; the base folder prompt).
- `src/shared/`: helpers for every module: `shared.js` (format, DOM, categories / customers, mobile), `shared-notes.js` (files, daily notes, `writeNote`, templates, base folder paths, ignored tags), `shared-ui.js` (modals, path suggestions, long press), `plan*.js` (planning), `help.js` (the ? help, cut from README.md by `tools/help.mjs` at build time: keep the README's section headings), `note-index.js`, and `guard.js` (the read-only guard).
- `src/<module>/`: `deck` (Dashboard), `tasks`, `tickets` (Projects — the folder and module id keep upstream's names), `research`, `time`, `write`. `plugin.js` is the module's Plugin class; other files add methods with `Object.assign(Class.prototype, { ... })`, one job per file.
- Styles: `src/<module>/styles*.css` (listed per module in `tools/files.json`); the build concatenates them and embeds the fonts from `src/deck/fonts/`.

## Build and test
- `node tools/build.mjs` → `dist/neon-work/{main.js,styles.css,manifest.json}` (and copies the manifest to the repo root).
- `node --test test/*.test.mjs` runs the unit tests (real source files, a small Obsidian stand-in in `test/load.mjs`).
- Coverage per source file: `node --test --experimental-test-coverage --test-coverage-include='src/**' test/*.test.mjs` (`load.mjs` runs each file under its own name).
- `node tools/check.mjs dist`: local-only rules, cleanup, timers, writes, CSS, file sizes.
- A release adds a line to the README's `[!NOTE]` block ("**X.Y.Z:** what's new. See [the release notes](docs/release-notes/X.Y.Z.md)."): newest first, so the new line goes at the top. The block holds only the current and the previous release (drop the oldest when adding one), then "Earlier releases: see [all the releases on GitHub](https://github.com/27escape/neon-work-obsidian/releases)."
- Examples, test data and sample notes use the sample vault's fictional names (Contoso, Globex, Acme Widgets, Northwind Traders; Sam Taylor, Priya Shah, Alex Morgan, Jordan Lee), never names or content from a real vault. Git history is left as it is.
- Kevin tests in the sample vault, which changes its `.obsidian` settings: reset them (`git restore -- "sample vault/.obsidian"`) before every release; `tools/release.sh` does it as its first step.
- `tools/release.sh patch | minor | major | X.Y.Z [--dry-run]` releases a version (`current` shows where releases stand; `retry` restarts GitHub's side): checks, version bump, build, sample vault, main fast-forwarded, tag, push; GitHub Actions (`.github/workflows/release.yml`) then drafts the release, which the script publishes (needs `docs/release-notes/X.Y.Z.md`; `--help` for the steps).
- To try a build, copy the three files into `<vault>/.obsidian/plugins/neon-work/` and switch the plugin off and on. Keep read-only on in a real vault, and commit the vault before switching it off, so `git status` shows every change.

## Rules
- **Don't change the user's notes unasked.** Read-only is on by default; every module gets the guarded `app`. Write only for an action the user takes, never move or rename notes on your own, and never write a `Core` or `Neon/` folder.
- **Read the user's conventions** rather than imposing the plugin's: settings for tags, properties, status values, folders and templates; empty location settings fall back to the base folder (`locPath`).
- 100% local: no network, no system notifications (`new Notification` froze Obsidian on Linux), no `child_process`, no `eval`, no `innerHTML` with data.
- Never rewrite the note the user is typing in: text changes through `writeNote`, properties through `processFrontMatter`.
- Keep file formats, settings keys, command ids and view types; migrate saved settings on load when a default changes.
- UI text: name the plugin with `appName()` and the parts by their section names; no "Neon Tasks", "tickets" or "Jira".
- Files: one job each, target under 400 lines (soft cap 500). New feature = new file + entry in `tools/files.json` + `node tools/map.mjs`.
- Every bug fixed gets a unit test or a check. Commits have no Claude attribution lines (no "Co-Authored-By: Claude", no "Claude-Session"); the author is Kevin Mulholland <kevin@27escape.com>.
