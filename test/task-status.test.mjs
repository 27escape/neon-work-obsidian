// 2.0: the Tasks and Todo cards list every open status, not only [ ] and [/]: [>] rescheduled, [<] scheduled,
// [!] important, [?] question; paused [~], cancelled [-] and done stay off (Kevin, 16 Dec).
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const T = load('neon-tasks', ['taskBoxOpen', 'taskBoxName', 'TASK_LINE_RE', 'OPEN_BOX_RE']);

test('open boxes: todo, in progress and the open custom statuses; not paused, cancelled or done', () => {
  for (const c of [' ', '/', '>', '<', '!', '?']) assert.equal(T.taskBoxOpen(c), true, `[${c}]`);
  for (const c of ['~', '-', 'x', 'X', 'n', 'i', undefined]) assert.equal(T.taskBoxOpen(c), false, `[${c}]`);
});

test('task lines with an open box are read, others not; ticking replaces any open box', () => {
  assert.equal('- [>] call Sam'.match(T.TASK_LINE_RE)[1], 'call Sam');
  assert.equal('  * [?] which supplier'.match(T.TASK_LINE_RE)[1], 'which supplier');
  assert.equal('- [~] maybe never'.match(T.TASK_LINE_RE), null);
  assert.equal('- [-] dropped'.match(T.TASK_LINE_RE), null);
  assert.equal('- [x] done'.match(T.TASK_LINE_RE), null);
  assert.equal('- [<] book room'.replace(T.OPEN_BOX_RE, '[x]'), '- [x] book room');
});

test('each open status has a name for its tip; plain todo has none', () => {
  assert.equal(T.taskBoxName('/'), 'In progress');
  assert.equal(T.taskBoxName('>'), 'Rescheduled');
  assert.equal(T.taskBoxName('<'), 'Scheduled');
  assert.equal(T.taskBoxName('!'), 'Important');
  assert.equal(T.taskBoxName('?'), 'Question');
  assert.equal(T.taskBoxName(' '), '');
});
