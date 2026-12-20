// 1.15.1: the Tasks card merged with Next 7 days — a 7 days / All switch, the Calendar's markers in both views.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const T = load('neon-tasks', ['tasksCardPrefs', 'tasksAllItems', 'tasksEntriesFrom', 'calTaskMark', 'calNextGroups', 'calFilter', 'planTask']);
const plain = (x) => JSON.parse(JSON.stringify(x));
const TODAY = '2026-12-11';
const file = (path) => ({ path, basename: path.replace(/^.*\//, '').replace(/\.md$/, '') });
const row = (raw, o = {}) => ({ file: file(o.path || 'Notes/Globex call.md'), line: o.line || 3, raw, display: raw.replace(/#task\s*/, '').replace(/\s*[🛫⏳📅]\s*\d{4}-\d{2}-\d{2}/gu, '').trim(), box: o.box || ' ', group: o.group || 'later', project: !!o.project, quick: !!o.quick });

test('the card’s choices: 7 days first, all tasks, done hidden; rubbish ignored', () => {
  assert.deepEqual(plain(T.tasksCardPrefs(null)), { view: '7', which: 'all', done: false });
  assert.deepEqual(plain(T.tasksCardPrefs({ view: 'all', which: 'projects', done: true })), { view: 'all', which: 'projects', done: true });
  assert.deepEqual(plain(T.tasksCardPrefs({ view: 'month', which: 'nonsense' })), { view: '7', which: 'all', done: false });
});

test('All: every open task with one marker — due first, then scheduled, then start, a dot with no date', () => {
  const tasks = [
    row('#task Send the Globex quote 🛫 2026-12-08 📅 2026-12-15', { line: 1 }),
    row('#task Book the Contoso room ⏳ 2026-12-14', { line: 2 }),
    row('#task Read the Acme Widgets brief', { line: 3 }),
    row('#task In Todo 📅 2026-12-20', { line: 4, quick: true }),
  ];
  const items = plain(T.tasksAllItems(tasks, null, TODAY));
  assert.deepEqual(items.map((t) => [t.line, t.mark.mark, t.mark.late]), [[1, 'due', 'start'], [2, 'scheduled', null], [3, 'none', null]], 'its start has passed: an amber ring, on the due marker; Todo’s tasks have their own card');
  assert.equal(items[0].mark.kind, 'ready');
});

test('All: a project task takes its state and project from the Calendar data; the filter keeps projects or the rest', () => {
  const tasks = [row('#task Survey the Office Move site 📅 2026-12-09', { path: 'Contoso/Office Move.md', line: 7, project: true }), row('#task Call Priya', { line: 2 })];
  const info = new Map([['Contoso/Office Move.md:7', { kind: 'waiting', project: 'Office Move', scope: { kind: 'note', path: 'Contoso/Office Move.md' } }]]);
  const items = plain(T.tasksAllItems(tasks, info, TODAY));
  assert.deepEqual([items[0].mark.kind, items[0].mark.late, items[0].projectName], ['waiting', 'overdue', 'Office Move']);
  assert.deepEqual(plain(T.tasksAllItems(tasks, info, TODAY, 'projects')).map((t) => t.line), [7]);
  assert.deepEqual(plain(T.tasksAllItems(tasks, info, TODAY, 'other')).map((t) => t.line), [2]);
  assert.equal(plain(T.tasksAllItems(tasks, null, TODAY))[1].mark.kind, 'ready', 'outside projects: from the checkbox');
  assert.equal(plain(T.tasksAllItems([row('#task Working on it', { box: '/' })], null, TODAY))[0].mark.kind, 'doing');
});

test('7 days without the Projects module: the open tasks’ own dates, grouped as Next 7 days was', () => {
  const tasks = [row('#task Globex follow-up 📅 2026-12-03', { line: 1 }), row('#task Draft the agenda 🛫 2026-12-14 📅 2026-12-16', { line: 2 }), row('#task Far off 📅 2027-01-20', { line: 3 })];
  const entries = T.tasksEntriesFrom(tasks, TODAY);
  const g = plain(T.calNextGroups(T.calFilter(entries, {}), TODAY, 7));
  assert.deepEqual(g.map((x) => [x.label, x.entries.map((e) => e.mark)]), [['Overdue', ['due']], ['Mon 14 Dec', ['start']], ['Wed 16 Dec', ['due']]]);
  assert.equal(g[0].entries[0].raw, '#task Globex follow-up 📅 2026-12-03', 'the line itself, for the tick box and pencil');
});

test('a paused task has no marker in either view', () => {
  assert.equal(T.calTaskMark(T.planTask('- [~] #task Maybe later 📅 2026-12-20'), 'paused', TODAY), null);
});

test('20 Dec: a paused or closed project’s open tasks stay off the card; the quiet line counts them', () => {
  const Q = load('neon-tasks', ['tasksAllItems', 'tasksQuiet']);
  const tasks = [
    row('#task Pack the Contoso crates', { path: 'Contoso/Office Move.md', line: 4, project: true }),
    row('#task Old Globex follow-up', { path: 'Globex/Done project.md', line: 9, project: true }),
    row('#task Chase Acme Widgets', { path: 'Acme/Blocked project.md', line: 2, project: true }),
    row('#task Call Priya', { line: 1 }),
  ];
  const quiet = new Map([['Contoso/Office Move.md', 'paused'], ['Globex/Done project.md', 'completed']]);
  assert.deepEqual(plain(Q.tasksAllItems(tasks, null, TODAY, 'all', quiet)).map((t) => t.line), [2, 1], 'blocked projects and other tasks stay');
  assert.deepEqual(plain(Q.tasksQuiet(tasks, quiet)), { n: 2, text: '2 tasks in paused or closed projects' });
  assert.equal(Q.tasksQuiet(tasks.slice(0, 1), quiet).text, '1 task in paused or closed projects');
  assert.equal(Q.tasksQuiet(tasks, quiet, 'other').n, 0, 'nothing to say when only tasks outside projects are shown');
  assert.equal(Q.tasksQuiet(tasks, null).n, 0, 'without the Projects module nothing is left out');
  assert.equal(plain(Q.tasksAllItems(tasks, null, TODAY, 'all', null)).length, 4);
});
