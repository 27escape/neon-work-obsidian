/* ---- Help and What's new (1.16) --------------------------------------------------------------------------------
 * Commands for the in-app help (src/shared/help.js) and its What's new tab (src/shared/release-notes.js). Reading
 * What's new fires `neon:notes-seen`; the installed version goes into notesSeen (synced), which takes the dot off the
 * Dashboard's ? and the version in its footer. */

Object.assign(NeonDeck.prototype, {
  /** The in-app help, at its overview. */
  openHelp() {
    new HelpModal(this.app, 'overview').open();
  },
  /** The help window at What's new. */
  openReleaseNotes() {
    new HelpModal(this.app, HELP_NOTES_KEY).open();
  },
  /** What's new was read: record the version (never backwards) and redraw the dots. Called from onload's event. */
  async markNotesSeen() {
    const next = notesSeenAfter(ND_VERSION, this.settings.notesSeen);
    if (next === this.settings.notesSeen) return;
    this.settings.notesSeen = next;
    await this.saveSettings();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_DASH)) if (leaf.view && leaf.view.renderNotesDot) leaf.view.renderNotesDot();
  },
});

Object.assign(DashboardView.prototype, {
  /** After an update, open What's new once, the first time a dashboard is in view (notesShownRun: this run only). */
  maybeShowNotes() {
    const p = this.plugin;
    if (!notesAutoOpen(notesDot(ND_VERSION, p.settings.notesSeen), p.notesShownRun, !!this.contentEl.offsetParent)) return;
    p.notesShownRun = true;
    p.openReleaseNotes();
  },
  /** The dot on the ? in the header and on the version in the footer, while there is something new. */
  renderNotesDot() {
    const dot = notesDot(ND_VERSION, this.plugin.settings.notesSeen);
    for (const el of [this.neonHelpEl, this.footVerEl]) if (el) el.toggleClass('has-dot', dot);
    if (this.neonHelpEl) this.neonHelpEl.setAttribute('aria-label', dot ? `${appName()} help (what’s new)` : `${appName()} help`);
  },
});
