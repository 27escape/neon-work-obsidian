// Fork: notes made from a template are handed to Templater for the commands applyTemplate leaves
// (the weekly note's tp.date.now with an offset came out as raw <% … %> text).
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const T = load('neon-deck', ['runTemplater', 'createUnique', 'applyTemplate']);

function fakeApp(templater) {
  const files = new Map();
  const runs = [];
  const app = {
    vault: {
      getAbstractFileByPath: (p) => (files.has(p) ? { path: p } : null),
      createFolder: async () => {},
      create: async (path, text) => (files.set(path, text), { path }),
      read: async (f) => files.get(f.path),
    },
    plugins: { plugins: templater ? { 'templater-obsidian': { templater: { overwrite_file_commands: async (f) => { runs.push(f.path); files.set(f.path, files.get(f.path).replace(/<%[^%]*%>/g, 'X')); } } } } : {} },
  };
  return { app, files, runs };
}

test('a new note made from a template, with Templater commands left, is handed to Templater', async () => {
  const { app, files, runs } = fakeApp(true);
  const text = T.applyTemplate("previous: \"[[<% tp.date.now('GGGG-WW', 'P-1W', tp.file.title, 'GGGG-WW') %>]]\"\n# <% tp.file.title %>", null, '2026-48');
  assert.match(text, /<% tp\.date\.now\('GGGG-WW', 'P-1W'/); // applyTemplate leaves the offset form alone
  const f = await T.createUnique(app, 'Daily', '2026-48', text, { templater: true }); // from a template (review R3.1)
  assert.deepEqual(runs, [f.path]);
  assert.equal(files.get(f.path), 'previous: "[[X]]"\n# 2026-48');
});

test('no Templater, or nothing left for it: the note is left as written', async () => {
  const a = fakeApp(false);
  const f = await a.app.vault.create('n.md', '<% tp.date.now("x", 1) %>');
  assert.equal(await T.runTemplater(a.app, f), f);
  assert.equal(a.files.get('n.md'), '<% tp.date.now("x", 1) %>');
  const b = fakeApp(true);
  await T.createUnique(b.app, 'Inbox', 'plain', '# plain note');
  assert.deepEqual(b.runs, []);
});
