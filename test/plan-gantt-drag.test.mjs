// Fork: editing on the Gantt (drag lengths and starts, Alt-drag links) and the dependency arrows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-tickets', ['planTask', 'planGanttText', 'planGanttLayout', 'planGanttLinks', 'planEarliest', 'planBarDays', 'planDropDay', 'PlanView', 'planEditLine']);
const T = (l, at = {}) => P.planTask(l, at);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('drag: lengths in working days, landing days, the earliest start', () => {
  assert.equal(P.planDropDay('2026-11-21'), '2026-11-23'); // Saturday → Monday
  assert.equal(P.planBarDays('2026-11-16', '2026-11-20'), 5);
  assert.equal(P.planBarDays('2026-11-16', '2026-11-23'), 6); // over a weekend
  assert.equal(P.planBarDays('2026-11-16', '2026-11-10'), 1); // never under a day
  const a = T('- [ ] A [duration:: 2d] 🆔 a');
  const b = T('- [ ] B 🆔 b ⛔ a');
  const g = P.planGanttText([a, b], { base: '2026-11-16', today: '2026-11-16' });
  assert.equal(P.planEarliest(b, g.bars, '2026-11-16'), '2026-11-18'); // after A's two days
  assert.equal(P.planEarliest(a, g.bars, '2026-11-17'), '2026-11-17'); // not started: not before today
});

test('arrows: from the end of the task waited for to the start of the one waiting', () => {
  const tasks = [T('- [ ] A [duration:: 2d] 🆔 a'), T('- [ ] B [duration:: 1d] 🆔 b ⛔ a'), T('- [ ] C 🆔 c ⛔ zz')];
  const g = P.planGanttText(tasks, { base: '2026-11-16', today: '2026-11-16' });
  const lay = P.planGanttLayout(g.rows, { today: '2026-11-16', width: 900, labelW: 300 });
  const links = P.planGanttLinks(lay);
  assert.equal(links.length, 1); // zz isn't drawn: no arrow
  assert.equal(links[0].from.id, 'a');
  assert.equal(links[0].to.id, 'b');
  assert.match(links[0].d, /^M[\d.]+,[\d.]+ H[\d.]+ V[\d.]+$/); // B starts as A ends: down into B's top
  assert.equal(links[0].end.dir, 'down');
  // with a gap between them: along and into the start of the bar
  const far = P.planGanttText([T('- [ ] A [duration:: 2d] 🆔 a'), T('- [ ] B 🆔 b ⛔ a 🛫 2026-11-25')], { base: '2026-11-16', today: '2026-11-16' });
  const l2 = P.planGanttLinks(P.planGanttLayout(far.rows, { today: '2026-11-16', width: 900, labelW: 300 }));
  assert.equal(l2[0].end.dir, 'right');
  assert.match(l2[0].d, /^M[\d.]+,[\d.]+ H[\d.]+ V[\d.]+ H[\d.]+$/);
  assert.equal(links[0].crit, true);
});

test('drops: what each drag writes', async () => {
  const changes = [];
  const view = Object.assign(Object.create(P.PlanView.prototype), {
    base: '2026-11-16', weeks: false, today: '2026-11-16', plan: { kind: 'note', path: 'P.md' },
    app: { metadataCache: { getFileCache: () => ({ frontmatter: { 'plan-prefix': 'p' } }) } },
    render: () => changes.push('render'),
    changeTasks: (label, edits) => changes.push([label, edits.map(([t, fn]) => fn(t.raw))]),
  });
  const a = T('- [ ] Alpha [duration:: 2d] 🆔 p-1 #task');
  const b = T('- [ ] Beta [duration:: 1d] 🆔 p-2 ⛔ p-1 #task');
  const c = T('- [ ] Gamma #task');
  view.tasks = [a, b, c];
  const g = P.planGanttText(view.tasks, { base: '2026-11-16', today: '2026-11-16' });
  const bar = (t) => g.bars.find((x) => x.task === t);
  // right end of A two days on: 4 days
  view.dropEnd(bar(a), 2);
  assert.match(changes.pop()[1][0], /\[duration:: 4d\]/);
  // B moved a week on: 🛫 a week later
  view.dropMove(bar(b), 7, g.bars);
  assert.match(changes.pop()[1][0], /🛫 2026-11-25/);
  // B moved before A ends: refused, redrawn
  view.dropMove(bar(b), -2, g.bars);
  assert.equal(changes.pop(), 'render');
  // Alt-drag from Gamma (no id) onto Beta: Gamma gets p-3, Beta waits for it
  view.dropLink(c, b);
  const [label, lines] = plain(changes.pop());
  assert.match(lines[0], /🆔 p-3/);
  assert.match(lines[1], /⛔ p-1,p-3/);
  assert.match(label, /link p-3/);
  // a loop is refused: A can't wait for B, which waits for A
  view.dropLink(b, a);
  assert.equal(changes.pop(), 'render');
});

// bug (Kevin, 17 Nov): a click on a bar did nothing: the chart holds the pointer on press (to drag), so the bar's own
// click never came; a press and release without moving now opens the task editor
test('a click on a bar (no drag) opens the task editor; a drag does not', () => {
  const a = T('- [ ] Alpha [duration:: 5d] 🆔 p-1 #task');
  const g = P.planGanttText([a], { base: '2026-11-16', today: '2026-11-16' });
  const lay = P.planGanttLayout(g.rows, { today: '2026-11-16', width: 900, labelW: 300 });
  const it = lay.items.find((x) => x.type === 'bar' && x.row.bar.task === a);
  const on = {};
  const svg = {
    addEventListener: (k, f) => (on[k] = [...(on[k] || []), f]),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: lay.width }),
    setPointerCapture() {}, addClass() {}, removeClass() {}, querySelector: () => null, querySelectorAll: () => [], style: {},
  };
  const opened = [];
  const view = Object.assign(Object.create(P.PlanView.prototype), { base: '2026-11-16', weeks: false, today: '2026-11-16', render() {}, openTask: (e, t) => opened.push(t), dropMove: () => opened.push('moved') });
  view.attachGanttDrag(svg, lay, g.bars);
  const x = lay.labelW + it.x + it.w / 2;
  const y = it.y + lay.rowH / 2;
  const fire = (k, e) => on[k].forEach((f) => f({ button: 0, pointerId: 1, preventDefault() {}, clientX: e.x, clientY: y, altKey: false }));
  fire('pointerdown', { x });
  fire('pointerup', { x });
  assert.equal(opened.length, 1);
  assert.equal(opened[0], a);
  // pressed, moved two days, released: a move, not a click
  fire('pointerdown', { x });
  fire('pointermove', { x: x + lay.dayW * 2 });
  fire('pointerup', { x: x + lay.dayW * 2 });
  assert.equal(opened[1], 'moved');
});

// bug: a done task with only a ✅ date (no 🛫) was drawn at the project's start, before the task it waited for
test('done tasks are drawn where they happened: ✅ alone ends the bar that day', () => {
  const tasks = [
    T('- [x] Org 🆔 su2 🛫 2026-11-24 ✅ 2026-11-24'),
    T('- [x] Repo 🆔 su3 ⛔ su2 ✅ 2026-11-24'),
    T('- [x] Long [duration:: 3d] 🆔 l ✅ 2026-11-24'),
    T('- [x] Started [duration:: 2d] 🆔 s 🛫 2026-11-16 ✅ 2026-11-20'),
    T('- [x] No dates 🆔 n'),
  ];
  const g = P.planGanttText(tasks, { base: '2026-11-13', today: '2026-11-25' });
  const bar = (id) => g.bars.find((b) => b.task.id === id);
  assert.deepEqual([bar('su3').start, bar('su3').end], ['2026-11-24', '2026-11-24']); // the same day as su2: fine
  assert.deepEqual([bar('l').start, bar('l').end], ['2026-11-20', '2026-11-24']); // 3 working days ending Tue (over the weekend)
  assert.deepEqual([bar('s').start, bar('s').end], ['2026-11-16', '2026-11-20']); // 🛫 to ✅
  assert.equal(bar('n').start, '2026-11-13'); // no dates: the schedule, as before
});
