// Fork (1.13.2): the Planning view left open overnight draws again when the date changes (the today line, lateness).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load } from './load.mjs';

const P = load('neon-tickets', ['PlanView']); // load.mjs's moment says it is 2026-01-01

test('a new day redraws the plan; the same day doesn’t', () => {
  let drawn = 0;
  const view = (today) => Object.assign(Object.create(P.PlanView.prototype), { plan: { kind: 'note', path: 'P.md' }, today, render: () => drawn++ });
  view('2025-12-31').checkDay();
  assert.equal(drawn, 1, 'drawn yesterday: draw again');
  view('2026-01-01').checkDay();
  assert.equal(drawn, 1, 'drawn today: nothing to do');
  Object.assign(view('2025-12-31'), { plan: null }).checkDay();
  assert.equal(drawn, 1, 'no plan open: nothing to do');
});

test('the view checks the day on a timer and when Obsidian is shown again', () => {
  const src = fs.readFileSync(new URL('../src/tickets/plan-view.js', import.meta.url), 'utf8');
  assert.match(src, /registerInterval\(window\.setInterval\(\(\) => this\.checkDay\(\)/);
  assert.match(src, /registerDomEvent\(document, 'visibilitychange', \(\) => !document\.hidden && this\.checkDay\(\)\)/);
});
