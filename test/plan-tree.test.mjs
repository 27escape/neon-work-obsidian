// Fork (1.13.0): subtasks at any depth: the indent is the link; summaries span and roll up their subtasks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-tickets', ['planTextTasks', 'planSchedule', 'planState', 'planIndex', 'planCounts', 'planRollupState', 'planLeaves', 'planChildrenDone', 'NEON_PLAN']);
P.NEON_PLAN.taskTag = '#task';
const plain = (x) => JSON.parse(JSON.stringify(x));

// three levels: a launch, its build (with two parts of its own) and its tests
const note = [
  '- [ ] Brief agreed [duration:: 2d] 🆔 b #task', // 0
  '- [ ] Launch 🆔 l ⛔ b #task', // 1  a summary: waits for b, so all under it do
  '\t- [ ] Build [duration:: 1d] 🆔 l1 #task', // 2  a summary too
  '\t\t- [ ] Front end [duration:: 3d] 🆔 l1a', // 3
  '\t\t- [ ] Back end [duration:: 2d] [owner:: Sam Taylor]', // 4  plan fields, no tag or id: a subtask
  '\t\t\t- [ ] a plain step', // 5
  '\t- [ ] Test [duration:: 2d] 🆔 l2 ⛔ l1 #task', // 6  waits for the whole Build
  '- [ ] Party 🆔 p ⛔ l #task', // 7  waits for the whole Launch
  '- [ ] Lone checkbox [owner:: Alex Morgan]', // 8  plan fields but under no task: not a task
];

test('the tree: parents, depth, plan-field checkboxes under a task are subtasks, steps stay steps', () => {
  const tasks = P.planTextTasks(note, { path: 'P.md' });
  assert.equal(tasks.length, 7, 'the lone checkbox is not a task');
  const at = (line) => tasks.find((t) => t.line === line);
  assert.deepEqual(plain(tasks.map((t) => [t.line, t.depth])), [[0, 0], [1, 0], [2, 1], [3, 2], [4, 2], [6, 1], [7, 0]]);
  assert.equal(at(4).parent, at(2));
  assert.deepEqual(plain(at(4).steps), { done: 0, total: 1 });
  assert.equal(at(2).steps, null, 'its subtasks are not its steps');
  assert.deepEqual(plain(P.planLeaves(at(1)).map((t) => t.line)), [3, 4, 6]);
});

test('the schedule: a parent’s ⛔ holds its subtasks; waiting for a parent waits for its last subtask; parents span', () => {
  const tasks = P.planTextTasks(note, { path: 'P.md' });
  const s = P.planSchedule(tasks);
  const row = (line) => s.rows.find((r) => r.task.line === line);
  const span = (line) => [row(line).es, row(line).ef];
  assert.deepEqual(span(0), [0, 2]);
  assert.deepEqual(span(3), [2, 5], 'Front end starts after the brief, as its grandparent waits for it');
  assert.deepEqual(span(4), [2, 4]);
  assert.deepEqual(span(2), [2, 5], 'Build spans its parts');
  assert.deepEqual(span(6), [5, 7], 'Test waits for all of Build');
  assert.deepEqual(span(1), [2, 7], 'Launch spans everything under it');
  assert.deepEqual(span(7), [7, 8], 'Party waits for the last task of Launch');
  assert.equal(s.length, 8);
  assert.equal(row(1).crit, true);
  assert.equal(row(4).crit, false); // Back end has a day to spare
});

test('state rolls up; counts leave summaries out; a parent with everything done is offered to tick', () => {
  assert.equal(P.planRollupState(['done', 'ready']), 'doing');
  assert.equal(P.planRollupState(['waiting', 'waiting']), 'waiting');
  assert.equal(P.planRollupState(['ready', 'blocked']), 'blocked');
  assert.equal(P.planRollupState(['done', 'done']), 'done');
  assert.equal(P.planRollupState(['paused', 'paused']), 'paused');
  assert.equal(P.planRollupState(['ready', 'waiting']), 'ready');
  const lines = ['- [ ] Parent 🆔 a #task', '\t- [x] One 🆔 a1 #task', '\t- [/] Two 🆔 a2 #task'];
  const tasks = P.planTextTasks(lines, { path: 'Q.md' });
  const { byId } = P.planIndex(tasks);
  assert.equal(P.planState(tasks[0], byId, '2026-11-16'), 'doing');
  assert.equal(P.planCounts(tasks, '2026-11-16').total, 2);
  const done = P.planTextTasks(['- [ ] Parent 🆔 a #task', '\t- [x] One 🆔 a1 #task'], { path: 'R.md' });
  assert.equal(P.planChildrenDone(done[0]), true);
  assert.equal(P.planState(done[0], P.planIndex(done).byId), 'done');
  const dropped = P.planTextTasks(['- [ ] Parent 🆔 a #task', '\t- [-] Dropped 🆔 a1 #task', '\t- [ ] Open 🆔 a2 #task'], { path: 'S.md' });
  assert.equal(P.planState(dropped[0], P.planIndex(dropped).byId), 'ready', 'a cancelled subtask doesn’t make its parent in progress');
});

const G = load('neon-tickets', ['planTextTasks', 'planGanttText', 'planGanttLayout', 'planGanttLinks', 'planGraphText', 'planSchedule', 'planOpenAt', 'NEON_PLAN']);
G.NEON_PLAN.taskTag = '#task';

test('the Gantt: summaries span their subtasks; folding hides what is under them and the arrows follow', () => {
  const tasks = G.planTextTasks(note, { path: 'P.md' });
  const g = G.planGanttText(tasks, { base: '2026-11-16', today: '2026-11-16' });
  const bar = (line) => g.bars.find((b) => b.task && b.task.line === line);
  assert.equal(bar(1).summary, true);
  assert.deepEqual([bar(1).start, bar(1).end], [bar(3).start, bar(6).end]);
  assert.deepEqual(plain(bar(1).progress), { done: 0, total: 3 });
  assert.ok(g.text.includes('  › Build :'), 'a subtask in the Mermaid text: one › per level');
  assert.ok(g.text.includes('  › › Front end :'));
  const drawn = (x) => x.rows.filter((r) => r.bar && r.bar.task).map((r) => `${'  '.repeat(r.depth || 0)}${r.label}${r.folded ? ' ▸' : ''}`);
  assert.equal(drawn(g).length, 7);
  // fold Build: its two parts go, and Test's arrow (it waits for l1) comes from the folded Build
  const folded = G.planGanttText(tasks, { base: '2026-11-16', today: '2026-11-16', open: (t) => t.id !== 'l1' });
  assert.deepEqual(plain(drawn(folded)), ['Brief agreed', 'Launch', '  Build ▸', '  Test', 'Party']);
  const lay = G.planGanttLayout(folded.rows, { today: '2026-11-16', width: 900 });
  const links = G.planGanttLinks(lay).map((l) => `${l.from.id || l.from.line}>${l.to.id || l.to.line}`);
  assert.deepEqual(plain(links.sort()), ['b>l', 'l1>l2', 'l>p'], 'no arrows for the indent; ⛔ on a parent drawn to the parent');
  // fold Launch: Party's arrow comes from it; nothing under it is drawn
  const top = G.planGanttText(tasks, { base: '2026-11-16', today: '2026-11-16', open: (t) => t.id !== 'l' });
  assert.deepEqual(plain(drawn(top)), ['Brief agreed', 'Launch ▸', 'Party']);
  assert.deepEqual(plain(G.planGanttLinks(G.planGanttLayout(top.rows, { width: 900 })).map((l) => `${l.from.id}>${l.to.id}`).sort()), ['b>l', 'l>p']);
});

test('levels: 1 shows the top only, 2 one level under it, All everything, Fit folds what is finished', () => {
  const t = (depth, extra = {}) => ({ depth, status: 'todo', children: [{ status: 'done' }], ...extra });
  assert.equal(G.planOpenAt(t(0), '1'), false);
  assert.equal(G.planOpenAt(t(0), '2'), true);
  assert.equal(G.planOpenAt(t(1), '2'), false);
  assert.equal(G.planOpenAt(t(5), 'all'), true);
  assert.equal(G.planOpenAt(t(0), 'fit'), false, 'finished: folded');
  const open = { depth: 0, status: 'todo', children: [{ status: 'todo' }] };
  assert.equal(G.planOpenAt(open, 'fit'), true);
  assert.equal(G.planOpenAt({ ...open, depth: 2 }, 'fit'), false, 'not below the third level');
  assert.equal(G.planOpenAt({ ...open, depth: 2 }, 'fit', { late: 'overdue' }), true, 'unless something under it is late');
  // a parent ticked done with a subtask still open: not finished, so Fit keeps it open and the open subtask shows
  assert.equal(G.planOpenAt({ depth: 0, status: 'done', children: [{ status: 'done' }, { status: 'todo' }] }, 'fit'), true);
});

test('the graph: a summary is a box round its subtasks; no arrows for the indent', () => {
  const tasks = G.planTextTasks(note, { path: 'P.md' });
  const { text, nodes } = G.planGraphText(tasks, G.planSchedule(tasks), { phases: false });
  const lines = text.split('\n');
  assert.ok(lines.includes('  subgraph n2["Launch"]'));
  assert.ok(lines.includes('    subgraph n3["Build"]'));
  assert.ok(lines.includes('      n4["Front end"]'));
  assert.ok(lines.includes('  n1 ==> n2') || lines.includes('  n1 --> n2'), 'b → Launch, to its box');
  assert.ok(lines.some((l) => /^  n3 (==>|-->) n6$/.test(l)), 'Build → Test');
  assert.ok(!lines.some((l) => /n2 (==>|-->) n3|n3 (==>|-->) n4/.test(l)));
  assert.equal(nodes.length, 5, 'summaries are boxes, not clickable tasks');
});

const S = load('neon-tickets', ['planTextTasks', 'planSchedule', 'planSequence', 'planSequenceOn', 'planState', 'planIndex', 'NEON_PLAN']);
S.NEON_PLAN.taskTag = '#task';

test('a summary runs for at least its own duration; what waits for it waits for that', () => {
  const tasks = S.planTextTasks(['- [ ] Extract [duration:: 5d] 🆔 x #task', '\t- [ ] Done for all 🆔 x1 #task #milestone', '- [ ] After 🆔 y ⛔ x #task'], { path: 'P.md' });
  const s = S.planSchedule(tasks);
  const row = (id) => s.rows.find((r) => r.task.id === id);
  assert.deepEqual([row('x').es, row('x').ef], [0, 5], 'five days, though its one subtask is a milestone');
  assert.equal(row('y').es, 5);
  assert.equal(row('x').crit, true, 'its own duration sets the end: on the critical path');
});

test('in sequence (plan-order: sequence), a task with no ⛔ follows the one above it at its own level', () => {
  assert.equal(S.planSequenceOn({ 'plan-order': 'sequence' }), true);
  assert.equal(S.planSequenceOn({ 'plan-order': 'parallel' }), false);
  assert.equal(S.planSequenceOn({}), false);
  const lines = ['- [ ] A [duration:: 2d] 🆔 a #task', '- [ ] B [duration:: 3d] 🆔 b #task', '\t- [ ] B1 [duration:: 1d] 🆔 b1 #task', '\t- [ ] B2 [duration:: 1d] 🆔 b2 #task', '- [ ] C [duration:: 1d] 🆔 c ⛔ a #task', '- [ ] D [duration:: 1d] 🆔 d #task'];
  const tasks = S.planSequence(S.planTextTasks(lines, { path: 'Q.md' }));
  const s = S.planSchedule(tasks);
  const es = (id) => s.rows.find((r) => r.task.id === id).es;
  assert.deepEqual(['a', 'b1', 'b2', 'b', 'c', 'd'].map(es), [0, 2, 3, 2, 2, 3], 'B after A (its subtasks too, one after the other); C keeps its own ⛔; D after C');
  assert.equal(S.planState(tasks[1], S.planIndex(tasks).byId), 'waiting', 'B waits for A');
  const plain = S.planSchedule(S.planTextTasks(lines, { path: 'R.md' }));
  assert.equal(plain.rows.find((r) => r.task.id === 'b').es, 0, 'without the property: no order from the note');
});

test('after a milestone, what follows starts the next working day; a chain of milestones shows as a flow', () => {
  const tasks = S.planSequence(S.planTextTasks(['- [ ] Start 🆔 s #task #milestone', '- [ ] Account made 🆔 m #task #milestone', '- [ ] Configure [duration:: 2d] 🆔 c #task', '- [ ] Other 🆔 o ⛔ s #task'], { path: 'M.md' }));
  const s = S.planSchedule(tasks);
  const at = (id) => { const r = s.rows.find((x) => x.task.id === id); return [r.es, r.ef, r.crit]; };
  assert.deepEqual(plain(at('s')), [0, 0, true]);
  assert.deepEqual(plain(at('m')), [1, 1, true], 'the day after Start');
  assert.deepEqual(plain(at('c')), [2, 4, true], 'the day after Account made');
  assert.deepEqual(plain(at('o')).slice(0, 2), [1, 2], 'a ⛔ on a milestone: the day after too');
});

const L = load('neon-tickets', ['planTextTasks', 'planGanttText', 'planGanttLayout', 'planGanttLinks', 'NEON_PLAN']);
L.NEON_PLAN.taskTag = '#task';

test('arrows from a milestone to the next day never loop back, however narrow the days', () => {
  const tasks = L.planTextTasks(['- [ ] Agree the scope 🆔 m #task #milestone', '- [ ] Gather prices [duration:: 1d] 🆔 g ⛔ m #task', '- [ ] Select provider 🆔 s ⛔ g #task #milestone', '- [ ] Set up the server [duration:: 3d] 🆔 b ⛔ s #task', '- [ ] Far off, so the days are narrow 🆔 f 🛫 2027-04-01 📅 2027-04-02 #task'], { path: 'P.md' });
  const g = L.planGanttText(tasks, { base: '2026-12-14', today: '2026-12-14' });
  for (const width of [700, 900, 1400]) {
    const lay = L.planGanttLayout(g.rows, { width, today: '2026-12-14', minDay: 4 });
    for (const l of L.planGanttLinks(lay)) {
      const xs = [...l.d.matchAll(/[MH](-?[\d.]+)/g)].map((m) => Number(m[1]));
      for (let i = 1; i < xs.length; i++) assert.ok(xs[i] >= xs[i - 1] - 0.01, `${l.from.id} → ${l.to.id} at width ${width} goes back: ${l.d}`);
    }
  }
});

test('the Gantt draws the phase headings’ bands before the arrows, so arrows show across them', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../src/shared/plan-draw.js', import.meta.url), 'utf8');
  const band = src.indexOf("cls: 'np-g-section'");
  const arrows = src.indexOf('const arrows = links ? planGanttLinks(lay) : []');
  assert.ok(band > 0 && arrows > 0 && band < arrows);
});
