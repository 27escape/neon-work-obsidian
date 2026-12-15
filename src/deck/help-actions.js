/* ---- Help and Release notes (1.16) ----------------------------------------------------------------------------
 * The Dashboard's Help and Release notes buttons and commands. Help opens the in-app help (src/shared/help.js) at
 * the overview; Release notes opens the notes built into main.js (src/shared/release-notes.js) and records the
 * installed version in notesSeen (synced), which clears the button's dot. */

Object.assign(NeonDeck.prototype, {
  /** The in-app help, at its overview, with every topic. */
  openHelp() {
    new HelpModal(this.app, 'overview').open();
  },
  /** The release notes; opening them clears the dot on every open dashboard. */
  openReleaseNotes() {
    new ReleaseNotesModal(this.app, () => {
      const next = notesSeenAfter(ND_VERSION, this.settings.notesSeen);
      if (next === this.settings.notesSeen) return;
      this.settings.notesSeen = next;
      this.saveSettings();
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_DASH)) if (leaf.view && leaf.view.renderHeroActions) leaf.view.renderHeroActions();
    }).open();
  },
});
