// 1.15.1: Back from a page opened from the dashboard (Projects, Research…) led nowhere: Obsidian records a step in a
// tab's history when a note opens, not when a plugin's page takes the tab's place. Kevin's choice: the plugin's pages
// open in a tab of their own and take the focus (or go to the tab they are already in), so the dashboard stays put.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { activateView } = load('neon-deck', ['activateView']);

/** A small workspace: tabs in the main area (rootSplit) with their view types. */
function workspace(types, { recent = 0 } = {}) {
  const root = { id: 'root' };
  const made = [];
  const leaf = (type) => {
    const l = { root, view: { getViewType: () => type }, getRoot: () => root, async setViewState(v) { l.view = { getViewType: () => v.type }; l.set = v; } };
    return l;
  };
  const leaves = types.map(leaf);
  const ws = {
    rootSplit: root,
    active: null,
    getLeavesOfType: (t) => leaves.filter((l) => l.view.getViewType() === t),
    getMostRecentLeaf: () => leaves[recent] || null,
    getLeaf: (how) => {
      assert.equal(how, 'tab');
      const l = leaf('empty');
      leaves.push(l);
      made.push(l);
      return l;
    },
    setActiveLeaf(l, o) {
      ws.active = l;
      ws.focus = o && o.focus;
    },
    async revealLeaf() {},
  };
  return { app: { workspace: ws }, ws, leaves, made };
}

test('a page opens in a new tab of its own, and takes the focus; the dashboard stays in its tab', async () => {
  const w = workspace(['neon-deck-dashboard']);
  const l = await activateView(w.app, 'neon-tickets-view', 'tab');
  assert.equal(w.made.length, 1, 'a new tab');
  assert.equal(l, w.made[0]);
  assert.equal(l.view.getViewType(), 'neon-tickets-view');
  assert.equal(w.leaves[0].view.getViewType(), 'neon-deck-dashboard', 'the dashboard is left where it was');
  assert.equal(w.ws.active, l);
  assert.equal(w.ws.focus, true);
});

test('a page already open: its tab is shown, no second copy', async () => {
  const w = workspace(['neon-deck-dashboard', 'neon-tickets-view']);
  const l = await activateView(w.app, 'neon-tickets-view', 'tab');
  assert.equal(w.made.length, 0);
  assert.equal(l, w.leaves[1]);
  assert.equal(w.ws.active, l);
});

test('a blank new tab is used rather than left behind', async () => {
  const w = workspace(['neon-deck-dashboard', 'empty'], { recent: 1 });
  const l = await activateView(w.app, 'neon-research-view', 'tab');
  assert.equal(w.made.length, 0);
  assert.equal(l, w.leaves[1]);
  assert.equal(l.view.getViewType(), 'neon-research-view');
});
