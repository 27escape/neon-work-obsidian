// 1.15.1: Back from a page opened from the dashboard (Projects, Research…) led nowhere: Obsidian records a step in a
// tab's history when a note opens, not when a plugin's view takes the tab's place. activateView now records it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load } from './load.mjs';

const N = load('neon-deck', ['leafStep', 'pushStep']);
const plain = (x) => JSON.parse(JSON.stringify(x));
const dash = { title: 'Dashboard', icon: 'layout-dashboard', state: { type: 'neon-deck-dashboard', state: {} }, eState: {} };

test('the step: what the tab shows, as Obsidian keeps it; nothing for an empty tab', () => {
  const leaf = { view: { getViewType: () => 'neon-deck-dashboard' }, getHistoryState: () => dash };
  assert.deepEqual(plain(N.leafStep(leaf)), dash);
  const old = { view: { getViewType: () => 'neon-deck-dashboard', getDisplayText: () => 'Dashboard', getIcon: () => 'layout-dashboard' }, getViewState: () => dash.state };
  assert.deepEqual(plain(N.leafStep(old)), dash, 'built from the view when the leaf has no getHistoryState');
  assert.equal(N.leafStep({ view: { getViewType: () => 'empty' } }), null);
  assert.equal(N.leafStep(null), null);
});

test('pushed onto Back once, Forward cleared; nothing when the leaf keeps no history', () => {
  const events = [];
  const leaf = { history: { backHistory: [], forwardHistory: [{ title: 'old' }] }, app: { workspace: { trigger: (e) => events.push(e) } } };
  assert.equal(N.pushStep(leaf, dash), true);
  assert.equal(N.pushStep(leaf, dash), false, 'not twice in a row (if Obsidian recorded it itself)');
  assert.equal(leaf.history.backHistory.length, 1);
  assert.equal(leaf.history.forwardHistory.length, 0);
  assert.deepEqual(events, ['history-change']);
  assert.equal(N.pushStep({}, dash), false);
  assert.equal(N.pushStep(leaf, null), false);
});

test('activateView records the step when a view takes a tab’s place', () => {
  const src = fs.readFileSync('src/shared/shared-notes.js', 'utf8');
  assert.match(src, /const before = leafStep\(leaf\);\s*\n\s*await leaf\.setViewState\(\{ type, active: true \}\);\s*\n\s*pushStep\(leaf, before\);/);
});
