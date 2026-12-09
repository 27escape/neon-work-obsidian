// Fork (1.13.0): the project's status decides what Planning forecasts and marks late, and how the timeline shows it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-tickets', ['planTask', 'planGanttText', 'projectKind', 'projectStage', 'planStageText', 'projectTimelineRows', 'NEON_PROJECTS']);
const T = (line) => P.planTask(line);
const proj = (statusRaw) => ({ statusRaw, status: P.projectKind(statusRaw) });

test('project status words: the settings’ values and the common words all land in a stage', () => {
  const stage = (v) => P.projectStage(proj(v));
  // the values Kevin uses: init, created, draft, inprogress, paused, waiting, done
  assert.deepEqual(['init', 'created', 'draft', '', 'inprogress', 'paused', 'waiting', 'done'].map(stage), ['notStarted', 'notStarted', 'notStarted', 'notStarted', 'active', 'hold', 'hold', 'done']);
  assert.equal(stage('blocked'), 'blocked', 'an on-hold value spelt blocked is shown blocked');
  assert.equal(stage('completed'), 'done');
  assert.equal(stage('cancelled'), 'cancelled');
  assert.equal(stage('Canceled'), 'cancelled');
  assert.equal(P.projectStage(null), 'active', 'a plan in a note that isn’t a project');
});

test('on hold: nothing forecast, only what is overdue; closed: nothing late; not started: no late starts', () => {
  const today = '2026-11-16';
  const tasks = () => [T('- [ ] A [duration:: 5d] 🆔 a 📅 2026-11-18 #task'), T('- [ ] B [duration:: 1d] 🆔 b 📅 2026-11-10 🛫 2026-11-02 #task')];
  const run = (stage) => P.planGanttText(tasks(), { base: '2026-11-02', today, due: '2026-11-17', stage });
  const lates = (g) => JSON.parse(JSON.stringify(g.bars.filter((b) => b.task).map((b) => [b.task.id, b.late, b.lateStart])));
  const active = run('active');
  assert.deepEqual(lates(active), [['a', 'forecast', false], ['b', 'overdue', true]]);
  assert.ok(active.late > 0 && active.text.includes('Forecast finish'));
  const held = run('hold');
  assert.deepEqual(lates(held), [['a', null, false], ['b', 'overdue', false]], 'overdue is a fact; will be late is a forecast');
  assert.equal(held.late, 0);
  assert.ok(!held.text.includes('Forecast finish') && held.text.includes('Due 17 Nov'));
  assert.deepEqual(lates(run('blocked')), lates(held));
  assert.deepEqual(lates(run('done')), [['a', null, false], ['b', null, false]]);
  assert.equal(run('cancelled').late, 0);
  assert.deepEqual(lates(run('notStarted')), [['a', 'forecast', false], ['b', 'overdue', false]]);
});

test('the summary says why there is no forecast', () => {
  const tasks = [T('- [ ] A #task'), T('- [x] B #task'), T('- [~] C #task')];
  assert.equal(P.planStageText('hold', proj('paused'), tasks), 'paused: no forecast while the project waits');
  assert.equal(P.planStageText('done', proj('done'), tasks), 'done with 1 task still open');
  assert.equal(P.planStageText('cancelled', proj('cancelled'), [T('- [x] B #task')]), 'cancelled');
  assert.equal(P.planStageText('active', proj('inprogress'), tasks), null);
});

test('the Projects timeline shows the status: blocked orange, on hold grey (past due only), cancelled an outline', () => {
  const m = (d) => ({ format: () => d });
  const f = (path) => ({ path, basename: path });
  const p = (title, statusRaw, extra = {}) => ({ title, file: f(title), customer: 'Contoso', statusRaw, status: P.projectKind(statusRaw), bucket: 'later', startedOn: m('2026-11-02'), due: m('2026-12-04'), ...extra });
  const items = [p('Held', 'paused'), p('Stuck', 'blocked'), p('Dropped', 'cancelled', { bucket: 'done', completed: m('2026-11-20') }), p('Late and held', 'waiting', { bucket: 'overdue', due: m('2026-11-10') })];
  const sums = new Map(items.map((t) => [t.file.path, { total: 3, overdue: 0, week: 0, blocked: 0, end: '2026-12-20', late: 0 }]));
  const rows = P.projectTimelineRows(items, sums, null).filter((r) => r.bar);
  assert.deepEqual(JSON.parse(JSON.stringify(rows.map((r) => [r.label, r.bar.kind, r.bar.late]).sort())), [['Dropped', 'cancelled', null], ['Held', 'paused', null], ['Late and held', 'paused', 'overdue'], ['Stuck', 'blocked', null]]);
});
