// 1.16: People — intervals, names, dates and status (pure).
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-people', ['peopleEvery', 'peopleName', 'peopleDateDefs', 'peopleDates', 'peopleStatus', 'NP_DEFAULTS']);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('intervals: days, weeks, months, never', () => {
  assert.equal(P.peopleEvery('2w'), 14);
  assert.equal(P.peopleEvery('10d'), 10);
  assert.equal(P.peopleEvery('3m'), 90);
  assert.equal(P.peopleEvery('never'), 'never');
  assert.equal(P.peopleEvery(''), null);
  assert.equal(P.peopleEvery('x'), null);
});

test('names: the file name, without a leading @; the title property is not used (it can hold other things)', () => {
  assert.equal(P.peopleName('@Sam Taylor', {}), 'Sam Taylor');
  assert.equal(P.peopleName('@Elliot Cotton', { title: '121 2026-11-11 Wed' }), 'Elliot Cotton');
});

test('date properties from the setting', () => {
  assert.deepEqual(plain(P.peopleDateDefs('birthday: yearly, leaving: once')), [{ key: 'birthday', yearly: true }, { key: 'leaving', yearly: false }]);
});

test('dates coming up: yearly with years since, one-off, passed, bad values, 29 Feb', () => {
  const defs = P.peopleDateDefs('started: yearly, leaving: once, birthday: yearly');
  const d = plain(P.peopleDates({ started: '2016-01-02', leaving: '2026-12-30', birthday: '03-02' }, defs, '2026-12-20', 14));
  const started = d.find((x) => x.key === 'started');
  assert.deepEqual([started.next, started.days, started.years], ['2027-01-02', 13, 11]);
  assert.equal(d.find((x) => x.key === 'leaving').days, 10);
  assert.equal(d.find((x) => x.key === 'birthday').bad, true);
  assert.deepEqual(d.filter((x) => !x.bad).map((x) => x.key), ['leaving', 'started']); // nearest first
  assert.equal(P.peopleDates({ leaving: '2026-12-01' }, defs, '2026-12-20', 14).length, 0);
  const leap = P.peopleDates({ birthday: '1990-02-29' }, defs, '2027-02-20', 14);
  assert.equal(leap[0].next, '2027-02-28');
  assert.equal(P.peopleDates({ started: '2016-12-20' }, defs, '2026-12-20', 14)[0].days, 0); // today
});

test('status: overdue, due soon, ok, never, not followed', () => {
  assert.deepEqual(plain(P.peopleStatus('2026-12-01', 14, '2026-12-20')), { state: 'overdue', due: '2026-12-15', days: 5 });
  assert.equal(P.peopleStatus('2026-12-08', 14, '2026-12-20').state, 'soon');
  assert.equal(P.peopleStatus('2026-12-08', 14, '2026-12-20').days, 2);
  assert.equal(P.peopleStatus('2026-12-15', 14, '2026-12-20').state, 'ok');
  assert.equal(P.peopleStatus(null, 14, '2026-12-20').state, 'never');
  assert.equal(P.peopleStatus('2026-12-15', null, '2026-12-20').state, 'off');
  assert.equal(P.peopleStatus('2026-12-15', 'never', '2026-12-20').state, 'off');
});
