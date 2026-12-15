// 1.16: People — the Dashboard card's rows (pure) and the card joining saved layouts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-people', ['peopleCardRows']);
const G = load('neon-deck', ['dashRowsClean', 'DASH_CARDS']);
const st = (state, days = 0) => ({ state, days });
const who = (name, status, dates = []) => ({ path: `${name}.md`, name, status, dates });

test('the card: overdue and never first, then due soon, then dates, at most eight rows', () => {
  const people = [
    who('Sam Taylor', st('overdue', 26)),
    who('Alex Morgan', st('never')),
    who('Priya Shah', st('soon', 2), [{ key: 'birthday', next: '2026-12-28', days: 8, years: 36, yearly: true }]),
    who('Jordan Lee', st('ok', 9), [{ key: 'started', next: '2027-03-03', days: 3, years: 10, yearly: true }]),
    who('Lena Novak', st('off'), [{ key: 'leaving', next: '2026-12-30', days: 10, years: 0, yearly: false }, { key: 'birthday', date: '03-02', bad: true }]),
  ];
  const rows = JSON.parse(JSON.stringify(P.peopleCardRows(people).map((r) => [r.group, r.text])));
  assert.deepEqual(rows, [
    ['Overdue', 'Sam Taylor · 26 days'],
    ['Overdue', 'Alex Morgan · never'],
    ['Due soon', 'Priya Shah · in 2 days'],
    ['Coming up', 'Jordan Lee · 10 years · 3 Mar'],
    ['Coming up', 'Priya Shah · 36 years · 28 Dec'],
    ['Coming up', 'Lena Novak · leaving · 30 Dec'],
  ]);
  const many = Array.from({ length: 12 }, (_, i) => who(`P${i}`, st('overdue', 30 - i)));
  assert.equal(P.peopleCardRows(many).length, 8);
  assert.equal(P.peopleCardRows([who('A', st('soon', 0)), who('B', st('overdue', 1))]).map((r) => r.text).join('|'), 'B · 1 day|A · today');
});

test('a layout saved before People gets the People card', () => {
  assert.equal(G.DASH_CARDS.people, 'People');
  const saved = [{ cols: 4, cards: [{ id: 'inbox', span: 1 }, { id: 'tasks', span: 1 }] }, { cols: 3, cards: [{ id: 'claude', span: 1 }, { id: 'pulse', span: 1 }, { id: 'research', span: 1 }] }];
  const ids = JSON.parse(JSON.stringify(G.dashRowsClean(saved))).flatMap((r) => r.cards.map((c) => c.id));
  assert.ok(ids.includes('people'));
});

test('review: in a saved layout People gets a row of its own rather than squeezing the full Calendar row', () => {
  const saved = [
    { cols: 4, cards: [{ id: 'inbox', span: 1 }, { id: 'tasks', span: 1 }, { id: 'global', span: 1 }, { id: 'tickets', span: 1 }] },
    { cols: 4, cards: [{ id: 'recent', span: 1 }, { id: 'activity', span: 2 }, { id: 'time', span: 1 }] },
    { cols: 3, cards: [{ id: 'claude', span: 1 }, { id: 'pulse', span: 1 }, { id: 'research', span: 1 }] },
    { cols: 4, cards: [{ id: 'calendar', span: 4 }] },
  ];
  const rows = JSON.parse(JSON.stringify(G.dashRowsClean(saved))).filter((r) => !r.hidden).map((r) => r.cards.map((c) => c.id));
  assert.deepEqual(rows.find((r) => r.includes('calendar')), ['calendar']);
  assert.deepEqual(rows.find((r) => r.includes('people')), ['people']);
});
