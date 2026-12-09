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
  // the theme is asked for the text colour only (ink: the critical path and markers)
  assert.deepEqual(src('shared/plan-colours.js').match(/planCssHex\('[^']+'/g), ["planCssHex('--text-normal'"]);
  // the Planning view's own styles: lateness, markers and the summary chips use the fixed colours
  const css = src('tickets/styles-plan.css') + src('tickets/styles-plan-extra.css');
  for (const rule of ['.np-plan .np-num.is-late', '.np-plan .np-sum-chip.is-late', '.np-plan .np-mark ', '.tk-pill.is-blocked']) {
    const body = css.slice(css.indexOf(rule), css.indexOf('}', css.indexOf(rule)));
    assert.ok(css.includes(rule), rule);
    assert.doesNotMatch(body, /--color-|--nd-(danger|warn|go)/, rule);
  }
});
