// Fork (1.14.0): a task's planning fields in a project note are found, to be shaded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-tickets', ['planFieldRanges']);
const parts = (l) => JSON.parse(JSON.stringify(P.planFieldRanges(l).map((r) => l.slice(r.from, r.to))));

test('the planning fields of a task line, in order; other lines have none', () => {
  const l = '- [ ] Set up the account [duration:: 1d] [owner:: [[@Sam Taylor]]] 🆔 cem-3 ⛔ cem-1, cem-2 #task [starts-with:: cem-1+2d]';
  assert.deepEqual(parts(l), ['[duration:: 1d]', '[owner:: [[@Sam Taylor]]]', '🆔 cem-3', '⛔ cem-1, cem-2', '[starts-with:: cem-1+2d]']);
  assert.deepEqual(parts('\t- [x] Done [ends-with:: a] ✅ 2026-12-01'), ['[ends-with:: a]']);
  assert.deepEqual(parts('- [ ] Plain task #task 📅 2026-12-01'), [], 'dates and tags are left alone');
  assert.deepEqual(parts('Some text [duration:: 1d] 🆔 x'), [], 'not a task line');
  assert.deepEqual(parts('- a bullet [owner:: Alex]'), [], 'a bullet, not a checkbox');
});

test('Dataview’s own key and value backgrounds are see-through in project notes, so the shading shows as one block', async () => {
  const fs = await import('node:fs');
  const css = fs.readFileSync(new URL('../src/tickets/styles-plan-extra.css', import.meta.url), 'utf8');
  const at = css.indexOf('.np-project-note .dataview.inline-field-key');
  assert.ok(at > 0);
  const rule = css.slice(at, css.indexOf('}', at));
  assert.match(rule, /\.np-project-note \.dataview\.inline-field-value/);
  assert.match(rule, /background-color: transparent/);
});
