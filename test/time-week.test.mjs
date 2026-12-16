// 2.0: a week's ring on This week — seven day summaries joined into one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const T = load('neon-time', ['timeWeekSum', 'timeCats']);

test('a week: minutes by category, worked, untracked and target added up; over from the week; no breaks or timer', () => {
  const cats = T.timeCats();
  const day = (by, total, target, extra = {}) => ({ by: { ...Object.fromEntries(cats.map((k) => [k, 0])), ...by }, tracked: Object.values(by).reduce((a, b) => a + b, 0), untracked: total - Object.values(by).reduce((a, b) => a + b, 0), breaks: 30, total, target, work: 'running', ...extra });
  const k = cats[0];
  const sums = [day({ [k]: 120 }, 195, 480), day({ [k]: 100 }, 130, 480), day({}, 0, 0), day({ [k]: 600 }, 600, 480)];
  const w = JSON.parse(JSON.stringify(T.timeWeekSum(sums)));
  assert.equal(w.by[k], 820);
  assert.equal(w.tracked, 820);
  assert.equal(w.untracked, 105);
  assert.equal(w.total, 925);
  assert.equal(w.target, 1440);
  assert.equal(w.over, 0); // the week is under, though one day was over
  assert.equal(w.breaks, 0);
  assert.equal(w.work, 'none');
  assert.equal(JSON.parse(JSON.stringify(T.timeWeekSum([day({ [k]: 700 }, 700, 480)]))).over, 220);
});
