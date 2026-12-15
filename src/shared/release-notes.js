/* ---- release notes (1.16) ----------------------------------------------------------------------------------
 * The last few releases' notes, built into main.js as NEON_NOTES by tools/build.mjs (tools/release-notes.mjs):
 * [{ version, md, url }], newest first. The Dashboard's Release notes button opens them, and carries a dot while the
 * installed version is newer than the last notes opened (the Dashboard's notesSeen setting, synced). */

/** The notes in this build ([] when there are none, e.g. in unit tests). */
const releaseNotesList = () => (typeof NEON_NOTES === 'object' && Array.isArray(NEON_NOTES) ? NEON_NOTES : []);

/** Compare two versions part by part as numbers (1.10.0 is newer than 1.9.0): negative, 0 or positive. */
// the same rule as cmpVersion in tools/release-notes.mjs (the build's copy): change both together
function notesCmp(a, b) {
  const pa = String(a || '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

/** The dot: the installed version is newer than the last notes opened (or none were ever opened). */
const notesDot = (installed, seen) => !seen || notesCmp(installed, seen) > 0;

/** Where the window opens: the installed version's notes, else the newest it has ('' with none). */
const notesStart = (notes, installed) => (notes.some((n) => n.version === installed) ? installed : (notes[0] && notes[0].version) || '');

/** The last-seen version after opening the notes: the newer of the two, so it never goes backwards. */
const notesSeenAfter = (installed, seen) => (!seen || notesCmp(installed, seen) > 0 ? installed : seen);

class ReleaseNotesModal extends Modal {
  /** onSeen: called once the window opens (the Dashboard records the version and clears the dot). */
  constructor(app, onSeen) {
    super(app);
    this.onSeen = onSeen;
  }
  onOpen() {
    this.modalEl.addClass('nd-help-modal', 'nd-notes-modal');
    this.titleEl.setText(`${appName()} release notes`);
    this.comp = new obsidian.Component();
    this.comp.load();
    const notes = releaseNotesList();
    if (!notes.length) this.contentEl.createDiv({ cls: 'nd-empty', text: 'There are no release notes in this build.' });
    else {
      this.navEl = this.contentEl.createDiv('nd-help-nav');
      for (const n of notes) this.navEl.createEl('button', { cls: 'nd-pill-btn', text: `v${n.version}`, attr: { 'data-key': n.version } }).addEventListener('click', () => this.show(n.version));
      this.bodyEl = this.contentEl.createDiv('nd-help-body markdown-rendered');
    }
    const foot = this.contentEl.createDiv('nd-help-foot');
    foot.createEl('a', { cls: 'external-link', text: 'All the releases on GitHub', attr: { href: 'https://github.com/27escape/neon-work-obsidian/releases', target: '_blank', rel: 'noopener' } });
    if (notes.length) this.show(notesStart(notes, ND_VERSION));
    if (this.onSeen) this.onSeen();
  }
  async show(version) {
    const n = releaseNotesList().find((x) => x.version === version);
    if (!n) return;
    this.navEl.querySelectorAll('button').forEach((b) => b.toggleClass('is-on', b.getAttribute('data-key') === version));
    this.bodyEl.empty();
    this.bodyEl.createEl('h2', { text: `${appName()} ${n.version}${n.version === ND_VERSION ? ' (installed)' : ''}` });
    const md = this.bodyEl.createDiv();
    const R = obsidian.MarkdownRenderer;
    try {
      if (R && R.render) await R.render(this.app, n.md, md, '', this.comp);
      else if (R && R.renderMarkdown) await R.renderMarkdown(n.md, md, '', this.comp);
    } catch (e) {
      console.error(`${appName()}: release notes`, e);
      md.setText(n.md);
    }
    this.bodyEl.scrollTop = 0;
  }
  onClose() {
    if (this.comp) this.comp.unload();
    this.contentEl.empty();
  }
}
