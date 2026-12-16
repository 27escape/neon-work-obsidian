import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { load } from './load.mjs';

// the kernel's link helpers (src/kernel/links.js), loaded with the shared files as the kernel test does
const o = JSON.parse(fs.readFileSync(new URL('../tools/files.json', import.meta.url), 'utf8'));
const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
class Stub {}
const obsidian = new Proxy({ moment: () => ({}), normalizePath: (p) => p, debounce: (f) => f, getAllTags: () => [], Platform: {} }, { get: (t, k) => (k in t ? t[k] : Stub) });
const code = [...o.shared, ...o.kernel].map(src).join('\n') + '\n;({ neonLinkFor, neonLinkParams, neonPersonMatch, neonWeekKey })';
const L = vm.runInNewContext(code, { require: (r) => (r === 'obsidian' ? obsidian : {}), module: {}, window: { setTimeout: () => 0, clearTimeout() {} }, document: {}, console });

test('links to tabs: from a tab, and what a link asks for', () => {
  assert.equal(L.neonLinkFor('neon-deck-tickets'), 'obsidian://neon-work?open=projects');
  assert.equal(L.neonLinkFor('neon-research'), 'obsidian://neon-work?open=research');
  assert.equal(L.neonLinkFor('neon-plan', { path: '1.Customers/Contoso/Projects/Pilot - Live Analytics.md', mode: 'board' }), 'obsidian://neon-work?open=planning&project=1.Customers%2FContoso%2FProjects%2FPilot%20-%20Live%20Analytics.md&mode=board');
  assert.equal(L.neonLinkFor('neon-plan', { path: 'P.md', mode: 'gantt' }), 'obsidian://neon-work?open=planning&project=P.md');
  assert.equal(L.neonLinkFor('neon-plan', {}), ''); // a Planning tab without a project
  assert.equal(L.neonLinkFor('markdown'), '');
  const p = (x) => JSON.parse(JSON.stringify(L.neonLinkParams(x)));
  assert.deepEqual(p({ open: 'Projects' }), { name: 'projects', tab: ['neon-tickets', 'neon-deck-tickets'], project: '', mode: 'gantt', person: '', week: '' });
  assert.deepEqual(p({ open: 'planning', project: 'Pilot - Live Analytics', mode: 'list' }), { name: 'planning', tab: ['neon-tickets', 'neon-plan'], project: 'Pilot - Live Analytics', mode: 'list', person: '', week: '' });
  assert.equal(p({}).name, 'dashboard');
  assert.equal(p({ open: 'nothing' }).tab, null);
  assert.equal(p({ open: 'planning', mode: 'x' }).mode, 'gantt');
});

test('People links: the page, or one person by name or path (2.0)', () => {
  assert.equal(L.neonLinkFor('neon-people'), 'obsidian://neon-work?open=people');
  assert.equal(L.neonLinkFor('neon-people', { person: 'People/@Sam Taylor.md' }), 'obsidian://neon-work?open=people&person=Sam%20Taylor');
  const p = (x) => JSON.parse(JSON.stringify(L.neonLinkParams(x)));
  assert.deepEqual(p({ open: 'people', person: ' Sam Taylor ' }), { name: 'people', tab: ['neon-people', 'neon-people'], project: '', mode: 'gantt', person: 'Sam Taylor', week: '' });
  const people = [{ path: 'People/@Sam Taylor.md', name: 'Sam Taylor' }, { path: 'Team/Priya Shah.md', name: 'Priya Shah' }];
  const m = (q) => (L.neonPersonMatch(people, q) || {}).path || null;
  assert.equal(m('Sam Taylor'), 'People/@Sam Taylor.md');
  assert.equal(m('sam taylor'), 'People/@Sam Taylor.md'); // any case
  assert.equal(m('@Sam Taylor'), 'People/@Sam Taylor.md'); // with the @
  assert.equal(m('People/@Sam Taylor.md'), 'People/@Sam Taylor.md'); // the path
  assert.equal(m('Team/Priya Shah'), 'Team/Priya Shah.md'); // the path without .md
  assert.equal(m('Jordan Lee'), null);
  assert.equal(m(''), null);
});

test('page preview on hover: the row’s tab is the source', () => {
  const { hoverPreview } = load('neon-tickets', ['hoverPreview']);
  const handlers = {};
  const el = { addEventListener: (k, f) => (handlers[k] = f) };
  const view = { containerEl: { contains: (x) => x === el }, getViewType: () => 'neon-deck-tickets' };
  const fired = [];
  const app = { workspace: { iterateAllLeaves: (f) => [{ view: { containerEl: { contains: () => false } } }, { view }].forEach(f), trigger: (name, info) => fired.push([name, info]) } };
  hoverPreview(app, el, { path: 'P.md' }, 12);
  handlers.mouseover({ type: 'mouseover' });
  assert.equal(fired.length, 1);
  assert.equal(fired[0][0], 'hover-link');
  assert.equal(fired[0][1].source, 'neon-deck-tickets');
  assert.equal(fired[0][1].hoverParent, view);
  assert.equal(fired[0][1].linktext, 'P.md');
  assert.equal(fired[0][1].state.scroll, 12);
});

test('folders starting with "_" (left out by default): only folders count, not a note’s own name', () => {
  const { inUnderscoreFolder: graphHiddenPath } = load('neon-deck', ['inUnderscoreFolder']);
  assert.equal(graphHiddenPath('2.Resources/ToolPages/_claude/scripts/notes.md', false), true);
  assert.equal(graphHiddenPath('_claude/x.md', false), true);
  assert.equal(graphHiddenPath('1.Customers/Contoso/Pilot.md', false), false);
  assert.equal(graphHiddenPath('Notes/_draft.md', false), false); // a note's own name doesn't count, only folders
  assert.equal(graphHiddenPath('2.Resources/_claude', true), true);
  assert.equal(graphHiddenPath('2.Resources', true), false);
});

test('Time links: a week, as a weekly note names it (2.0)', () => {
  assert.equal(L.neonWeekKey('2026-51'), '2026-51'); // a weekly note's title (GGGG-WW)
  assert.equal(L.neonWeekKey('2026-W51'), '2026-51');
  assert.equal(L.neonWeekKey('2026w3'), '2026-03');
  assert.equal(L.neonWeekKey('2026-54'), ''); // no week 54
  assert.equal(L.neonWeekKey('2026-00'), '');
  assert.equal(L.neonWeekKey('soon'), '');
  assert.equal(L.neonWeekKey(''), '');
  assert.equal(L.neonLinkFor('neon-time'), 'obsidian://neon-work?open=time');
  assert.equal(L.neonLinkFor('neon-time', { week: '2026-51' }), 'obsidian://neon-work?open=time&week=2026-51');
  assert.equal(L.neonLinkParams({ open: 'time', week: '2026-W51' }).week, '2026-51');
  assert.equal(L.neonLinkParams({ open: 'time', week: 'x' }).week, '');
});

test('This week links: a week too (2.0)', () => {
  assert.equal(L.neonLinkFor('neon-week'), 'obsidian://neon-work?open=week');
  assert.equal(L.neonLinkFor('neon-week', { week: '2026-49' }), 'obsidian://neon-work?open=week&week=2026-49');
  assert.equal(L.neonLinkParams({ open: 'week', week: '2026-W49' }).week, '2026-49');
});
