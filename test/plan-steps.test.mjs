// Fork: a task's steps (the checkboxes under it); a task inside a task is its subtask (1.13.0), not a step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-tickets', ['planTask', 'planListTree', 'planStepState', 'planAddSteps', 'planStepsDone', 'planProblems', 'planTextTasks', 'planLineMarks', 'NEON_PLAN']);
P.NEON_PLAN.taskTag = '#task';
const plain = (x) => JSON.parse(JSON.stringify(x));

const note = [
  '## 1. Scope', // 0
  '- [ ] Outline scope 🆔 p-1 #task', // 1
  '\t- [x] Decide the users', // 2
  '\t\t- [?] three users', // 3  a note under a step: not counted
  '\t- ( ) Decide the duration', // 4
  '\t- (x) Agree success', // 5
  '\t- [-] Dropped idea', // 6  cancelled: not counted
  '\t- (-) Another dropped one', // 7
  '\t- [ ] Write the tasks 🆔 p-9 #task', // 8  a subtask (1.13.0): not a step
  '- [ ] Budget 🆔 p-2 ⛔ p-1 #task', // 9
  '\t- [x] Ask Steve', // 10
  '\t- (x) Ask Priya', // 11
  'Some text', // 12
  '- [x] Done already 🆔 p-3 #task', // 13
  '\t- [x] the only step', // 14
];

test('steps: the checkboxes directly under a task; cancelled and notes left out', () => {
  assert.equal(P.planStepState('\t- ( ) x'), 'open');
  assert.equal(P.planStepState('- (x) x'), 'done');
  assert.equal(P.planStepState('- [/] x'), 'open');
  assert.equal(P.planStepState('- [-] x'), null);
  assert.equal(P.planStepState('- (-) x'), null);
  assert.equal(P.planStepState('- [?] x'), null);
  assert.equal(P.planStepState('- plain item'), null);
  const tasks = P.planTextTasks(note, { path: 'P.md' });
  const by = (id) => tasks.find((t) => t.id === id);
  assert.deepEqual(plain(by('p-1').steps), { done: 2, total: 3 }); // decide users ✓, duration, success ✓ (the subtask isn't a step)
  assert.deepEqual(plain(by('p-2').steps), { done: 2, total: 2 });
  assert.equal(P.planStepsDone(by('p-2')), true); // every step done, the task still open: offer to tick it
  assert.equal(P.planStepsDone(by('p-3')), false); // already done
  assert.equal(P.planStepsDone(by('p-1')), false);
});

test('a task inside a task is its subtask, not a problem; a parent ticked with subtasks open is', () => {
  const tasks = P.planTextTasks(note, { path: 'P.md' });
  const inner = tasks.find((t) => t.id === 'p-9');
  assert.equal(inner.nestedIn, 1);
  assert.equal(inner.parent.id, 'p-1');
  assert.equal(inner.depth, 1);
  assert.deepEqual(plain(tasks.find((t) => t.id === 'p-1').children.map((c) => c.id)), ['p-9']);
  assert.equal(P.planProblems(tasks).length, 0);
  const ticked = ['- [x] Outline scope 🆔 p-1 #task', '\t- [ ] Write the tasks 🆔 p-9 #task'];
  const probs = P.planProblems(P.planTextTasks(ticked, { path: 'Q.md' }));
  assert.equal(probs.length, 1);
  assert.equal(probs[0].kind, 'subtasks');
  assert.match(probs[0].text, /^p-1 is ticked, but 1 of its subtasks is still open/);
  const m = P.planLineMarks(ticked[0], probs);
  assert.equal(ticked[0].slice(m[0].from, m[0].to), '#task');
  assert.equal(P.planListTree(note).get(10), 9); // a new top-level item starts its own list
  assert.equal(P.planListTree(note).get(14), 13); // after a paragraph, a new list
});
