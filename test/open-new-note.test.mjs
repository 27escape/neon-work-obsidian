import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { openNewNote, openInTab, reusableLeaf, keepTab } = load('neon-tasks', ['openNewNote', 'openInTab', 'reusableLeaf', 'keepTab']);

/** A workspace with one current tab; records what happens. */
function workspace(cur) {
  const log = [];
  const fresh = { pinned: false, view: { getViewType: () => 'markdown', editor: { focus: () => log.push('focus') } }, openFile: async (f, o) => log.push(`new tab: ${f} (${o.state.mode})`) };
  cur.openFile = async (f) => log.push(`current tab: ${f}`);
  const ws = {
    activeLeaf: null,
    getMostRecentLeaf: () => ws.activeLeaf || cur, // as Obsidian: the tab made active is the most recent
    getLeaf: (how) => (log.push(`getLeaf ${how}`), fresh),
    setActiveLeaf: (leaf, o) => ((ws.activeLeaf = leaf), log.push(`active${o && o.focus ? ' + focus' : ''}`)),
  };
  return { app: { workspace: ws }, log, fresh };
}

// bug: New note from the (pinned) dashboard opened elsewhere and focus went to the next tab
test('a new note gets its own tab next to a pinned dashboard, and the focus', async () => {
  const w = workspace({ pinned: true, view: { getViewType: () => 'neon-deck-dashboard' } });
  const leaf = await openNewNote(w.app, 'A.md');
  assert.equal(leaf, w.fresh);
  await new Promise((r) => setTimeout(r, 80));
  assert.deepEqual(w.log, ['getLeaf tab', 'new tab: A.md (source)', 'active + focus', 'focus']);
});

test('a new note doesn’t replace the note being read', async () => {
  const w = workspace({ pinned: false, view: { getViewType: () => 'markdown' } });
  assert.equal(await openNewNote(w.app, 'B.md'), w.fresh);
  assert.equal(w.log[0], 'getLeaf tab');
});

test('an empty tab is used for the new note', async () => {
  const cur = { pinned: false, view: { getViewType: () => 'empty' } };
  const w = workspace(cur);
  assert.equal(await openNewNote(w.app, 'C.md'), cur);
  assert.equal(w.log[0], 'current tab: C.md');
});

/** A workspace for openInTab: the root tabs, and what happens. */
function tabs(open) {
  const log = [];
  const fresh = { view: {}, openFile: async (f, o) => log.push(`new tab: ${f}${o && o.active ? ' (active)' : ''}`) };
  const ws = {
    iterateRootLeaves: (cb) => open.forEach(cb),
    getLeaf: (how) => (log.push(`getLeaf ${how}`), fresh),
    setActiveLeaf: (leaf, o) => log.push(`active${o && o.focus ? ' + focus' : ''}`),
    revealLeaf: async () => log.push('reveal'),
  };
  return { app: { workspace: ws }, log, fresh };
}

// bug: the Planning report opened in a tab behind the Planning view
test('a report opens in a new tab, in front', async () => {
  const w = tabs([{ view: { file: 'Other.md' } }]);
  assert.equal(await openInTab(w.app, 'Report.md'), w.fresh);
  assert.deepEqual(w.log, ['getLeaf tab', 'new tab: Report.md (active)', 'active + focus', 'reveal']); // no Open Tab Settings: nothing else
});

test('a report already open in a tab is brought to the front, not opened twice', async () => {
  const mine = { view: { file: 'Report.md' } };
  const w = tabs([{ view: { file: 'Other.md' } }, mine]);
  assert.equal(await openInTab(w.app, 'Report.md'), mine);
  assert.deepEqual(w.log, ['active + focus', 'reveal']);
});

// bug: with the Planning tab in front, a note opened from the sidebar replaced it (with a Back button)
test('a note opened from the sidebar never replaces the Planning tab', () => {
  const leaf = (type, nav, activeTime, pinned = false) => ({ pinned, activeTime, view: { navigation: nav, getViewType: () => type } });
  const plan = leaf('neon-plan', false, 30);
  const note = leaf('markdown', true, 20);
  const dash = leaf('neon-deck-dashboard', true, 10, true);
  const ws = (recent, all) => ({ app: { workspace: { getMostRecentLeaf: () => recent, iterateRootLeaves: (cb) => all.forEach(cb), getLeaf: () => 'new tab' } } });
  assert.equal(reusableLeaf(ws(plan, [plan, note, dash]).app), note); // the note's tab takes its turn
  assert.equal(reusableLeaf(ws(plan, [plan, dash]).app), 'new tab'); // nothing else to use: a new tab
  assert.equal(reusableLeaf(ws(note, [plan, note]).app), note);
  const empty = leaf('empty', false, 5);
  assert.equal(reusableLeaf(ws(empty, [plan, empty]).app), empty);
});

// bug: with Open Tab Settings' Preview tabs on, the Planning tab started as a preview and the next note took it over
test('tabs the plugin opens are kept, not left as Open Tab Settings preview tabs', () => {
  const leaf = {};
  const calls = [];
  const app = { plugins: { getPlugin: (id) => (id === 'open-tab-settings' ? { setLeafIsPreview: (l, on) => calls.push([l, on]) } : null) } };
  assert.equal(keepTab(app, leaf), true);
  assert.deepEqual(calls, [[leaf, false]]);
  assert.equal(keepTab({ plugins: { getPlugin: () => null } }, leaf), false); // without that plugin: nothing
  assert.equal(keepTab({}, leaf), false);
  assert.equal(keepTab(app, null), false);
});

// bug (Kevin, 15 Dec): a note opened from a Neon Work page or card replaced another note, ignoring Open Tab Settings
test('a note opens where Obsidian (and Open Tab Settings) says, never over a Neon Work page', () => {
  const { noteLeaf } = load('neon-tasks', ['noteLeaf']);
  const page = (type) => ({ view: { getViewType: () => type } });
  const ws = (plain) => {
    const asked = [];
    return { asked, app: { workspace: { getLeaf: (how) => (asked.push(how), how === false ? plain : `${how} leaf`) } } };
  };
  const note = page('markdown');
  let w = ws(note);
  assert.equal(noteLeaf(w.app, {}), note); // Obsidian's choice (a new tab with Open Tab Settings, else the current one)
  assert.deepEqual(w.asked, [false]);
  for (const type of ['neon-deck-dashboard', 'neon-people', 'neon-plan', 'neon-deck-tickets']) {
    w = ws(page(type));
    assert.equal(noteLeaf(w.app, null), 'tab leaf', type); // never in place of a Neon Work page
  }
  w = ws(note);
  assert.equal(noteLeaf(w.app, { ctrlKey: true }), 'tab leaf');
  assert.equal(noteLeaf(w.app, { button: 1 }), 'tab leaf');
  assert.equal(noteLeaf(w.app, { shiftKey: true }), 'split leaf');
  const empty = page('empty');
  assert.equal(noteLeaf(ws(empty).app, {}), empty); // an empty tab is used
});
