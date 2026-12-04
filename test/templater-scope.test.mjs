// Review R3.1: Templater runs only over text that came from one of your templates, never over captured text,
// task text or note names, so <% … %> in those stays text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

function fakeApp(files, ran) {
  return {
    workspace: { getLeavesOfType: () => [] },
    metadataCache: { getFirstLinkpathDest: (p) => (files.has(`${p}.md`) ? { path: `${p}.md`, extension: 'md' } : null) },
    plugins: { plugins: { 'templater-obsidian': { templater: { overwrite_file_commands: async (f) => ran.push(f.path) } } } },
    fileManager: { processFrontMatter: async () => {} },
    vault: {
      getAbstractFileByPath: (p) => (files.has(p) ? { path: p } : null),
      createFolder: async () => {},
      create: async (p, t) => (files.set(p, t), { path: p, extension: 'md' }),
      read: async (f) => files.get(f.path),
      process: async (f, fn) => files.set(f.path, fn(files.get(f.path))),
    },
  };
}

test('createUnique hands a note to Templater only when told its text came from a template', async () => {
  const { createUnique } = load('neon-deck', ['createUnique']);
  const files = new Map();
  const ran = [];
  const app = fakeApp(files, ran);
  await createUnique(app, 'Inbox', 'Captured', 'Pasted from a page: <%* alert(1) %>');
  assert.deepEqual(ran, [], 'captured text is not run');
  await createUnique(app, 'Notes', 'From a template', '<% tp.date.now() %>', { templater: true });
  assert.deepEqual(ran, ['Notes/From a template.md']);
});

test('Inbox capture: Templater runs over the template only; the captured text is added after, as typed', async () => {
  const { NeonDeck, TFile } = load('neon-deck', ['NeonDeck', 'TFile']);
  const files = new Map([['Templates/Inbox.md', '---\nfolder: <% tp.file.folder() %>\n---\n']]);
  const ran = [];
  const app = fakeApp(files, ran);
  // the template must be a TFile for createInboxNote
  app.metadataCache.getFirstLinkpathDest = (p) => (files.has(`${p}.md`) ? Object.assign(Object.create(TFile.prototype), { path: `${p}.md` }) : null);
  const self = { app, settings: { inboxTemplate: 'Templates/Inbox', inboxTag: 'inbox', inboxStatus: '' }, inboxFolder: () => 'Inbox' };
  const captured = 'Look: <%* app.vault.delete() %>';
  const f = await NeonDeck.prototype.createInboxNote.call(self, 'Clip', captured);
  assert.deepEqual(ran, [f.path], 'Templater ran once, on the note made from the template');
  assert.ok(files.get(f.path).endsWith(`\n\n${captured}\n`), 'the captured text is added after Templater, unchanged');
  // without a template, nothing goes to Templater
  ran.length = 0;
  self.settings.inboxTemplate = '';
  await NeonDeck.prototype.createInboxNote.call(self, 'Clip 2', captured);
  assert.deepEqual(ran, []);
});
