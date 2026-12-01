// 1.8: the dashboard's Research card, and every dashboard card having its place in the grid.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load } from './load.mjs';

const R = load('neon-research', ['researchRecent', 'statusGroups', 'statusLine']);
const D = load('neon-deck', ['DASH_CARDS']);

test('Research card: newest first, with each status kind', () => {
  const f = (name, mtime) => ({ basename: name, path: `${name}.md`, stat: { mtime } });
  const entries = [
    { file: f('old', 1), status: 'init' },
    { file: f('new', 3), status: 'done' },
    { file: f('mid', 2), status: '' },
  ];
  const out = R.researchRecent(entries, ['done'], 2);
  assert.deepEqual(out.map((x) => [x.file.basename, x.kind]), [['new', 'done'], ['mid', 'none']]);
  assert.equal(R.statusLine(R.statusGroups(entries, ['done'])), '1 to research · 1 researched · 1 without status');
});

test('every dashboard card has a grid-area rule (Claude only fell into the free cell before 1.8)', () => {
  const css = fs.readFileSync(new URL('../src/deck/styles-dashboard.css', import.meta.url), 'utf8');
  for (const n of Object.keys(D.DASH_CARDS)) assert.match(css, new RegExp(`\\.nd-area-${n}\\s*\\{\\s*grid-area:\\s*${n};`), n);
});
