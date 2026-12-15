// 1.11: the dashboard's layout and the look per device type (synced) or for this device only (kept on the device).
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const D = load('neon-deck', ['devicePick', 'deviceKind', 'lookClean', 'dashListOf', 'dashFromList', 'dashHiddenIds', 'DASH_CARDS', 'DASH_ROWS']);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('the device type', () => {
  assert.equal(D.deviceKind({ on: false }), 'desktop');
  assert.equal(D.deviceKind({ on: true, tablet: true }), 'tablet');
  assert.equal(D.deviceKind({ on: true, phone: true }), 'phone');
});

test('which applies: this device, then its type, then the desktop', () => {
  const base = 'desktop look';
  const kinds = { tablet: 'tablet look', phone: null };
  assert.deepEqual(plain(D.devicePick(base, kinds, null, 'desktop')), { value: base, from: 'kind' });
  assert.deepEqual(plain(D.devicePick(base, kinds, null, 'tablet')), { value: 'tablet look', from: 'kind' });
  assert.deepEqual(plain(D.devicePick(base, kinds, null, 'phone')), { value: base, from: 'desktop' }, 'a phone not set up yet looks like the desktop');
  assert.deepEqual(plain(D.devicePick(base, kinds, 'mine', 'phone')), { value: 'mine', from: 'device' });
  assert.deepEqual(plain(D.devicePick(base, kinds, 'mine', 'desktop')), { value: 'mine', from: 'device' }, 'a desktop can keep its own too');
  assert.deepEqual(plain(D.devicePick(base, undefined, null, 'tablet')), { value: base, from: 'desktop' }, 'settings from before 1.11');
});

test('a saved look is made safe', () => {
  assert.deepEqual(plain(D.lookClean({ theme: 'terminal', pattern: 'dots' })), { theme: 'terminal', pattern: 'dots' });
  assert.deepEqual(plain(D.lookClean({ theme: 'phosphor', pattern: 'topo' })), { theme: 'terminal', pattern: 'contours' }, 'old names');
  assert.deepEqual(plain(D.lookClean({ theme: 'nonsense', pattern: 'nonsense' })), { theme: 'harbour', pattern: 'auto' });
  assert.equal(D.lookClean(null), null);
});

test('the phone’s list: reading order and hidden cards, and back to rows', () => {
  const all = new Set(Object.keys(D.DASH_CARDS));
  const { shown, hidden } = plain(D.dashListOf(D.DASH_ROWS, all));
  assert.deepEqual(shown.slice(0, 4), ['inbox', 'tasks', 'global', 'tickets']);
  assert.deepEqual(hidden, []);
  const rows = D.dashFromList(['research', 'inbox'], ['tasks']);
  const back = plain(D.dashListOf(rows, all));
  assert.deepEqual(back.shown.slice(0, 2), ['research', 'inbox']);
  assert.ok(back.hidden.includes('tasks'));
  assert.equal(back.shown.length + back.hidden.length, all.size, 'cards not in the list come back at the end');
  assert.deepEqual(plain(D.dashHiddenIds(rows)), ['tasks']);
});

test('tablets: a layout for each orientation; one not set up yet copies the other', () => {
  const T = load('neon-deck', ['dashTabletSlot', 'dashNarrow', 'DASH_ROWS']);
  assert.equal(T.dashTabletSlot(null, true), null);
  assert.equal(T.dashTabletSlot({}, false), null);
  assert.deepEqual(plain(T.dashTabletSlot({ rows: ['L'] }, false)), { rows: ['L'], copied: false });
  assert.deepEqual(plain(T.dashTabletSlot({ rows: ['L'] }, true)), { rows: ['L'], copied: true }, 'portrait copies landscape');
  assert.deepEqual(plain(T.dashTabletSlot({ portrait: ['P'] }, false)), { rows: ['P'], copied: true }, 'and the other way');
  assert.deepEqual(plain(T.dashTabletSlot({ rows: ['L'], portrait: ['P'] }, true)), { rows: ['P'], copied: false });
  // with neither, portrait starts from the desktop's rows cut to two columns
  const n = plain(T.dashNarrow(T.DASH_ROWS));
  assert.ok(n.every((r) => r.cols <= 2 && r.cards.length <= 2));
  assert.deepEqual(n.map((r) => r.cards.map((c) => c.id)), [['inbox', 'tasks'], ['global', 'tickets'], ['recent', 'activity'], ['time'], ['claude', 'pulse'], ['research', 'people'], ['calendar']]);
});

test('tablets: the first change in one orientation leaves the other as it was (bug in 1.11.0-beta)', async () => {
  const T = load('neon-deck', ['NeonDeck', 'DashboardView', 'dashRowsClean', 'dashSetHeight']);
  for (const start of ['none', 'device']) {
    let portrait = true;
    const store = {};
    const plugin = Object.create(T.NeonDeck.prototype);
    Object.assign(plugin, {
      settings: { dashByKind: { tablet: null, phone: null }, dashRows: null, dashHidden: [] },
      deviceKind: () => 'tablet',
      tabletPortrait: () => portrait,
      devLocal: (k) => store[k] || null,
      setDevLocal: (k, v) => (store[k] = v),
      saveSettings: async () => {},
    });
    const view = Object.create(T.DashboardView.prototype);
    Object.assign(view, { plugin, applyLayout() {}, renderEditBar() {}, editing: false });
    if (start === 'device') plugin.setLayoutDeviceOnly(true, view.currentRows(), view.otherOrientationRows());
    const h = () => view.currentRows()[0].h;
    await view.saveRows(T.dashSetHeight(view.currentRows(), 0, 400)); // portrait first
    assert.equal(h(), 400, start);
    portrait = false;
    assert.equal(h(), null, `${start}: landscape keeps the desktop's rows`);
    await view.saveRows(T.dashSetHeight(view.currentRows(), 0, 250));
    assert.equal(h(), 250);
    portrait = true;
    assert.equal(h(), 400, `${start}: portrait unchanged`);
  }
});

test('Edit layout’s Cancel puts every layout back as it was when it opened', async () => {
  const T = load('neon-deck', ['NeonDeck', 'DashboardView', 'dashSetHeight', 'dashHide']);
  for (const kind of ['desktop', 'tablet']) {
    const store = {};
    const plugin = Object.create(T.NeonDeck.prototype);
    Object.assign(plugin, {
      settings: { dashByKind: { tablet: null, phone: null }, dashRows: null, dashHidden: [], dashLayout: null },
      deviceKind: () => kind,
      tabletPortrait: () => false,
      devLocal: (k) => store[k] || null,
      setDevLocal: (k, v) => (store[k] = v),
      saveSettings: async () => {},
    });
    const el = () => ({ toggleClass() {}, remove() {}, querySelectorAll: () => [] });
    const view = Object.create(T.DashboardView.prototype);
    Object.assign(view, { plugin, grid: el(), applyLayout() {}, renderEditBar() {}, clearEdit() {}, editing: false });
    const before = JSON.stringify(view.currentRows());
    view.toggleEdit(true);
    await view.saveRows(T.dashHide(T.dashSetHeight(view.currentRows(), 0, 500), 'inbox'));
    assert.notEqual(JSON.stringify(view.currentRows()), before, `${kind}: changed`);
    await view.cancelEdit();
    assert.equal(JSON.stringify(view.currentRows()), before, `${kind}: back as it was`);
    assert.equal(view.editing, false);
  }
});
