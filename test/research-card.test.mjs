// 1.8: the dashboard's Research card, and every dashboard card having its place in the rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load } from './load.mjs';

const R = load('neon-research', ['researchRecent', 'statusGroups', 'statusLine']);
const D = load('neon-deck', ['DASH_CARDS', 'DASH_ROWS']);

test('Research card: newest first, researched notes left out (1.15.1)', () => {
  const f = (name, mtime) => ({ basename: name, path: `${name}.md`, stat: { mtime } });
  const entries = [
    { file: f('old', 1), status: 'init' },
    { file: f('new', 3), status: 'done' },
    { file: f('mid', 2), status: '' },
  ];
  const out = R.researchRecent(entries, ['done'], 2);
  assert.deepEqual(out.map((x) => [x.file.basename, x.kind]), [['mid', 'none'], ['old', 'open']], '1.15.1: researched notes stay off the card');
  assert.deepEqual(R.researchRecent([{ file: f('x', 1), status: 'Completed' }], ['completed'], 5).length, 0, 'any case');
  assert.equal(R.statusLine(R.statusGroups(entries, ['done'])), '1 to research · 1 researched · 1 without status');
});

test('the dashboard grid places cards from the rows (1.8), not from named areas', () => {
  const css = fs.readFileSync(new URL('../src/deck/styles-dashboard.css', import.meta.url), 'utf8');
  assert.match(css, /grid-column: var\(--nd-cs, auto\) \/ span var\(--nd-span, 12\)/);
  assert.ok(!/\.nd-area-\w+ \{ grid-area:/.test(css), 'old grid-area rules would fight the rows');
  for (const n of Object.keys(D.DASH_CARDS)) assert.ok(D.DASH_ROWS.some((r) => r.cards.some((c) => c.id === n)), n);
});
