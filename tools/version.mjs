// Development builds (1.16): between releases the plugin is built as <next>-beta.<N>, so each new build shows the
// dot and What's new. <next> is the newest drafted release note newer than the last release tag (else that tag's next
// patch); N is the number of commits since that tag. Built on the release commit itself (N = 0), it is the release's
// own X.Y.Z, since nothing has changed. tools/release.sh and the release workflow build with --release,
// which keeps the manifest's X.Y.Z. Only the built files carry a beta; the repository's manifest never does.
// Used by tools/build.mjs; tested in test/release-notes.test.mjs.
import { execFileSync } from 'node:child_process'; // build tool only, never in the plugin
import { cmpVersion } from './release-notes.mjs';

/** { lastTag, notes: ['X.Y.Z', …], commits, manifest } → 'X.Y.Z-beta.N' (the tag itself when commits is 0). */
export function betaVersion({ lastTag, notes, commits, manifest }) {
  if (lastTag && !commits) return lastTag; // built on the release commit itself: the same code as the release, so its number
  let next = '';
  if (lastTag) {
    const drafts = notes.filter((v) => cmpVersion(v, lastTag) > 0).sort((a, b) => cmpVersion(b, a));
    if (drafts.length) next = drafts[0];
    else {
      const p = lastTag.split('.').map((x) => parseInt(x, 10) || 0);
      next = `${p[0]}.${p[1]}.${(p[2] || 0) + 1}`;
    }
  } else next = manifest;
  return `${next}-beta.${commits}`;
}

/** The last release tag (X.Y.Z, highest) and the commits since it, from git; nothing when git can't tell. */
export function gitInfo() {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    const lastTag = git('tag', '--list').split('\n').filter((t) => /^\d+\.\d+\.\d+$/.test(t)).sort((a, b) => cmpVersion(b, a))[0] || '';
    const commits = parseInt(lastTag ? git('rev-list', '--count', `${lastTag}..HEAD`) : git('rev-list', '--count', 'HEAD'), 10) || 0;
    return { lastTag, commits };
  } catch {
    return { lastTag: '', commits: 0 };
  }
}
