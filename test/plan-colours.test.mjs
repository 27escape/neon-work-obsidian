// Fork (1.13.0): Planning's colours are its own, fixed, never the theme's; the fill is the state, lateness a mark.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load } from './load.mjs';

const P = load('neon-tickets', ['PLAN_KINDS', 'PLAN_LATE', 'PLAN_MARKS', 'planColour', 'planLateColour', 'planInk', 'planLateText', 'planLegendUse']);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('every state and lateness mark has a fixed #rrggbb colour; red is only for lateness', () => {
  for (const [kind, , fill] of P.PLAN_KINDS) assert.match(fill, /^#[0-9a-f]{6}$/, kind);
  for (const [late, , c] of P.PLAN_LATE) assert.match(c, /^#[0-9a-f]{6}$/, late);
  assert.equal(P.planColour('done'), '#2e9e5b');
  assert.equal(P.planColour('no such kind'), P.planColour('ready'));
  const red = P.planLateColour('overdue');
  assert.equal(P.planLateColour('forecast'), red);
  assert.ok(!P.PLAN_KINDS.some(([, , fill]) => fill === red), 'no state is filled red');
  assert.deepEqual(plain(P.PLAN_KINDS.map(([k]) => k)), ['ready', 'waiting', 'blocked', 'doing', 'paused', 'done', 'cancelled', 'outside', 'date']);
  assert.deepEqual(plain(P.PLAN_MARKS.map((m) => m.length)), [3, 3, 3], 'markers carry no colour of their own');
  assert.equal(P.planInk('doing'), '#ffffff');
  assert.equal(P.planInk('waiting'), '#1a1a1a');
});

test('the legend lists the states and lateness marks a chart uses', () => {
  const u = P.planLegendUse([{ kind: 'doing', late: 'overdue' }, { kind: 'ready', lateStart: true }, { kind: 'ready', late: 'forecast' }]);
  assert.deepEqual(plain([...u.kinds]), ['doing', 'ready']);
  assert.deepEqual(plain([...u.lates].sort()), ['forecast', 'overdue', 'start']);
  assert.equal(P.planLateText({ late: 'overdue', lateStart: true }), 'overdue, late start');
  assert.equal(P.planLateText({}), '');
});

test('Planning reads no theme colour for meaning: only ink and neutrals come from the theme', () => {
  const src = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  // the drawing and the colour table: no theme colour variables at all
  for (const f of ['shared/plan-colours.js', 'shared/plan-draw.js', 'tickets/plan-gantt.js', 'tickets/plan-graph.js', 'tickets/plan-board.js', 'tickets/plan-header.js', 'tickets/timeline.js', 'tasks/timeline.js', 'shared/plan-colours.css'])
    assert.doesNotMatch(src(f), /--color-(red|orange|yellow|green|cyan|blue|purple|pink)/, f);
  // the theme is asked for the text colour (ink: the critical path and markers) and, 2.0, the background the graph's
  // pale tints are mixed with: neutrals, never a colour that means something
  assert.deepEqual(src('shared/plan-colours.js').match(/planCssHex\('[^']+'/g), ["planCssHex('--text-normal'", "planCssHex('--background-primary'"]);
  // the Planning view's own styles: lateness, markers and the summary chips use the fixed colours
  const css = src('tickets/styles-plan.css') + src('tickets/styles-plan-extra.css') + src('tickets/styles-plan-tint.css');
  for (const rule of ['.np-plan .np-num.is-late', '.np-plan .np-sum-chip.is-late', '.np-plan .np-mark ', '.tk-pill.is-blocked']) {
    const body = css.slice(css.indexOf(rule), css.indexOf('}', css.indexOf(rule)));
    assert.ok(css.includes(rule), rule);
    assert.doesNotMatch(body, /--color-|--nd-(danger|warn|go)/, rule);
  }
});

const U = load('neon-tickets', ['planTask', 'planGanttText', 'planUnplanned', 'planTextTasks', 'NEON_PLAN']);
U.NEON_PLAN.taskTag = '#task';

test('not planned yet: open tasks with no dates are marked and start from today, in progress ones too', () => {
  const T = (l) => U.planTask(l);
  assert.equal(U.planUnplanned(T('- [ ] a')), true);
  assert.equal(U.planUnplanned(T('- [/] a')), true);
  assert.equal(U.planUnplanned(T('- [ ] a 📅 2026-12-20')), false);
  assert.equal(U.planUnplanned(T('- [ ] a ⏳ 2026-12-20')), false);
  assert.equal(U.planUnplanned(T('- [ ] a 🛫 2026-12-20')), false);
  assert.equal(U.planUnplanned(T('- [x] a')), false, 'done');
  assert.equal(U.planUnplanned(T('- [~] a')), false, 'paused');
  const sub = U.planTextTasks(['- [ ] Moving week 🆔 m 🛫 2027-01-11 #task', '\t- [ ] Pack 🆔 p #task'], { path: 'P.md' });
  assert.equal(U.planUnplanned(sub[1]), false, 'its parent’s 🛫 places it');
  const tasks = [T('- [x] Done [duration:: 2d] 🆔 a'), T('- [/] Doing, no start [duration:: 3d] 🆔 b'), T('- [ ] To do [duration:: 2d] 🆔 c'), T('- [/] Doing [duration:: 2d] 🆔 d 🛫 2026-11-24')];
  const g = U.planGanttText(tasks, { base: '2026-11-23', today: '2026-12-10' });
  const bar = (id) => g.bars.find((b) => b.task && b.task.id === id);
  assert.deepEqual([bar('b').start, bar('b').late, bar('b').unplanned], ['2026-12-10', null, true], 'in progress with no 🛫: from today, not overdue');
  assert.deepEqual([bar('c').start, bar('c').unplanned], ['2026-12-10', true]);
  assert.deepEqual([bar('d').start, bar('d').late, bar('d').unplanned], ['2026-11-24', 'overdue', false], 'with a 🛫 date: where it started, and late if planned to finish before today');
});

const A = load('neon-tickets', ['planTextTasks', 'planSequence', 'planAnchored', 'planUnplanned', 'NEON_PLAN']);
A.NEON_PLAN.taskTag = '#task';

test('anchored: a task waiting for dated work counts as planned; a chain hanging only off undated work doesn’t', () => {
  const lines = ['- [ ] Survey 🆔 s 🛫 2027-01-12 #task', '- [ ] Book installers 🆔 b ⛔ s #task', '- [ ] Install 🆔 i ⛔ b #task', '- [ ] Idea 🆔 x #task', '- [ ] Follows the idea 🆔 y ⛔ x #task', '- [x] Old work 🆔 o #task', '- [ ] After old work 🆔 a ⛔ o #task'];
  const ts = A.planTextTasks(lines, { path: 'P.md' });
  const set = A.planAnchored(ts);
  const un = (id) => A.planUnplanned(ts.find((t) => t.id === id), set);
  assert.deepEqual(plain(['s', 'b', 'i', 'x', 'y', 'a'].map(un)), [false, false, false, true, true, false]);
  // in sequence, with no dates anywhere: all hatched; date the first and the chain behind it firms up
  const seq = (first) => A.planSequence(A.planTextTasks([`- [ ] Start 🆔 p #task #milestone${first}`, '- [ ] Then 🆔 q #task', '- [ ] And then 🆔 r #task'], { path: 'Q.md' }));
  const none = seq('');
  assert.deepEqual(plain(none.map((t) => A.planUnplanned(t, A.planAnchored(none)))), [true, true, true]);
  const dated = seq(' 📅 2027-01-04');
  assert.deepEqual(plain(dated.map((t) => A.planUnplanned(t, A.planAnchored(dated)))), [false, false, false]);
  // waiting for a summary: anchored once everything under it is
  const sum = A.planTextTasks(['- [ ] Phase 🆔 g #task', '\t- [ ] Part 🆔 g1 🛫 2027-01-04 #task', '- [ ] After the phase 🆔 h ⛔ g #task'], { path: 'R.md' });
  assert.equal(A.planUnplanned(sum[2], A.planAnchored(sum)), false);
});
