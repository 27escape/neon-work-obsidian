// The release notes in the plugin (1.16): the last few docs/release-notes/X.Y.Z.md, cut at build time and shipped
// inside main.js as NEON_NOTES, so the Dashboard's Release notes window works offline and matches the installed
// version. Pictures and relative links become links to GitHub at that release's tag, as the help does.
// Used by tools/build.mjs; tested in test/release-notes.test.mjs.
import { helpLinks } from './help.mjs';

/** How many releases the plugin carries. */
export const NOTES_COUNT = 5;

/** Compare two versions part by part as numbers: 1.10.0 is newer than 1.9.0. Negative, 0 or positive. The plugin's
 * copy is notesCmp in src/shared/release-notes.js: change both together. */
export function cmpVersion(a, b) {
  const pa = String(a).split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b).split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

/**
 * files: { 'X.Y.Z.md': text }; repo: the GitHub repository's address. Returns [{ version, md, url }], newest first,
 * at most `count`; files not named X.Y.Z.md are left out; each note loses its "# …" title line.
 */
export function releaseNotes(files, repo, count = NOTES_COUNT) {
  return Object.keys(files)
    .filter((f) => /^\d+\.\d+\.\d+\.md$/.test(f))
    .map((f) => f.slice(0, -3))
    .sort((a, b) => cmpVersion(b, a))
    .slice(0, count)
    .map((version) => {
      const md = String(files[`${version}.md`]).replace(/\r/g, '').replace(/^\s*# [^\n]*\n/, '').trim();
      const base = `${repo}/blob/${version}`;
      return { version, md: helpLinks(md, base), url: `${base}/docs/release-notes/${version}.md` };
    });
}
