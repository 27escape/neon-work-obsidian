// 1.15.1: Back from a page opened from the dashboard (Projects, Research…) led nowhere: Obsidian records a step in a
// tab's history only when the view's setState says so. Every view that takes part in navigation now does.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load } from './load.mjs';

test('navHistory marks the change for the tab’s Back / Forward history', () => {
  const { navHistory } = load('neon-deck', ['navHistory']);
  const r = { history: false };
  navHistory(r);
  assert.equal(r.history, true);
  navHistory(undefined); // called without a result: nothing to do, no error
});

test('every view with navigation = true calls navHistory in its setState', () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : e.name.endsWith('.js') ? [`${d}/${e.name}`] : []));
  const files = walk('src').filter((f) => /this\.navigation = true/.test(fs.readFileSync(f, 'utf8')));
  assert.ok(files.length >= 8, 'the dashboard, Inbox, This week, Graph, Research, Tasks, Projects and Time views');
  for (const f of files) assert.match(fs.readFileSync(f, 'utf8'), /async setState\(state, result\) \{\s*\n\s*navHistory\(result\)/, f);
});
