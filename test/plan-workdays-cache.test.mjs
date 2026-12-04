// Review R5.3: working-day dates are looked up from a kept list; they must be exactly what walking day by day gives.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-tickets', ['planWorkdays', 'planWorkdaysBetween', 'planCalendar', 'planNextDay', 'planHolidayList']);
// the old way, one day at a time
function walk(ymd, n, cal) {
  let d = ymd;
  while (!cal.isWorkday(d)) d = P.planNextDay(d);
  for (let k = n; k > 0; ) {
    d = P.planNextDay(d);
    if (cal.isWorkday(d)) k--;
  }
  return d;
}
function between(a, b, cal) {
  let n = 0;
  for (let d = walk(a, 0, cal); d < b && n < 5000; d = walk(d, 1, cal)) n++;
  return n;
}

test('planWorkdays and planWorkdaysBetween match walking day by day, with holidays and closures', () => {
  const cals = [P.planCalendar(), P.planCalendar({ region: 'england-wales', closures: '2026-12-29 to 2026-12-31' }), P.planCalendar({ region: 'scotland', weekdays: 'Sun-Thu' })];
  cals[1].extra = P.planHolidayList('- 2027-04-30 Company day');
  let seed = 3;
  const rnd = (n) => ((seed = (seed * 16807) % 2147483647) % n);
  for (const cal of cals)
    for (let i = 0; i < 300; i++) {
      const a = P.planNextDay('2026-11-01', rnd(500));
      const n = rnd(400);
      assert.equal(P.planWorkdays(a, n, cal), walk(a, n, cal), `${a} + ${n}`);
      const b = P.planNextDay(a, rnd(700) - 100);
      assert.equal(P.planWorkdaysBetween(a, b, cal), between(a, b, cal), `${a} → ${b}`);
    }
});

test('a calendar whose Holidays-note days are swapped starts its list again', () => {
  const cal = P.planCalendar();
  assert.equal(P.planWorkdays('2026-12-01', 1, cal), '2026-12-02');
  cal.extra = P.planHolidayList('- 2026-12-02 Away day');
  assert.equal(P.planWorkdays('2026-12-01', 1, cal), '2026-12-03');
});
