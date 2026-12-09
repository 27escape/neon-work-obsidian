// Code review step 8 (1.12.0): keyboard and screen-reader access, bars that say what they are, the Planning summary.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load } from './load.mjs';

const P = load('neon-tickets', ['clickable', 'planBarLabel', 'planSummaryChips', 'PLAN_HATCHED']);
const plain = (x) => JSON.parse(JSON.stringify(x));

/** A small element stand-in: attributes, classes, listeners, click(). */
function el(tag = 'DIV') {
  const attrs = new Map();
  const on = new Map();
  const classes = new Set();
  const e = {
    tagName: tag,
    clicks: 0,
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    classList: { add: (c) => classes.add(c), has: (c) => classes.has(c) },
    addEventListener: (t, f) => on.set(t, [...(on.get(t) || []), f]),
    click: () => (on.get('click') || []).forEach((f) => f({ type: 'click' })),
    key: (key, extra = {}) => {
      let prevented = false;
      (on.get('keydown') || []).forEach((f) => f({ key, target: e, repeat: false, preventDefault: () => (prevented = true), ...extra }));
      return prevented;
    },
  };
  return e;
}

test('R8.1: clickable makes an element focusable, named and usable with Enter and Space', () => {
  const row = el();
  row.addEventListener('click', () => row.clicks++);
  assert.equal(P.clickable(row, { label: 'Open Budget' }), row);
  assert.equal(row.getAttribute('tabindex'), '0');
  assert.equal(row.getAttribute('role'), 'button');
  assert.equal(row.getAttribute('aria-label'), 'Open Budget');
  assert.ok(row.classList.has('nd-key'), 'gets the focus ring');
  assert.equal(row.key('Enter'), true);
  assert.equal(row.key(' '), true);
  assert.equal(row.key('a'), false);
  assert.equal(row.clicks, 2);
  // a key pressed in something inside it (a field in a row) is left alone
  assert.equal(row.key('Enter', { target: {} }), false);
  assert.equal(row.clicks, 2);
  // twice is once: no second keydown handler
  P.clickable(row);
  row.key('Enter');
  assert.equal(row.clicks, 3);
});

test('R8.1: the Tasks card’s tick box is a checkbox to assistive technology', () => {
  const box = el();
  P.clickable(box, { role: 'checkbox', checked: false, label: 'Done: Call Sam' });
  assert.equal(box.getAttribute('role'), 'checkbox');
  assert.equal(box.getAttribute('aria-checked'), 'false');
  const src = fs.readFileSync(new URL('../src/tasks/widget-tasks.js', import.meta.url), 'utf8');
  assert.match(src, /box\.setAttribute\('aria-checked', 'true'\)/, 'ticking it says so');
});

test('R8.3: a Gantt bar says its name, its state, how late it is and its dates; blocked is hatched too', () => {
  const b = { kind: 'doing', late: 'overdue', start: '2026-12-01', end: '2026-12-04', crit: true };
  assert.equal(P.planBarLabel('Lay the cables · Sam', b), 'Lay the cables · Sam · In progress · overdue · 1 Dec to 4 Dec · critical path');
  assert.equal(P.planBarLabel('Order kit', { kind: 'ready', late: 'forecast', lateStart: true, start: '2026-12-10', end: '2026-12-14' }), 'Order kit · Ready to start · will be late, late start · 10 Dec to 14 Dec');
  assert.equal(P.planBarLabel('Go live', { kind: 'ready', start: '2026-12-10', end: '2026-12-10' }), 'Go live · Ready to start · 10 Dec');
  assert.equal(P.planBarLabel('Weeks chart', { kind: 'waiting', start: '2026-01-05', end: '2026-01-09' }, true), 'Weeks chart · Waiting on earlier tasks', 'no made-up dates on a chart in weeks');
  assert.deepEqual(plain([...P.PLAN_HATCHED].sort()), ['blocked']); // overdue is hatched in red, as a lateness mark
});

test('R8.8: the Planning summary is short chips; the baseline note goes to a tooltip', () => {
  const c = { total: 19, overdue: 1, week: 1, blocked: 5, ready: 3, doing: 1, waiting: 7, paused: 0, done: 3 };
  const chips = plain(P.planSummaryChips(c, '1 risk · 1 issue', 'forecast finish 18 Dec, 24 working days to spare (provisional baseline: it follows the plan until every task has a duration)'));
  assert.deepEqual(chips.map((x) => x.text), ['1 overdue', '1 due this week', '5 blocked', '3 ready', '1 in progress', '7 waiting', '3/19 done', '1 risk', '1 issue', 'forecast finish 18 Dec, 24 working days to spare']);
  assert.equal(chips[0].cls, 'is-late');
  // with the plan's lateness (1.13.0): "will be late" and "late start" in place of "due this week"
  const late = plain(P.planSummaryChips(c, '', '', { forecast: 2, start: 1 }));
  assert.deepEqual(late.slice(0, 4).map((x) => [x.text, x.cls]), [['1 overdue', 'is-late'], ['2 will be late', 'is-late'], ['1 late start', 'is-start'], ['5 blocked', 'is-blocked']]);
  assert.equal(chips.at(-1).title, 'provisional baseline: it follows the plan until every task has a duration');
  assert.deepEqual(plain(P.planSummaryChips({ total: 0 }, '', '')), []);
});

test('R8.2, R8.5, R8.6: no faint text that informs, reduced motion everywhere, nothing smaller than 9 px', () => {
  const dir = new URL('../src/', import.meta.url);
  const css = fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.css')).map((f) => [f, fs.readFileSync(new URL(f, dir), 'utf8')]);
  for (const [f, s] of css)
    for (const m of s.matchAll(/([^{}]+)\{([^{}]*)\}/g))
      if (/(^|[\s;])color:\s*var\(--nd-faint\)/.test(m[2])) assert.match(m[1], /is-done|is-cancelled|is-paused|is-hidden-row/, `${f}: ${m[1].trim()} uses faint for text`);
  const a11y = fs.readFileSync(new URL('shared/a11y.css', dir), 'utf8');
  assert.match(a11y, /prefers-reduced-motion: reduce[\s\S]*\.np-plan \*[\s\S]*animation-duration/);
  for (const [f, s] of css) for (const m of s.matchAll(/font-size:\s*([\d.]+)px/g)) assert.ok(+m[1] >= 9, `${f}: ${m[1]} px`);
});
