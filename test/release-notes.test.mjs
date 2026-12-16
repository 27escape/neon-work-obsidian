// 1.16: the last five release notes are cut from docs/release-notes at build time and shipped inside main.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { releaseNotes, cmpVersion } from '../tools/release-notes.mjs';
import { HELP_REPO } from '../tools/help.mjs';

const note = (v) => `# Neon Work ${v} — release notes\n\n- **Something** changed in ${v}, see [doc](docs/a.md) ![p](docs/s.png) and more words to pad it out.`;

test('release notes: versions compare as numbers, not text', () => {
  assert.ok(cmpVersion('1.10.0', '1.9.0') > 0);
  assert.equal(cmpVersion('1.9.0', '1.9.0'), 0);
  assert.ok(cmpVersion('1.2.0', '1.15.1') < 0);
});

test('release notes: the last five, newest first; other files ignored', () => {
  const files = {};
  for (const v of ['1.9.0', '1.10.0', '1.15.1', '1.2.0', '1.3.0', '1.4.0']) files[`${v}.md`] = note(v);
  files['notes.md'] = 'not a release';
  assert.deepEqual(releaseNotes(files, HELP_REPO).map((n) => n.version), ['1.15.1', '1.10.0', '1.9.0', '1.4.0', '1.3.0']);
});

test('release notes: title dropped, links to GitHub at that version, no pictures loaded', () => {
  const [n] = releaseNotes({ '1.9.0.md': note('1.9.0') }, HELP_REPO);
  assert.doesNotMatch(n.md, /^#/);
  assert.match(n.md, /https:\/\/github\.com\/27escape\/neon-work-obsidian\/blob\/1\.9\.0\/docs\/a\.md/);
  assert.doesNotMatch(n.md, /!\[/);
  assert.equal(n.url, `${HELP_REPO}/blob/1.9.0/docs/release-notes/1.9.0.md`);
});

test('release notes: the real folder gives five with text', () => {
  const dir = new URL('../docs/release-notes/', import.meta.url);
  const files = Object.fromEntries(fs.readdirSync(dir).map((f) => [f, fs.readFileSync(new URL(f, dir), 'utf8')]));
  const out = releaseNotes(files, HELP_REPO);
  assert.equal(out.length, 5);
  for (const n of out) assert.ok(n.md.length > 40, n.version);
});

test('versions: a beta is older than its release, and later betas are newer', async () => {
  assert.ok(cmpVersion('1.16.0-beta.7', '1.16.0') < 0);
  assert.ok(cmpVersion('1.16.0-beta.8', '1.16.0-beta.7') > 0);
  assert.ok(cmpVersion('1.16.0-beta.1', '1.15.1') > 0);
  assert.ok(cmpVersion('1.16.0-beta.10', '1.16.0-beta.9') > 0);
});

test('development builds: the next version, beta N (commits since the last release)', async () => {
  const { betaVersion } = await import('../tools/version.mjs');
  assert.equal(betaVersion({ lastTag: '1.15.0', notes: ['1.14.0', '1.15.0', '1.16.0'], commits: 7 }), '1.16.0-beta.7');
  assert.equal(betaVersion({ lastTag: '1.15.0', notes: ['1.14.0', '1.15.0'], commits: 3 }), '1.15.1-beta.3'); // no draft: the next patch
  assert.equal(betaVersion({ lastTag: '', notes: [], commits: 2, manifest: '1.0.0' }), '1.0.0-beta.2'); // no release yet: the manifest's
  assert.equal(betaVersion({ lastTag: '2.0.0', notes: ['2.0.0', '2.1.0'], commits: 0 }), '2.0.0'); // on the release commit itself: the release, not a beta of the next
});
