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
