// 1.7: capture shortcuts — /target, due:, start: and @name in Quick capture and the Todo box.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const C = load('neon-tasks', ['captureDate', 'captureTarget', 'capturePerson', 'captureParse', 'captureTaskText', 'captureShowDate']);
const today = '2026-11-30'; // a Monday
const people = [
  { base: '@Sam Taylor', name: 'Sam Taylor', aliases: ['Sammy'] },
  { base: '@Alex Green', name: 'Alex Green', aliases: [] },
  { base: '@Alexis Ray', name: 'Alexis Ray', aliases: [] },
];
const targets = [
  { id: 'inbox', label: 'Inbox note', short: 'Inbox' },
  { id: 'task', label: 'Todo task', short: 'Todo' },
  { id: 'ticket', label: 'Project', short: 'Project' },
  { id: 'time', label: 'Time entry', short: 'Time' },
  { id: 'pin', label: 'Pin board', short: 'Pin' },
];

test('date words', () => {
  assert.equal(C.captureDate('today', today), '2026-11-30');
  assert.equal(C.captureDate('tom', today), '2026-12-01');
  assert.equal(C.captureDate('fri', today), '2026-12-04');
  assert.equal(C.captureDate('Friday', today), '2026-12-04');
  assert.equal(C.captureDate('thurs', today), '2026-12-03');
  assert.equal(C.captureDate('mon', today), '2026-12-07', 'a weekday is the next one, never today');
  assert.equal(C.captureDate('next-week', today), '2026-12-07');
  assert.equal(C.captureDate('eow', today), '2026-12-04');
  assert.equal(C.captureDate('eom', today), '2026-11-30');
  assert.equal(C.captureDate('+3d', today), '2026-12-03');
  assert.equal(C.captureDate('2w', today), '2026-12-14');
  assert.equal(C.captureDate('2026-12-24', today), '2026-12-24');
  assert.equal(C.captureDate('4/12', today), '2026-12-04', 'day first');
  assert.equal(C.captureDate('4/1', today), '2027-01-04', 'a day already gone is next year’s');
  assert.equal(C.captureDate('4/12/27', today), '2027-12-04');
  assert.equal(C.captureDate('4dec', today), '2026-12-04');
  assert.equal(C.captureDate('31-feb', today), null);
  assert.equal(C.captureDate('frday', today), null);
  assert.equal(C.captureDate('ma', today), null);
});

test('/target at the start picks where it goes', () => {
  assert.deepEqual({ ...C.captureTarget('/todo ring Sam', targets) }, { id: 'task', rest: 'ring Sam', word: 'todo' });
  assert.equal(C.captureTarget('/proj Website refresh', targets).id, 'ticket');
  assert.equal(C.captureTarget('/note an idea', targets).id, 'inbox');
  assert.equal(C.captureTarget('/time', targets).id, 'time');
  assert.equal(C.captureTarget('/zzz x', targets).id, null);
  assert.equal(C.captureTarget('/zzz x', targets).word, 'zzz');
  assert.equal(C.captureTarget('ring Sam /todo', targets).id, null, 'only at the start');
  assert.equal(C.captureTarget('/todo', [{ id: 'inbox', label: 'Inbox note' }]).id, null, 'a module that is off');
});

test('@name: full name, alias, or the only one it starts', () => {
  assert.equal(C.capturePerson('Sam', people).base, '@Sam Taylor');
  assert.equal(C.capturePerson('sam_taylor', people).base, '@Sam Taylor');
  assert.equal(C.capturePerson('sammy', people).base, '@Sam Taylor');
  assert.equal(C.capturePerson('alex', people), null, 'Alex Green and Alexis Ray');
  assert.equal(C.capturePerson('alex-green', people).base, '@Alex Green');
  assert.equal(C.capturePerson('Jo', people), null);
});

test('task text: fields for the Tasks plugin; links, code and e-mail addresses left alone', () => {
  const p = C.captureParse('Ring @sam about [[Q4 plan]] due:fri start:tom', { today, people });
  assert.equal(p.text, 'Ring sam about [[Q4 plan]]', 'mid-sentence: the name stays');
  assert.equal(C.captureTaskText(p), 'Ring sam about [[Q4 plan]] [owner:: [[@Sam Taylor]]] 🛫 2026-12-01 📅 2026-12-04');
  const t = C.captureParse('Draft the Q4 plan @sam @alex-green due:fri', { today, people });
  assert.equal(C.captureTaskText(t), 'Draft the Q4 plan [owner:: [[@Sam Taylor]], [[@Alex Green]]] 📅 2026-12-04', 'at the end: taken out');
  assert.equal(C.captureParse('see https://x.y/@sam due:tom', { today, people }).text, 'see https://x.y/@sam');
  const q = C.captureParse('Mail kevin@x.com @Jo `due:never` due:frday', { today, people });
  assert.equal(C.captureTaskText(q), 'Mail kevin@x.com Jo `due:never` due:frday [owner:: Jo]');
  assert.deepEqual([...q.bad], ['due:frday']);
  assert.equal(C.captureTaskText(C.captureParse('plain task', { today, people })), 'plain task');
  assert.equal(C.captureTaskText(C.captureParse('already 📅 2026-12-01 due:fri', { today, people })), 'already 📅 2026-12-01', 'a typed date wins');
  assert.equal(C.captureShowDate('2026-12-04'), 'Fri 4 Dec');
});
