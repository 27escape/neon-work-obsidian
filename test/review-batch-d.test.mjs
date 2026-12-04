// Code review batch D (1.11.2): moved tasks keep their steps (R4.1), recurring tasks through the Tasks plugin (R4.2),
// ✅ before a block id (R4.3), a workday left running (R4.4), a lag before a task
// explained (R4.6), time off by first name only when it is unique (R4.7).
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-tickets', ['planTask', 'planEditFile', 'planSetBox', 'planSetSign', 'planCompleteRecurring', 'planProblems', 'planLeaveFor', 'planLeaveParse', 'beforeBlockId', 'tasksCompleteRecurring', 'NEON_PLAN']);
P.NEON_PLAN.taskTag = '#task';
const form = (f) => ({ desc: '', id: null, deps: [], tag: '#task', ...f });

test('R4.1: a task moved to another phase takes its steps and notes with it', () => {
  const note = ['## 1. Scope', '- [ ] A 🆔 a #task', '- [ ] B 🆔 b #task', '\t- [ ] step one', '\t- [x] step two', '\t\tnote on two', '', '## 2. Build', '- [ ] C 🆔 c #task', ''].join('\n');
  const b = P.planTask(note.split('\n')[2], { line: 2, phase: '1. Scope' });
  const r = P.planEditFile(note, { main: { task: b, form: form({ desc: 'B', id: 'b' }), phase: '2. Build' } }, '2026-12-04');
  assert.equal(r.text, ['## 1. Scope', '- [ ] A 🆔 a #task', '', '## 2. Build', '- [ ] C 🆔 c #task', '- [ ] B 🆔 b #task', '\t- [ ] step one', '\t- [x] step two', '\t\tnote on two', ''].join('\n'));
  assert.equal(r.line, 5);
  // an indented task (inside a list) lands at the phase's indent, its steps one level under it
  const nested = ['## 1. Scope', '- Group', '\t- [ ] D 🆔 d #task', '\t\t- [ ] step', '## 2. Build', ''].join('\n');
  const d = P.planTask(nested.split('\n')[2], { line: 2, phase: '1. Scope' });
  const r2 = P.planEditFile(nested, { main: { task: d, form: form({ desc: 'D', id: 'd' }), phase: '2. Build' } }, 'x');
  assert.ok(r2.text.includes('## 2. Build\n\n- [ ] D 🆔 d #task\n\t- [ ] step'), r2.text);
  // CRLF notes keep their line breaks
  const crlf = P.planEditFile(note.replace(/\n/g, '\r\n'), { main: { task: b, form: form({ desc: 'B', id: 'b' }), phase: '2. Build' } }, 'x');
  assert.ok(!/[^\r]\n/.test(crlf.text));
});

test('R4.3: ✅ and other fields go before a block id at the end of the line', () => {
  assert.equal(P.beforeBlockId('- [x] Call Sam ^abc1', '✅ 2026-12-04'), '- [x] Call Sam ✅ 2026-12-04 ^abc1');
  assert.equal(P.beforeBlockId('- [x] Call Sam', '✅ 2026-12-04'), '- [x] Call Sam ✅ 2026-12-04');
  assert.equal(P.beforeBlockId('text ^id', ''), 'text ^id');
  const t = P.planTask('- [ ] Ship it 🆔 s #task ^ship');
  assert.equal(P.planSetBox('- [ ] Ship it 🆔 s #task ^ship', t, 'x', '2026-12-04').text, '- [x] Ship it 🆔 s #task ✅ 2026-12-04 ^ship');
  assert.equal(P.planSetSign('Ship it #task ^ship', '📅', '2026-12-10'), 'Ship it 📅 2026-12-10 #task ^ship');
});

const tasksApp = (out) => ({ plugins: { plugins: { 'obsidian-tasks-plugin': { apiV1: { executeToggleTaskDoneCommand: (line) => out(line) } } } } });
const RECUR = '- [ ] Timesheet 🔁 every week 📅 2026-12-04';
const NEXT = ['- [ ] Timesheet 🔁 every week 📅 2026-12-11', '- [x] Timesheet 🔁 every week 📅 2026-12-04 ✅ 2026-12-04'];

test('R4.2: a recurring task is completed by the Tasks plugin, which adds the next one', () => {
  const app = tasksApp(() => NEXT.join('\n'));
  assert.deepEqual([...P.tasksCompleteRecurring(app, RECUR, 'Todo.md')], NEXT);
  assert.equal(P.tasksCompleteRecurring(app, '- [ ] Plain task', 'Todo.md'), null, 'only recurring tasks');
  assert.equal(P.tasksCompleteRecurring({ plugins: { plugins: {} } }, RECUR, 'Todo.md'), null, 'Tasks plugin off');
  assert.equal(P.tasksCompleteRecurring(tasksApp((l) => l), RECUR, 'Todo.md'), null, 'plugin left it as it was');
  // Planning: the done line is the one the plan follows afterwards
  const t = P.planTask(RECUR, { line: 1 });
  const r = P.planCompleteRecurring(`# Plan\n${RECUR}\nafter`, t, () => NEXT);
  assert.equal(r.text, `# Plan\n${NEXT.join('\n')}\nafter`);
  assert.equal(r.line, 2);
  assert.equal(r.box, 'x');
  assert.equal(P.planCompleteRecurring('- [ ] Plain', P.planTask('- [ ] Plain', { line: 0 }), () => NEXT), null);
});

test('R4.2 / R4.3: the Tasks card completes through the Tasks plugin, else ticks before a block id and says so', async () => {
  const { NeonTasks } = load('neon-tasks', ['NeonTasks']);
  const run = async (line, app) => {
    const files = new Map([['Todo.md', `# Todo\n${line}\n`]]);
    const self = {
      app: { ...app, workspace: { getLeavesOfType: () => [] }, vault: { process: async (f, fn) => files.set(f.path, fn(files.get(f.path))) } },
      settings: { stampDone: true },
      logDone() {},
    };
    const ok = await NeonTasks.prototype.completeTask.call(self, { file: { path: 'Todo.md' }, line: 1, raw: line.replace(/^- \[ \] /, ''), display: 'x' });
    return { ok, text: files.get('Todo.md') };
  };
  const a = await run(RECUR, tasksApp(() => NEXT.join('\n')));
  assert.equal(a.text, `# Todo\n${NEXT.join('\n')}\n`);
  const b = await run('- [ ] Call Sam ^abc1', { plugins: { plugins: {} } });
  assert.equal(b.text, '# Todo\n- [x] Call Sam ✅ 2026-01-01 ^abc1\n'); // the test clock says 2026-01-01
  const c = await run(RECUR, { plugins: { plugins: {} } });
  assert.ok(c.ok && c.text.includes('- [x] Timesheet 🔁'), 'without Tasks it is still ticked');
});

test('R4.4: a workday left running before yesterday ends at its last activity', () => {
  const { NeonTime } = load('neon-time', ['NeonTime']);
  const day = (start, last, extra = {}) => ({ entries: [], done: [], work: { start, breaks: [], end: null, last, ...extra } });
  const self = { settings: { workIdleH: 3 }, days: { '2025-12-20': day(1000, 5000), '2025-12-21': day(1000, 6000, { breaks: [[6000, null]] }), '2025-12-31': day(Date.now() - 1000, Date.now()) }, changed() {} };
  Object.assign(self, { workOf: NeonTime.prototype.workOf, workState: NeonTime.prototype.workState, workEnd: NeonTime.prototype.workEnd });
  NeonTime.prototype.workIdleCheck.call(self);
  assert.equal(self.days['2025-12-20'].work.end, 5000);
  assert.equal(self.days['2025-12-21'].work.end, 6000, 'a paused day too');
  assert.deepEqual(JSON.parse(JSON.stringify(self.days['2025-12-21'].work.breaks)), [[6000, 6000]]);
  assert.equal(self.days['2025-12-31'].work.end, null, 'yesterday, still active: left alone');
});

test('R4.6: "a-2d" (a lag before a task) is explained, not just reported as a missing id', () => {
  const tasks = ['- [ ] A 🆔 a #task', '- [ ] X 🆔 x [starts-with:: a-2d] #task'].map((l) => P.planTask(l));
  const [p] = P.planProblems(tasks);
  assert.equal(p.kind, 'missing');
  assert.match(p.text, /lag before another task \(a-2d\) isn't supported/);
});

test('R4.7: time off by first name only when one person listed has it', () => {
  const two = P.planLeaveParse('- [[@Sam Taylor]] 2026-12-24\n- [[@Sam Jones]] 2026-12-28');
  assert.equal(P.planLeaveFor(two, { key: 'sam' }), null, 'two Sams: nobody’s');
  assert.ok(P.planLeaveFor(two, { key: 'sam taylor' }).dates.has('2026-12-24'), 'the full name still matches');
  const one = P.planLeaveParse('- [[@Sam Taylor]] 2026-12-24');
  assert.ok(P.planLeaveFor(one, { key: 'sam' }).dates.has('2026-12-24'));
});
