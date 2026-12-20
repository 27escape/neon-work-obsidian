// 1.15.0: the Calendar and Next 7 days dashboard cards — which dates become markers, how they are coloured and grouped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const C = load('neon-tickets', ['calRange', 'calMonday', 'calMarkers', 'calPlainKind', 'calFilter', 'calByDay', 'calNextGroups', 'calOrder', 'calDayLabel', 'calEntryText', 'planTask']);
const D = load('neon-deck', ['dashRowsClean', 'DASH_CARDS']);
const plain = (x) => JSON.parse(JSON.stringify(x));
const task = (line) => C.planTask(line);
const TODAY = '2026-12-11'; // a Friday

test('the range: whole weeks from the Monday of the anchor’s week', () => {
  assert.equal(C.calMonday(TODAY), '2026-12-07');
  assert.equal(C.calMonday('2026-12-07'), '2026-12-07', 'a Monday is its own');
  assert.equal(C.calMonday('2026-12-13'), '2026-12-07', 'Sunday ends the week');
  const two = plain(C.calRange(TODAY, 2));
  assert.equal(two.days.length, 14);
  assert.deepEqual([two.from, two.to], ['2026-12-07', '2026-12-20']);
  assert.equal(plain(C.calRange(TODAY, 4)).to, '2027-01-03', 'four weeks run into the new year');
});

test('markers: start ●, scheduled ■ and due ▲, one each; a milestone once; no date, no marker', () => {
  const t = task('- [ ] #task Draft the brief 🛫 2026-12-08 ⏳ 2026-12-10 📅 2026-12-15');
  assert.deepEqual(plain(C.calMarkers(t, 'ready', TODAY)).map((m) => [m.mark, m.date, m.late]), [
    ['start', '2026-12-08', 'start'],
    ['scheduled', '2026-12-10', 'start'],
    ['due', '2026-12-15', null],
  ], 'not started and both its start dates have passed: late starts, in amber');
  const m = task('- [ ] #task Contoso sign-off #milestone 📅 2026-12-18');
  assert.deepEqual(plain(C.calMarkers(m, 'waiting', TODAY)), [{ date: '2026-12-18', mark: 'milestone', kind: 'waiting', late: null, also: [] }]);
  assert.deepEqual(plain(C.calMarkers(task('- [ ] #task No dates yet'), 'ready', TODAY)), []);
  const same = task('- [ ] #task Same day 🛫 2026-12-14 ⏳ 2026-12-14');
  assert.equal(C.calMarkers(same, 'ready', TODAY).length, 1, 'a scheduled date on the start date is one marker');
});

test('one marker per task and day: done, then due, scheduled, start; the others named in it (11 Dec)', () => {
  const t = task('- [ ] #task Contoso planning workshop [duration:: 1d] 🆔 om-9 📅 2026-12-11 🛫 2026-12-11 ⏳ 2026-12-11');
  assert.deepEqual(plain(C.calMarkers(t, 'ready', TODAY)), [{ date: TODAY, mark: 'due', kind: 'ready', late: null, also: ['scheduled', 'start'] }]);
  const done = task('- [x] #task Contoso planning workshop 📅 2026-12-11 🛫 2026-12-11 ⏳ 2026-12-11 ✅ 2026-12-11');
  assert.deepEqual(plain(C.calMarkers(done, 'done', TODAY)).map((m) => [m.mark, m.also]), [['done', ['due', 'scheduled', 'start']]], 'done outranks the rest');
  const early = task('- [x] #task Finished early 🛫 2026-12-07 📅 2026-12-11 ✅ 2026-12-09');
  assert.deepEqual(plain(C.calMarkers(early, 'done', TODAY)).map((m) => [m.date, m.mark]), [['2026-12-07', 'start'], ['2026-12-09', 'done'], ['2026-12-11', 'due']], 'on different days: one each');
  const mixed = task('- [ ] #task Late twice 🛫 2026-12-09 📅 2026-12-09');
  assert.deepEqual(plain(C.calMarkers(mixed, 'ready', TODAY)).map((m) => [m.mark, m.late]), [['due', 'overdue']], 'the worst lateness: overdue over a late start');
  assert.match(C.calEntryText({ ...plain(C.calMarkers(t, 'ready', TODAY))[0], text: 'Contoso planning workshop', note: 'Office Move' }), /▲ Due \(also scheduled, start\) Fri 11 Dec/);
});

test('lateness: overdue in red only while open; in progress is no late start; done and calm projects never late; paused not shown', () => {
  const over = task('- [ ] #task Send the Globex quote 📅 2026-12-09');
  assert.equal(C.calMarkers(over, 'ready', TODAY)[0].late, 'overdue');
  const doing = task('- [/] #task Office move survey 🛫 2026-12-01 📅 2026-12-20');
  assert.deepEqual(plain(C.calMarkers(doing, 'doing', TODAY)).map((m) => m.late), [null, null], 'started: no late start');
  const done = task('- [x] #task Book the van 📅 2026-12-02 ✅ 2026-12-02');
  assert.equal(C.calMarkers(done, 'done', TODAY)[0].late, null);
  const paused = task('- [~] #task Maybe later 📅 2026-12-02');
  assert.deepEqual(plain(C.calMarkers(paused, 'paused', TODAY)), [], 'paused: not on the cards at all (11 Dec)');
  assert.deepEqual(plain(C.calMarkers(task('- [ ] #task Summary of paused work 📅 2026-12-20'), 'paused', TODAY)), [], 'nor a summary whose subtasks are all paused');
  assert.equal(C.calMarkers(over, 'ready', TODAY, true)[0].late, null, 'calm: no lateness at all');
  const ms = task('- [ ] #task Go-live #milestone 📅 2026-12-01');
  assert.equal(C.calMarkers(ms, 'ready', TODAY)[0].late, 'overdue', 'a passed milestone is overdue');
});

test('tasks outside projects: their state from the checkbox, in Planning’s kinds', () => {
  const k = (l) => C.calPlainKind(task(l));
  assert.deepEqual([k('- [ ] #task a'), k('- [/] #task a'), k('- [x] #task a'), k('- [-] #task a'), k('- [~] #task a'), k('- [ ] #task a #blocked')], ['ready', 'doing', 'done', 'cancelled', 'paused', 'blocked']);
});

const E = (o) => ({ key: o.key || `${o.text}`, date: TODAY, mark: 'due', kind: 'ready', late: null, text: 'x', project: '', note: 'Note', ...o });

test('filters: done and cancelled hidden unless asked for; project or other tasks', () => {
  const list = [E({ text: 'a', project: 'Office Move' }), E({ text: 'b' }), E({ text: 'c', kind: 'done' }), E({ text: 'd', kind: 'cancelled', project: 'Office Move' })];
  const texts = (x) => plain(x).map((e) => e.text);
  assert.deepEqual(texts(C.calFilter(list)), ['a', 'b']);
  assert.deepEqual(texts(C.calFilter(list, { done: true })), ['a', 'b', 'c', 'd']);
  assert.deepEqual(texts(C.calFilter(list, { which: 'projects' })), ['a']);
  assert.deepEqual(texts(C.calFilter(list, { which: 'other', done: true })), ['b', 'c']);
});

test('a day’s markers: overdue first, then milestones, project dates, due, scheduled, starts; days outside left out', () => {
  const list = [
    E({ text: 'start', mark: 'start' }),
    E({ text: 'due', mark: 'due' }),
    E({ text: 'late', mark: 'due', late: 'overdue' }),
    E({ text: 'ms', mark: 'milestone' }),
    E({ text: 'proj', mark: 'project' }),
    E({ text: 'sch', mark: 'scheduled' }),
    E({ text: 'away', date: '2027-02-01' }),
  ];
  const days = C.calByDay(list, '2026-12-07', '2026-12-20');
  assert.deepEqual(plain(days.get(TODAY)).map((e) => e.text), ['late', 'ms', 'proj', 'due', 'sch', 'start']);
  assert.equal(days.has('2027-02-01'), false);
});

test('Next 7 days: overdue once per task, oldest first, then today to six days on, empty days left out', () => {
  const list = [
    E({ key: 'n:1', text: 'old', date: '2026-12-01', late: 'overdue' }),
    E({ key: 'n:2', text: 'older', date: '2026-11-20', late: 'overdue' }),
    E({ key: 'n:1', text: 'old', date: '2026-12-01', mark: 'start', late: 'overdue' }),
    E({ key: 'n:3', text: 'today', date: TODAY }),
    E({ key: 'n:4', text: 'tuesday', date: '2026-12-15' }),
    E({ key: 'n:5', text: 'too far', date: '2026-12-18' }),
  ];
  const g = plain(C.calNextGroups(list, TODAY, 7));
  assert.deepEqual(g.map((x) => x.label), ['Overdue', 'Today', 'Tue 15 Dec']);
  assert.deepEqual(g[0].entries.map((e) => e.text), ['older', 'old']);
  assert.equal(C.calDayLabel('2026-12-12', TODAY), 'Tomorrow');
});

test('the hover text: the task, which date, where, its state and lateness', () => {
  const t = C.calEntryText(E({ text: 'Send the Globex quote', date: '2026-12-09', late: 'overdue', project: 'Office Move', note: 'Plan' }));
  assert.deepEqual(t.split('\n'), ['Send the Globex quote', '▲ Due Wed 9 Dec', 'Office Move · Plan', 'Ready to start · overdue']);
  assert.match(C.calEntryText(E({ text: 'Office Move due', mark: 'project', project: 'Office Move', note: 'Office Move', status: 'inprogress' })), /◇ Project due[\s\S]*Project: inprogress/);
});

test('a layout saved before 1.15.0 gets the Calendar as a row of its own, after the others', () => {
  const saved = [
    { cols: 4, w: 2, cards: [{ id: 'inbox', span: 1 }, { id: 'tasks', span: 1 }, { id: 'global', span: 1 }, { id: 'tickets', span: 1 }] },
    { cols: 4, w: 1.4, cards: [{ id: 'recent', span: 1 }, { id: 'activity', span: 2 }, { id: 'time', span: 1 }] },
    { cols: 3, w: 1, cards: [{ id: 'claude', span: 1 }, { id: 'pulse', span: 1 }, { id: 'research', span: 1 }] },
    { cols: 4, hidden: true, cards: [{ id: 'global', span: 1 }] },
  ];
  const rows = plain(D.dashRowsClean(saved));
  assert.deepEqual(rows[3].cards[0], { id: 'calendar', span: 4 }); // 1.16: People joins the last row with room after it
  assert.equal(rows[3].hidden, false);
  // a layout from 1.15.0 that has Next 7 days: it is dropped (now the Tasks card's 7 days view), the Calendar stays where it was
  const old = plain(D.dashRowsClean([...saved.slice(0, 3), { cols: 4, cards: [{ id: 'calendar', span: 3 }, { id: 'next7', span: 1 }] }]));
  assert.deepEqual(old[3].cards[0], { id: 'calendar', span: 3 });
  assert.ok(!old.flatMap((r) => r.cards).some((c) => c.id === 'next7'));
});

// Kevin (15 Dec): a filtered card hid tasks without it being obvious
test('a filtered Tasks or Calendar card says what it is showing', () => {
  const F = load('neon-tickets', ['calFilterText', 'CAL_WHICH']);
  assert.equal(F.calFilterText({ which: 'all' }), '');
  assert.equal(F.calFilterText({ which: 'projects' }), 'Only project tasks');
  assert.equal(F.calFilterText({ which: 'other' }), 'Only non-project tasks');
  assert.deepEqual(JSON.parse(JSON.stringify(F.CAL_WHICH.map(([, l]) => l))), ['All tasks', 'Project tasks', 'Non-project tasks']); // Kevin's wording
});

test('20 Dec: paused and closed projects are quiet (their tasks off the cards); blocked and active ones are not', () => {
  const { calQuiet } = load('neon-tickets', ['calQuiet']);
  assert.deepEqual(['notStarted', 'active', 'blocked', 'hold', 'done', 'cancelled'].map(calQuiet), [false, false, false, true, true, true]);
});
