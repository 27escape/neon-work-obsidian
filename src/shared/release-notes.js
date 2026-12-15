/* ---- release notes (1.16) ----------------------------------------------------------------------------------
 * The last few releases' notes, built into main.js as NEON_NOTES by tools/build.mjs (tools/release-notes.mjs):
 * [{ version, md, url }], newest first. The Dashboard's Release notes button opens them, and carries a dot while the
 * installed version is newer than the last notes opened (the Dashboard's notesSeen setting, synced). */

/** The notes in this build ([] when there are none, e.g. in unit tests). */
const releaseNotesList = () => (typeof NEON_NOTES === 'object' && Array.isArray(NEON_NOTES) ? NEON_NOTES : []);

/** Compare two versions part by part as numbers (1.10.0 is newer than 1.9.0): negative, 0 or positive. */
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
