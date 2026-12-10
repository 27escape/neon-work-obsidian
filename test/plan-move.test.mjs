// Fork (1.14.0): the task editor's Parent field: a task moves under another with everything under it, or back out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-tickets', ['planTextTasks', 'planEditFile', 'planChildIndent', 'NEON_PLAN']);
P.NEON_PLAN.taskTag = '#task';
const note = [
  '## Build', // 0
  '- [ ] Network 🆔 n #task', // 1
  '\t- [ ] Order switches 🆔 n1 #task', // 2
  '- [ ] Cable the desks 🆔 c #task', // 3
  '\t- [ ] floor boxes first', // 4  a step: moves with it
  '- [ ] Furniture 🆔 f #task', // 5
  '## Move', // 6
  '- [ ] Pack 🆔 p #task', // 7
].join('\n');
const tasks = () => P.planTextTasks(note.split('\n'), { path: 'P.md' });
const by = (ts, id) => ts.find((t) => t.id === id);
const keep = (t) => ({ desc: t.raw.replace(/ 🆔.*$/, ''), box: t.box, days: null, id: t.id, deps: [], marks: [] });

test('under another task: at the end of its block, one level in, with its steps', () => {
  const ts = tasks();
  const c = by(ts, 'c');
  const r = P.planEditFile(note, { main: { task: c, form: keep(c), phase: 'Build', parent: by(ts, 'n') } }, '2026-12-10');
  assert.deepEqual(r.text.split('\n').slice(1, 6), ['- [ ] Network 🆔 n #task', '\t- [ ] Order switches 🆔 n1 #task', '\t- [ ] Cable the desks 🆔 c #task', '\t\t- [ ] floor boxes first', '- [ ] Furniture 🆔 f #task']);
  assert.equal(r.line, 3);
  const again = P.planTextTasks(r.text.split('\n'), { path: 'P.md' });
  assert.equal(by(again, 'c').parent.id, 'n');
});

test('back out to a task of its own: the top level of its phase', () => {
  const ts = tasks();
  const n1 = by(ts, 'n1');
  const r = P.planEditFile(note, { main: { task: n1, form: keep(n1), phase: 'Build', parent: null } }, '2026-12-10');
  const lines = r.text.split('\n');
  assert.equal(lines[r.line], '- [ ] Order switches 🆔 n1 #task');
  assert.equal(by(P.planTextTasks(lines, { path: 'P.md' }), 'n1').parent, null);
});

test('under a task in another phase, and never under itself or what is under it', () => {
  const ts = tasks();
  const n = by(ts, 'n');
  const r = P.planEditFile(note, { main: { task: n, form: keep(n), phase: 'Move', parent: by(ts, 'p') } }, '2026-12-10');
  assert.deepEqual(r.text.split('\n').slice(-3), ['- [ ] Pack 🆔 p #task', '\t- [ ] Network 🆔 n #task', '\t\t- [ ] Order switches 🆔 n1 #task']);
  const self = P.planEditFile(note, { main: { task: n, form: keep(n), phase: 'Build', parent: by(ts, 'n1') } }, '2026-12-10');
  assert.equal(self.text, note, 'under its own subtask: nothing moves');
});

test('a new subtask goes at the end of its parent’s block; the note’s own indent is kept', () => {
  const ts = tasks();
  const r = P.planEditFile(note, { main: { task: null, form: { desc: 'Test the links', box: ' ', days: null, id: 'n2', deps: [], marks: [] }, phase: 'Build', parent: by(ts, 'n') } }, '2026-12-10');
  const lines = r.text.split('\n');
  assert.equal(r.line, 3);
  assert.match(lines[3], /^\t- \[ \] Test the links/);
  assert.equal(P.planChildIndent(['- [ ] a', '    - [ ] b'], 0), '    ', 'a note indented with spaces: spaces');
  assert.equal(P.planChildIndent(['- [ ] a'], 0), '\t');
});
