// 1.8: the dashboard as rows — 2–4 columns and a height of its own per row, cards one or more columns wide.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

/** The 1.6–1.7 standard grid: Inbox, Tasks, Todo and Projects on top; the status cards (Stats, Activity) and Research at the bottom. */
const DASH_LAYOUT = [
  ['inbox', 'tasks', 'global', 'tickets'],
  ['inbox', 'tasks', 'global', 'tickets'],
  ['recent', 'activity', 'activity', 'time'],
  ['claude', 'pulse', 'research', 'time'],
];
const G = load('neon-deck', ['DASH_CARDS', 'DASH_ROWS', 'DASH_MIN_ROW', 'dashUpgrade', 'dashRowsClean', 'dashFromGrid', 'dashFit', 'dashPlan', 'dashSwapCards', 'dashMoveCard', 'dashWiden', 'dashSetCols', 'dashSetHeight', 'dashAddRow', 'dashRemoveRow', 'dashArrange', 'dashHide', 'dashShow', 'dashHiddenIds']);
const plain = (x) => JSON.parse(JSON.stringify(x));
const all = () => new Set(Object.keys(G.DASH_CARDS));
const ids = (rows) => plain(rows.map((r) => r.cards.map((c) => c.id)));

test('the standard rows hold every card once', () => {
  const flat = plain(G.DASH_ROWS.flatMap((r) => r.cards.map((c) => c.id)));
  assert.deepEqual(flat.slice().sort(), Object.keys(G.DASH_CARDS).sort());
  assert.deepEqual(plain(G.dashRowsClean(null)), plain(G.DASH_ROWS));
});

test('saved rows made safe; new cards go at the end', () => {
  const r = plain(G.dashRowsClean([{ cols: 9, h: 50, cards: [{ id: 'tasks', span: 7 }, { id: 'nonsense' }, { id: 'tasks' }] }]));
  assert.equal(r[0].cols, 4);
  assert.equal(r[0].h, G.DASH_MIN_ROW, 'never below the minimum');
  assert.deepEqual(r[0].cards[0], { id: 'tasks', span: 4 });
  assert.equal(r.flatMap((x) => x.cards).length, Object.keys(G.DASH_CARDS).length, 'every card placed once');
  assert.ok(r.every((x) => x.cards.length <= 4 && x.cols >= 2 && x.cols <= 4));
});

test('a 1.6–1.7 grid becomes rows', () => {
  assert.deepEqual(ids(G.dashFromGrid(DASH_LAYOUT)), [['inbox', 'tasks', 'global', 'tickets'], ['recent', 'activity', 'time'], ['claude', 'pulse', 'research'], ['calendar'], ['people']]); // 1.16: People gets a row of its own (the Calendar's is full)
  // Kevin's: Projects first, Research not there yet (it takes half of Stats)
  const mine = [
    ['tickets', 'tasks', 'global', 'inbox'],
    ['tickets', 'tasks', 'global', 'inbox'],
    ['recent', 'activity', 'activity', 'time'],
    ['claude', 'pulse', 'pulse', 'time'],
  ];
  const rows = plain(G.dashFromGrid(mine));
  assert.deepEqual(ids(rows), [['tickets', 'tasks', 'global', 'inbox'], ['recent', 'activity', 'time'], ['claude', 'pulse', 'research'], ['calendar'], ['people']], '1.15.0: the Calendar row comes whole, after the others (1.15.1: on its own)');
  assert.deepEqual(rows.map((r) => r.w), [2, 1, 1, 1.4, 1], 'the tall top row keeps twice the share (1.16: People last, its own row)');
  assert.deepEqual(plain(rows[3].cards[0]), { id: 'calendar', span: 4 });
  assert.equal(rows[1].cards[1].span, 2, 'Activity stays two columns wide');
  assert.equal(G.dashFromGrid([['x']]), null);
});

test('fitting a row: the last card stretches, too wide is narrowed', () => {
  const row = { cols: 3, cards: [] };
  assert.deepEqual(plain(G.dashFit(row, [{ span: 1 }, { span: 1 }])), { cols: 3, spans: [1, 2] });
  assert.deepEqual(plain(G.dashFit(row, [{ span: 2 }, { span: 2 }])), { cols: 3, spans: [2, 1] });
  assert.deepEqual(plain(G.dashFit({ cols: 2 }, [{ span: 1 }, { span: 1 }, { span: 1 }])), { cols: 3, spans: [1, 1, 1] }, 'more cards than columns');
});

test('the plan: heights, places on the 12-column grid, reading order', () => {
  const p = plain(G.dashPlan(G.DASH_ROWS, { present: all(), avail: 900, gap: 14 }));
  assert.equal(p.tracks.length, 4);
  assert.ok(p.tracks[3] >= 230, 'the Calendar’s row is tall enough for two weeks');
  assert.ok(p.tracks[1] >= 290, 'Activity’s row is tall enough for six weeks');
  assert.ok(p.tracks[0] > p.tracks[2], 'the top row has the larger share');
  assert.deepEqual(p.cards.activity, { row: 2, start: 4, units: 6 });
  assert.deepEqual(p.cards.research, { row: 3, start: 7, units: 3 }); // 1.16: People beside it
  assert.deepEqual(p.cards.people, { row: 3, start: 10, units: 3 });
  assert.equal(p.order[0], 'inbox');
  // hidden cards: the row's others stretch; a row left empty goes, so the next moves up
  const hid = ['recent', 'activity', 'time'].reduce((r, id) => G.dashHide(r, id), G.DASH_ROWS);
  const h = plain(G.dashPlan(hid, { present: all(), avail: 900 }));
  assert.equal(h.tracks.length, 3);
  assert.equal(h.cards.claude.row, 2);
  assert.deepEqual(h.ghosts, []);
  const e = plain(G.dashPlan(hid, { present: all(), editing: true }));
  assert.equal(e.tracks.length, 4, 'editing: the hidden row is drawn, at the bottom');
  assert.deepEqual(e.ghosts, ['recent', 'activity', 'time']);
  assert.equal(e.cards.recent.row, 4);
  assert.ok(!e.order.includes('recent'), 'hidden cards aren’t in the reading order');
  // a dragged height is kept; the others share what is left
  const d = plain(G.dashPlan(G.dashSetHeight(G.DASH_ROWS, 2, 400), { present: all(), avail: 900, gap: 14 }));
  assert.equal(d.tracks[2], 400);
  assert.deepEqual(plain(G.dashPlan(G.dashSetHeight(G.DASH_ROWS, 2, 10), { present: all() })).tracks[2], G.DASH_MIN_ROW);
});

test('changes: swap, move, widen, columns, rows', () => {
  const s = G.dashSwapCards(G.DASH_ROWS, 'inbox', 'research');
  assert.deepEqual(ids(s)[0][0], 'research');
  assert.deepEqual(ids(s)[2][2], 'inbox');
  const m = G.dashMoveCard(G.DASH_ROWS, 'research', 1);
  assert.deepEqual(ids(m)[1], ['recent', 'activity', 'time', 'research']);
  assert.equal(G.dashMoveCard(m, 'claude', 1), null, 'four is the most a row holds');
  const n = G.dashMoveCard(G.DASH_ROWS, 'research', 4);
  assert.deepEqual(ids(n)[4], ['research'], 'a new row');
  assert.equal(G.dashWiden(G.DASH_ROWS, 'inbox', 1), null, 'no room in a full row');
  const w = G.dashWiden(G.DASH_ROWS, 'research', -1);
  assert.equal(w, null, 'already one column');
  // 1.16: the third row is full (People), so People is hidden first to leave room
  const two = G.dashRemoveRow(G.dashAddRow(G.dashHide(G.DASH_ROWS, 'people'), 4), 4);
  assert.equal(two[2].cols, 4);
  assert.equal(G.dashWiden(two, 'research', 1)[2].cards[2].span, 2);
  // bug in 1.8.0-beta.4: hidden cards counted, so a row of four (two hidden) couldn't have two columns
  const mixed = G.dashSetCols(G.DASH_ROWS, 0, 2);
  assert.equal(mixed[0].cols, 2);
  const shown = plain(G.dashPlan(G.dashHide(G.dashHide(mixed, 'inbox'), 'tasks'), { present: all() }));
  assert.deepEqual([shown.cards.global.units, shown.cards.tickets.units], [6, 6], 'two shown: half each');
  const allShown = plain(G.dashPlan(mixed, { present: all() }));
  assert.equal(allShown.cards.tickets.units, 3, 'four shown in a 2-column row: four columns after all');
  assert.equal(G.dashRemoveRow(G.DASH_ROWS, 0), null, 'only an empty row can go');
  assert.equal(G.dashAddRow(G.DASH_ROWS, 1).length, 5);
});

test('hidden cards wait in rows of their own, under the others (1.8)', () => {
  let r = G.dashHide(G.DASH_ROWS, 'tasks');
  assert.deepEqual(ids(r), [['inbox', 'global', 'tickets'], ['recent', 'activity', 'time'], ['claude', 'pulse', 'research', 'people'], ['calendar'], ['tasks']]);
  assert.equal(r[4].hidden, true);
  for (const id of ['inbox', 'global', 'tickets', 'pulse']) r = G.dashHide(r, id);
  assert.deepEqual(ids(r), [['recent', 'activity', 'time'], ['claude', 'research', 'people'], ['calendar'], ['tasks', 'inbox', 'global', 'tickets'], ['pulse']], 'four to a hidden row; the emptied top row went');
  assert.deepEqual(plain(G.dashHiddenIds(r)), ['tasks', 'inbox', 'global', 'tickets', 'pulse']);
  assert.equal(G.dashHide(r, 'pulse'), null, 'already hidden');
  // Show: the last row with room, or a row asked for, or a new one above the hidden rows
  const s1 = G.dashShow(r, 'inbox');
  assert.deepEqual(ids(s1).slice(0, 3), [['recent', 'activity', 'time'], ['claude', 'research', 'people'], ['calendar', 'inbox']], 'the last row with room');
  const s2 = G.dashShow(r, 'inbox', 0);
  assert.deepEqual(ids(s2)[0], ['recent', 'activity', 'time', 'inbox']);
  assert.equal(G.dashSwapCards(r, 'tasks', 'claude'), null, 'no swapping with a hidden card');
  // a hidden card moved to a row is shown there; to a new row: above the hidden rows
  const m = G.dashMoveCard(r, 'pulse', 99);
  assert.deepEqual(ids(m).slice(0, 4), [['recent', 'activity', 'time'], ['claude', 'research', 'people'], ['calendar'], ['pulse']]);
  assert.equal(m[3].hidden, false);
  assert.deepEqual(ids(m)[4], ['tasks', 'inbox', 'global', 'tickets']);
  // settings from before the hidden rows: dashHidden alone
  assert.deepEqual(ids(G.dashArrange(G.DASH_ROWS, ['pulse'])).at(-1), ['pulse']);
  // an empty row made on purpose stays
  assert.equal(G.dashArrange(G.dashAddRow(G.DASH_ROWS, 1)).length, 5);
});

test('1.11: a row whose cards are missing on this device isn’t drawn as an empty row; Done tidies empty rows', () => {
  const H = load('neon-deck', ['dashPlan', 'dashPrune', 'DASH_ROWS', 'DASH_CARDS', 'dashAddRow']);
  const noTime = new Set(Object.keys(H.DASH_CARDS).filter((x) => !['recent', 'activity', 'time'].includes(x)));
  // the middle row's cards don't exist here (a tablet without Time, say): not drawn, even while editing
  assert.equal(plain(H.dashPlan(H.DASH_ROWS, { present: noTime, editing: true })).tracks.length, 3);
  // a row with no cards at all is, while editing (to drop cards in)
  const added = H.dashAddRow(H.DASH_ROWS, 1);
  assert.equal(plain(H.dashPlan(added, { present: noTime, editing: true })).tracks.length, 4);
  assert.equal(plain(H.dashPlan(added, { present: noTime })).tracks.length, 3, 'and not outside Edit layout');
  assert.equal(H.dashPrune(added).length, H.DASH_ROWS.length, 'Done: the unused row goes');
});

test('1.15.1: on phones and tablets the hero buttons are icons only, or short labels with two words on two lines', () => {
  const M = load('neon-deck', ['DASH_MOBILE_LABELS', 'dashMobileButtons', 'DEFAULT_SETTINGS']);
  assert.deepEqual(plain(M.DASH_MOBILE_LABELS), { 'New note': 'New\nnote', 'This week': 'This\nweek', 'Edit layout': 'Edit' });
  assert.equal(M.dashMobileButtons(false, 'short'), 'full', 'the desktop always has icons and names');
  assert.equal(M.dashMobileButtons(true, M.DEFAULT_SETTINGS.mobileButtons), 'icons', 'icons only by default');
  assert.equal(M.dashMobileButtons(true, 'short'), 'short');
  assert.equal(M.dashMobileButtons(true, 'nonsense'), 'icons');
});
