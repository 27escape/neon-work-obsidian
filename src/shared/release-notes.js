/* ---- release notes (1.16) ----------------------------------------------------------------------------------
 * The last few releases' notes, built into main.js as NEON_NOTES by tools/build.mjs (tools/release-notes.mjs):
 * [{ version, md, url }], newest first. They are the help window's What's new tab; while the installed version is newer
 * than the last notes read (the Dashboard's notesSeen setting, synced), the Dashboard's ? and the version in its footer
 * carry a dot and the ? opens at What's new. Reading them fires `neon:notes-seen` (src/deck/help-actions.js). */

/** The notes in this build ([] when there are none, e.g. in unit tests). */
const releaseNotesList = () => (typeof NEON_NOTES === 'object' && Array.isArray(NEON_NOTES) ? NEON_NOTES : []);

/** Compare two versions part by part as numbers (1.10.0 is newer than 1.9.0): negative, 0 or positive. */
// the same rule as cmpVersion in tools/release-notes.mjs (the build's copy): change both together
function notesCmp(a, b) {
  // X.Y.Z or X.Y.Z-beta.N (a development build): a beta is older than its release, beta.8 newer than beta.7
  const parse = (v) => {
    const [main, pre] = String(v || '').split('-');
    return { p: main.split('.').map((x) => parseInt(x, 10) || 0), beta: pre === undefined ? null : parseInt(pre.replace(/^\D*/, ''), 10) || 0 };
  };
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < Math.max(x.p.length, y.p.length); i++) if ((x.p[i] || 0) !== (y.p[i] || 0)) return (x.p[i] || 0) - (y.p[i] || 0);
  if (x.beta === null || y.beta === null) return (x.beta === null ? 1 : 0) - (y.beta === null ? 1 : 0);
  return x.beta - y.beta;
}

/** A version without its beta: 1.16.0-beta.7 → 1.16.0. */
const notesBase = (v) => String(v || '').split('-')[0];

/** The label after a release's button when it is the installed one: ' (yours)', or ' (yours, beta 7)' for a beta. */
function notesYours(version, installed) {
  if (notesBase(installed) !== version) return '';
  const beta = String(installed).split('-')[1];
  return beta ? ` (yours, beta ${beta.replace(/^\D*/, '')})` : ' (yours)';
}

/** The dot: the installed version is newer than the last notes opened (or none were ever opened). */
const notesDot = (installed, seen) => !seen || notesCmp(installed, seen) > 0;

/** Where the window opens: the installed version's notes, else the newest it has ('' with none). */
const notesStart = (notes, installed) => (notes.some((n) => n.version === notesBase(installed)) ? notesBase(installed) : (notes[0] && notes[0].version) || '');

/** The last-seen version after opening the notes: the newer of the two, so it never goes backwards. */
const notesSeenAfter = (installed, seen) => (!seen || notesCmp(installed, seen) > 0 ? installed : seen);


/** The help window's key for What's new. */
const HELP_NOTES_KEY = 'whats-new';

/** The help window's tabs: the README's topics, then What's new when this build has notes. */
const helpNavKeys = (topics, notes) => [...Object.keys(topics), ...(notes.length ? [HELP_NOTES_KEY] : [])];

/** Where the Dashboard's ? opens: What's new while there is something new, else the Dashboard's help. */
const dashHelpKey = (dot) => (dot ? HELP_NOTES_KEY : 'dashboard');

/**
 * Open What's new by itself (1.16): there is something new, it hasn't been opened by itself since Obsidian started,
 * and a dashboard is in view (a dashboard in a hidden tab waits until it is shown).
 */
const notesAutoOpen = (dot, shown, visible) => !!(dot && !shown && visible);

Object.assign(HelpModal.prototype, {
  /** What's new: a button per release, the notes of one (the installed version's, else the newest), a link to all. */
  async showNotes(version) {
    const notes = releaseNotesList();
    const v = version || notesStart(notes, ND_VERSION);
    const n = notes.find((x) => x.version === v);
    if (!n) return;
    this.key = HELP_NOTES_KEY;
    this.navEl.querySelectorAll('button').forEach((b) => b.toggleClass('is-on', b.getAttribute('data-key') === HELP_NOTES_KEY));
    this.bodyEl.empty();
    this.bodyEl.createEl('h2', { text: 'What’s new' });
    const vers = this.bodyEl.createDiv('nd-help-nav nd-notes-nav');
    for (const x of notes) {
      const b = vers.createEl('button', { cls: 'nd-pill-btn', text: `v${x.version}${notesYours(x.version, ND_VERSION)}` });
      b.toggleClass('is-on', x.version === v);
      b.addEventListener('click', () => this.showNotes(x.version));
    }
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
    this.footEl.empty();
    this.footEl.createEl('a', { cls: 'external-link', text: 'All the releases on GitHub', attr: { href: 'https://github.com/27escape/neon-work-obsidian/releases', target: '_blank', rel: 'noopener' } });
    this.app.workspace.trigger('neon:notes-seen');
  },
});
