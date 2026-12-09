// 1.12.2: a done task's real length from its 🛫 start and ✅ done dates; the duration stays the estimate, and the
// schedule places a done task where it really was, so what follows it starts after its real finish.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-tickets', ['planTask', 'planActualDays', 'planActualText', 'planActualSpan', 'planGanttText', 'planCalendar']);
const mk = (lines) => lines.map((l, i) => ({ ...P.planTask(l), file: { path: 'p.md' }, line: i }));
const cal = P.planCalendar({ region: '' }); // weekends off, no holidays

test('how long a done task took: working days from 🛫 to ✅, both counted', () => {
  const [t] = mk(['- [x] Set up Claude [duration:: 1d] 🆔 a 🛫 2026-11-20 ✅ 2026-12-08 #task']);
  assert.equal(P.planActualDays(t, cal), 13); // Fri 20 Nov to Tue 8 Dec: 13 working days
  assert.equal(P.planActualText(13, 1), 'took 13 working days; estimated 1 (+12)');
  assert.equal(P.planActualText(2, 3), 'took 2 working days; estimated 3 (−1)');
  assert.equal(P.planActualText(1, 1), 'took 1 working day; estimated 1, as planned');
  assert.equal(P.planActualText(4, null), 'took 4 working days; no estimate');
  assert.equal(P.planActualText(null, 3), '');
  // not known: no start, not done, a milestone
  const [noStart, open, ms] = mk(['- [x] A [duration:: 2d] ✅ 2026-12-08 #task', '- [ ] B 🛫 2026-12-01 #task', '- [x] C #milestone 🛫 2026-12-01 ✅ 2026-12-02 #task']);
  assert.equal(P.planActualDays(noStart, cal), null);
  assert.equal(P.planActualDays(open, cal), null);
  assert.equal(P.planActualDays(ms, cal), null);
  // the owner's time off isn't counted
  const [own] = mk(['- [x] D [owner:: Sam] 🛫 2026-11-23 ✅ 2026-11-27 #task']);
  own.owners = [{ key: 'sam', name: 'Sam' }];
  const leave = new Map([['sam', { dates: new Set(['2026-11-25']), weekdays: new Set() }]]);
  assert.equal(P.planActualDays(own, cal, leave), 4);
});

test('the schedule places a done task where it really was', () => {
  const [t] = mk(['- [x] Set up Claude [duration:: 1d] 🆔 a 🛫 2026-11-20 ✅ 2026-12-08 #task']);
  assert.deepEqual({ ...P.planActualSpan(t, '2026-11-20', 1, cal) }, { es: 0, len: 13 });
  const [noStart] = mk(['- [x] A [duration:: 2d] ✅ 2026-11-24 #task']); // ends on its ✅ day, its estimate before it
  assert.deepEqual({ ...P.planActualSpan(noStart, '2026-11-20', 2, cal) }, { es: 1, len: 2 });
  assert.equal(P.planActualSpan(t, null, 1, cal), null); // weeks mode: no real dates
  // what follows starts after the real finish, even looked at before it
  const tasks = mk(['- [x] Set up Claude [duration:: 1d] 🆔 a 🛫 2026-11-20 ✅ 2026-12-08 #task', '- [ ] Build agents [duration:: 2d] 🆔 b ⛔ a #task']);
  const g = P.planGanttText(tasks, { base: '2026-11-20', today: '2026-11-23' });
  const bar = (id) => g.bars.find((b) => b.task && b.task.id === id);
  assert.equal(bar('a').end, '2026-12-08');
  assert.equal(bar('b').start, '2026-12-09');
  assert.match(bar('a').actual || '', /took 13 working days; estimated 1 \(\+12\)/);
});
