# Help and Release notes on the Dashboard — design

Date: 15 Dec 2026 · Size: small change · Status: approved by Kevin

## Why

Neon Work changes often and has grown complex. People need an obvious way into the manual and a way to see what
changed in the version they have, without leaving Obsidian and without pop-ups.

## Goals

- A **Help** and a **Release notes** button on the Dashboard, easy to see.
- Release notes readable inside Obsidian, offline, for the installed version and a few before it.
- A quiet sign that there is something new after an update.

## Non-goals and anti-goals

- No pop-ups or system notifications on update (Neon Work's rules).
- Nothing loaded from the network; the plugin stays 100% local.
- Not every release ever shipped inside the plugin (keeps `main.js` lean).

## Approaches

1. **Reuse the help window (chosen).** The ? button's `HelpModal` already shows README topics with a topic list;
   release notes use the same kind of window. Little new code, consistent look, works offline.
2. Open the README in a tab of its own: duplicates the help window for no gain.
3. Link to GitHub: breaks the 100% local rule and doesn't work offline.

## Design

- **Buttons:** **Help** and **Release notes** in the Dashboard's top bar (hero). Commands: *Open help* and
  *Show release notes*. Same on phones and tablets.
- **Help** opens the existing help window at Overview, with the same topics (For developers, Licence, Credits and
  Try it first stay out, as today).
- **Release notes** opens a window of the same kind:
  - one button per release for the **last five** releases, newest first (by version number, not file name);
  - it opens at the installed version (else the newest it has);
  - footer link: all the releases on GitHub.
- **Build:** `tools/build.mjs` embeds the notes from `docs/release-notes/X.Y.Z.md` as a constant beside `NEON_HELP`.
  Each note's "# Neon Work X.Y.Z — release notes" title is dropped; pictures and relative links become GitHub links
  at the version's tag, as help already does (`helpLinks`).
- **"New" dot:** a small dot on the Release notes button when the installed version is newer than the last version
  whose notes were opened. Opening the notes clears it. The last version opened is a Dashboard setting (synced, so
  the phone agrees). On a fresh install it is set to the installed version silently, so no dot.
- **Tests:** choosing and cutting the notes (last five, newest first by version, title dropped, links rewritten);
  when the dot shows (newer, same, older, fresh install).
- **Docs:** a README line on the two buttons; release notes when it ships.

## Left to the builder

- Where in the hero the buttons sit and their icons, within the Dashboard's look.
- Whether the release notes window is a second class or a mode of `HelpModal`, keeping one job per file.

## Changed after Kevin tried the plan (15 Dec)

- No Help or Release notes buttons in the Dashboard's button bar: that bar is for doing work, and the ? already opens
  all the help.
- The release notes are the help window's **What's new** tab (after the README's topics). After an update the dot is
  on the Dashboard's **?** (which then opens at What's new) and on the version in the Dashboard's footer, which opens
  What's new when clicked. The commands stay.
- After an update, What's new **opens by itself once**, the first time a dashboard is in view (Kevin: with many cards
  the footer is easy to miss). Not again once read, nor more than once per Obsidian start; a dashboard in a hidden tab
  waits until it is shown. This is Obsidian's own window inside the app, not a system notification.
- The help leaves out **Install**: whoever reads it has installed the plugin.
