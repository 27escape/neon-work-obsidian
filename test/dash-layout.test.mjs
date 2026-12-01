// fork 1.6: Edit layout: the grid of card areas stays rectangles whatever you swap or hide.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const G = load('neon-deck', ['DASH_LAYOUT', 'DASH_CARDS', 'dashAreas', 'dashSwap', 'dashMerge', 'dashLayoutValid', 'dashUpgrade', 'dashAddCard']);
const plain = (x) => JSON.parse(JSON.stringify(x));
const all = () => new Set(Object.keys(G.DASH_CARDS));
const rows = (areas) => areas.match(/"([^"]+)"/g).map((r) => r.slice(1, -1).split(' '));
function rectangles(areas) {
  const g = rows(areas);
  for (const name of new Set(g.flat().filter((n) => n !== '.'))) {
    const cells = [];
    g.forEach((r, y) => r.forEach((n, x) => n === name && cells.push([x, y])));
    const w = Math.max(...cells.map((c) => c[0])) - Math.min(...cells.map((c) => c[0])) + 1;
    const h = Math.max(...cells.map((c) => c[1])) - Math.min(...cells.map((c) => c[1])) + 1;
    assert.equal(cells.length, w * h, `${name} is not a rectangle in ${areas}`);
  }
}

test('the standard layout, and swapping two cards swaps their rectangles', () => {
  assert.equal(G.dashAreas(all()).areas, '"inbox tasks global tickets" "inbox tasks global tickets" "recent activity activity time" "claude pulse research time"');
  const s = G.dashSwap(plain(G.DASH_LAYOUT), 'inbox', 'activity');
  assert.equal(G.dashLayoutValid(s), true);
  assert.equal(G.dashAreas(all(), s).areas, '"activity tasks global tickets" "activity tasks global tickets" "recent inbox inbox time" "claude pulse research time"');
});

test('hiding any one or two cards leaves rectangles; the reading order lists the cards shown', () => {
  const names = Object.keys(G.DASH_CARDS);
  for (const a of names)
    for (const b of names) {
      const r = G.dashAreas(all(), G.DASH_LAYOUT, [a, b]);
      rectangles(r.areas);
      assert.ok(!r.order.includes(a) && !r.order.includes(b));
    }
  const r = G.dashAreas(all(), G.DASH_LAYOUT, ['claude']);
  assert.equal(r.areas, '"inbox tasks global tickets" "inbox tasks global tickets" "recent activity activity time" "pulse pulse research time"');
  assert.deepEqual(plain(r.order), ['inbox', 'tasks', 'global', 'tickets', 'recent', 'activity', 'time', 'pulse', 'research']);
});

test('a broken saved layout falls back to the standard one', () => {
  assert.equal(G.dashLayoutValid([['inbox']]), false);
  assert.equal(G.dashLayoutValid(G.dashSwap(plain(G.DASH_LAYOUT), 'inbox', 'nothing')), false);
  assert.equal(G.dashAreas(all(), [['x']]).areas, G.dashAreas(all()).areas);
});

test('a layout saved before Research (1.8) keeps its shape; Research takes half of the largest card', () => {
  const old = [
    ['inbox', 'tasks', 'global', 'tickets'],
    ['inbox', 'tasks', 'global', 'tickets'],
    ['recent', 'activity', 'activity', 'time'],
    ['claude', 'pulse', 'pulse', 'time'],
  ];
  assert.deepEqual(plain(G.dashUpgrade(old)), plain(G.DASH_LAYOUT), 'the old standard becomes the new standard');
  const big = [
    ['tickets', 'tickets', 'tickets', 'inbox'],
    ['tickets', 'tickets', 'tickets', 'tasks'],
    ['recent', 'activity', 'global', 'time'],
    ['claude', 'pulse', 'global', 'time'],
  ];
  const up = plain(G.dashUpgrade(big));
  assert.deepEqual(up[0], ['tickets', 'tickets', 'research', 'inbox']);
  assert.deepEqual(up[1], ['tickets', 'tickets', 'research', 'tasks']);
  assert.equal(G.dashLayoutValid(up), true);
  assert.equal(G.dashUpgrade([['x']]), null);
  assert.equal(G.dashUpgrade(old.map((r) => r.map((n) => (n === 'claude' ? 'nonsense' : n)))), null);
});
