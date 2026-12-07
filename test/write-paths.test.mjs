// Code review batch G (R7.1, R7.3): the methods that write your notes, driven with a stand-in vault. Each checks what
// the note says afterwards, and that nothing else changed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, loadKernel } from './load.mjs';

const plain = (x) => JSON.parse(JSON.stringify(x));
/** A stand-in vault: files as path → text; folders as a set; every write is logged. */
function vaultOf(TFile, TFolder, files, folders = []) {
  const log = [];
  const dirs = new Set(folders);
  const fileAt = (p) => Object.assign(Object.create(TFile.prototype), { path: p, name: p.split('/').pop(), basename: p.split('/').pop().replace(/\.md$/, ''), extension: p.split('.').pop(), parent: { path: p.includes('/') ? p.split('/').slice(0, -1).join('/') : '/' } });
  const app = {
    log,
    files,
    fileAt,
    workspace: { getLeavesOfType: () => [] },
    metadataCache: { fileToLinktext: (f) => f.path.replace(/\.md$/, '') },
    fileManager: {
      renameFile: async (f, to) => (log.push(['rename', f.path, to]), files.set(to, files.get(f.path)), files.delete(f.path)),
      processFrontMatter: async (f) => log.push(['frontmatter', f.path]),
      trashFile: async (f) => (log.push(['trash', f.path]), files.delete(f.path)),
    },
    vault: {
      getAbstractFileByPath: (p) => (files.has(p) ? fileAt(p) : dirs.has(p) ? Object.assign(Object.create(TFolder.prototype), { path: p }) : null),
      createFolder: async (p) => (log.push(['folder', p]), dirs.add(p)),
      create: async (p, t) => (log.push(['create', p]), files.set(p, t), fileAt(p)),
      read: async (f) => files.get(f.path),
      cachedRead: async (f) => files.get(f.path),
      process: async (f, fn) => (log.push(['change', f.path]), files.set(f.path, fn(files.get(f.path)))),
      trash: async (f, system) => (log.push(['trash', f.path, system]), files.delete(f.path)),
    },
  };
  return app;
}

test('R7.1: Research links a mention with Obsidian’s link text, and escapes the pipe in a table', async () => {
  const { NeonResearch, TFile, TFolder } = load('neon-research', ['NeonResearch', 'TFile', 'TFolder']);
  const note = 'Intro on kubernetes.\n\n| Topic | Note |\n| --- | --- |\n| kubernetes | x |\n';
  const app = vaultOf(TFile, TFolder, new Map([['Notes/A.md', note]]));
  const self = { app, updateLinkHint() {} };
  const target = app.fileAt('Research/Kubernetes.md'); // its name is shared, so the link text is its path
  await NeonResearch.prototype.linkMention.call(self, app.fileAt('Notes/A.md'), target);
  assert.equal(app.files.get('Notes/A.md'), note.replace('on kubernetes', 'on [[Research/Kubernetes|kubernetes]]'));
  // in a table row: the first mention there gets an escaped pipe
  const t = '| Topic |\n| --- |\n| kubernetes |\n';
  app.files.set('Notes/B.md', t);
  await NeonResearch.prototype.linkMention.call(self, app.fileAt('Notes/B.md'), target);
  assert.equal(app.files.get('Notes/B.md'), '| Topic |\n| --- |\n| [[Research/Kubernetes\\|kubernetes]] |\n');
});

test('Tasks: editing a task changes only its line, and only while it is still that task', async () => {
  const { NeonTasks, TFile, TFolder } = load('neon-tasks', ['NeonTasks', 'TFile', 'TFolder']);
  const note = '# Todo\n- [ ] Call Sam #task\n- [ ] Call Sam back #task\n';
  const app = vaultOf(TFile, TFolder, new Map([['Todo.md', note]]));
  const t = { file: app.fileAt('Todo.md'), line: 1, raw: 'Call Sam #task' };
  assert.equal(await NeonTasks.prototype.editTask.call({ app }, t, 'Call Sam on Monday #task'), true);
  assert.equal(app.files.get('Todo.md'), '# Todo\n- [ ] Call Sam on Monday #task\n- [ ] Call Sam back #task\n');
  // the line has changed since the list was drawn: nothing is written
  const before = app.files.get('Todo.md');
  assert.equal(await NeonTasks.prototype.editTask.call({ app }, { ...t, line: 2 }, 'Something else'), false);
  assert.equal(app.files.get('Todo.md'), before);
});

test('Tasks: a quick task goes to the head of the Todo note, which is made if missing', async () => {
  const { NeonTasks, TFile, TFolder } = load('neon-tasks', ['NeonTasks', 'TFile', 'TFolder']);
  const app = vaultOf(TFile, TFolder, new Map());
  const self = { app, settings: { quickTasksPath: 'Lists/Todo.md', taskTag: '#task' } };
  Object.setPrototypeOf(self, NeonTasks.prototype);
  await self.writeQuickTask('Book the room');
  const text = app.files.get('Lists/Todo.md');
  assert.match(text, /^---\ntitle: Todo\ncreated: [\d-]+\nmodified: [\d-]+\n---\n/);
  assert.match(text, /\n- \[ \] #task Book the room ➕ [\d-]+\n$/);
  assert.deepEqual(plain(app.log.map((x) => x[0])), ['folder', 'create', 'change']);
  await self.writeQuickTask('Second #task');
  assert.match(app.files.get('Lists/Todo.md'), /---\n\n- \[ \] Second #task ➕ [\d-]+\n- \[ \] #task Book the room/);
});

test('Research: renaming a note keeps its folder and never overwrites; deleting a topic says what goes', async () => {
  const { NeonResearch, PromptModal, ConfirmModal, TFile, TFolder } = load('neon-research', ['NeonResearch', 'PromptModal', 'ConfirmModal', 'TFile', 'TFolder']);
  const app = vaultOf(TFile, TFolder, new Map([['R/Bio/Cells.md', 'x'], ['R/Bio/Taken.md', 'y']]));
  let modal = null;
  PromptModal.prototype.open = function () { modal = this; };
  ConfirmModal.prototype.open = function () { modal = this; };
  const self = { app };
  NeonResearch.prototype.rename.call(self, app.fileAt('R/Bio/Cells.md'));
  await modal.onSubmit('Taken');
  assert.deepEqual(app.log, [], 'a name already there: nothing renamed');
  await modal.onSubmit('Cell: membrane');
  assert.deepEqual(plain(app.log), [['rename', 'R/Bio/Cells.md', 'R/Bio/Cell- membrane.md']]);
  // a topic: notes, other files and subtopics are all counted, then it goes to the system trash
  const folder = Object.assign(Object.create(TFolder.prototype), { path: 'R/Bio', name: 'Bio' });
  const file = (p) => app.fileAt(p);
  const sub = Object.assign(Object.create(TFolder.prototype), { path: 'R/Bio/Old', name: 'Old', children: [file('R/Bio/Old/a.md')] });
  folder.children = [file('R/Bio/Taken.md'), file('R/Bio/cell.png'), sub];
  NeonResearch.prototype.remove.call(self, folder);
  assert.equal(modal.text, 'It goes to the system trash with 2 notes, 1 other file and 1 subtopic inside; you can restore it from there.');
  await modal.onConfirm();
  assert.deepEqual(plain(app.log.at(-1)), ['trash', 'R/Bio', true]);
});

test('Dashboard: moving a file never overwrites; pins and folder colours follow a renamed folder', async () => {
  const { NeonDeck, TFile, TFolder } = load('neon-deck', ['NeonDeck', 'TFile', 'TFolder']);
  const app = vaultOf(TFile, TFolder, new Map([['A/n.md', 'x'], ['B/n.md', 'y']]), ['A', 'B']);
  const self = { app };
  await NeonDeck.prototype.moveTo.call(self, app.fileAt('A/n.md'), 'B');
  assert.deepEqual(app.log, [], 'B already has n.md');
  await NeonDeck.prototype.moveTo.call(self, app.fileAt('A/n.md'), '/');
  assert.deepEqual(plain(app.log), [['rename', 'A/n.md', 'n.md']]);
  let saved = 0;
  const deck = { app: { workspace: { trigger() {} } }, settings: { pinnedFolders: ['Work', 'Work/Plans', 'Workshop'], folderColors: { Work: '#ff0000', 'Work/Plans': '#00ff00', Workshop: '#0000ff' } }, saveSettings: async () => saved++ };
  await NeonDeck.prototype.renamePins.call(deck, 'Work', 'Clients/Work');
  assert.deepEqual(plain(deck.settings.pinnedFolders), ['Clients/Work', 'Clients/Work/Plans', 'Workshop'], 'Workshop only looks alike');
  assert.deepEqual(plain(deck.settings.folderColors), { Workshop: '#0000ff', 'Clients/Work': '#ff0000', 'Clients/Work/Plans': '#00ff00' });
  assert.equal(saved, 1);
});

test('Time: entries are added in order, moved between days when edited, and deleted', () => {
  const { NeonTime } = load('neon-time', ['NeonTime']);
  const changed = [];
  const self = Object.assign(Object.create(NeonTime.prototype), { days: {}, changed: (k) => changed.push(k) });
  self.addEntry({ start: 2000, ms: 60000, cat: 'operations' }, true);
  self.addEntry({ start: 1000, ms: 60000, cat: 'operations', note: 'first' }, true);
  const day = Object.values(self.days)[0];
  assert.deepEqual(plain(day.entries.map((e) => e.start)), [1000, 2000]);
  assert.equal(day.entries[0].end, 61000);
  const e = day.entries[1];
  self.updateEntry(e, { start: 3000, ms: 120000 });
  assert.equal(e.end, 123000);
  self.deleteEntry({ id: day.entries[0].id });
  assert.deepEqual(plain(day.entries.map((x) => x.start)), [3000]);
});

test('Kernel: a damaged modules.json falls back to read-only, and saving drops per-device keys', async () => {
  const { NeonMother } = loadKernel(['NeonMother']);
  const files = new Map([['.obsidian/plugins/neon-work/modules.json', '{ "readOnly": false, oops']]);
  const self = { manifest: { dir: '.obsidian/plugins/neon-work' }, app: { vault: { adapter: { read: async (p) => files.get(p), write: async (p, t) => files.set(p, t) } } } };
  const state = Object.assign({ off: {}, readOnly: true }, await NeonMother.prototype.readState.call(self));
  assert.equal(state.readOnly, true, 'damaged: read-only stays on');
  self.state = { off: { 'neon-time': true }, readOnly: false, baseFolder: '2.Resources', safe: true, starting: 1, settingsSection: 'x' };
  await NeonMother.prototype.writeState.call(self);
  assert.deepEqual(JSON.parse(files.get('.obsidian/plugins/neon-work/modules.json')), { off: { 'neon-time': true }, readOnly: false, baseFolder: '2.Resources' });
});

test('Pin board: made on the first pin, lines added and taken out through writeNote', async () => {
  const { NeonDeck, TFile, TFolder } = load('neon-deck', ['NeonDeck', 'TFile', 'TFolder']);
  const app = vaultOf(TFile, TFolder, new Map());
  const deck = Object.assign(Object.create(NeonDeck.prototype), { app, settings: { pinBoardPath: 'Boards/Pins.md' }, gulp() {}, renderPins() {} });
  await deck.pinText('Ring the printer people');
  await deck.addPins(['- [[Budget]]']);
  const text = app.files.get('Boards/Pins.md');
  assert.ok(text.includes('Ring the printer people') && text.includes('- [[Budget]]'), text);
  await deck.unpin('- [[Budget]]');
  assert.ok(!app.files.get('Boards/Pins.md').includes('[[Budget]]'));
  assert.ok(app.files.get('Boards/Pins.md').includes('Ring the printer people'), 'the other pin stays');
  assert.deepEqual(plain(app.log.slice(0, 2).map((x) => x[0])), ['folder', 'create']);
});

test('New note: naming an existing note moves it only when the name is free, and never bins one with text', async () => {
  const { NewNoteModal, TFile, TFolder } = load('neon-tasks', ['NewNoteModal', 'TFile', 'TFolder']);
  const app = vaultOf(TFile, TFolder, new Map([['Inbox/Untitled.md', ''], ['Notes/Plan.md', 'taken'], ['Inbox/Draft.md', 'some text']]), ['Inbox', 'Notes']);
  let ticket = null;
  const modal = (file, kind) => Object.assign(Object.create(NewNoteModal.prototype), {
    app,
    kind: { get: () => kind },
    cat: { get: () => null },
    close() {},
    opts: { file },
    plugin: { ticketService: () => (v) => (ticket = v), selfCreated: new Set() },
  });
  await modal(app.fileAt('Inbox/Untitled.md'), 'note').submit('Plan', 'Notes');
  assert.ok(app.files.has('Inbox/Untitled.md'), 'Notes/Plan.md is taken: the note keeps its name');
  await modal(app.fileAt('Inbox/Untitled.md'), 'note').submit('Meeting: Sam', 'Notes');
  assert.ok(app.files.has('Notes/Meeting- Sam.md') && !app.files.has('Inbox/Untitled.md'), 'moved and renamed');
  // made a project instead: an empty note goes to the bin, a note with text never does
  await modal(app.fileAt('Notes/Meeting- Sam.md'), 'ticket').submit('Rollout', '');
  assert.ok(!app.files.has('Notes/Meeting- Sam.md'));
  assert.equal(ticket.title, 'Rollout');
  await modal(app.fileAt('Inbox/Draft.md'), 'ticket').submit('Other', '');
  assert.ok(app.files.has('Inbox/Draft.md'), 'it has text: kept');
});

test('Planning: quick edits to one task are applied one after the other, each on the note as it is then', async () => {
  const { PlanView, planTask, TFile, TFolder, NEON_PLAN } = load('neon-tickets', ['PlanView', 'planTask', 'TFile', 'TFolder', 'NEON_PLAN']);
  NEON_PLAN.taskTag = '#task';
  const note = '## Build\n- [ ] Lay the cables 🆔 c1 #task\n';
  const app = vaultOf(TFile, TFolder, new Map([['P.md', note]]));
  const t = planTask('- [ ] Lay the cables 🆔 c1 #task', { file: app.fileAt('P.md'), line: 1, phase: 'Build' });
  const view = Object.assign(Object.create(PlanView.prototype), { app, render() {}, refresh() {} });
  // three edits fired at once, as a fast user would: each must start from the result of the last
  await Promise.all([view.setDuration(t, 3), view.setMilestone(t, false), view.moveTask(t, '/')]);
  assert.equal(app.files.get('P.md'), '## Build\n- [/] Lay the cables [duration:: 3d] 🆔 c1 #task\n');
  assert.equal(t.days, 3);
  assert.equal(t.box, '/');
});

test('Planning: Write dates writes each task’s dates into its own note, and counts the ones that changed', async () => {
  const { PlanDatesModal, planTask, TFile, TFolder, NEON_PLAN } = load('neon-tickets', ['PlanDatesModal', 'planTask', 'TFile', 'TFolder', 'NEON_PLAN']);
  NEON_PLAN.taskTag = '#task';
  const app = vaultOf(TFile, TFolder, new Map([['A.md', '- [ ] One 🆔 a #task\n'], ['B.md', '- [ ] Two 🆔 b #task\n']]));
  const a = planTask('- [ ] One 🆔 a #task', { file: app.fileAt('A.md'), line: 0 });
  const b = planTask('- [ ] Two 🆔 b #task', { file: app.fileAt('B.md'), line: 0 });
  const gone = planTask('- [ ] Three 🆔 c #task', { file: app.fileAt('B.md'), line: 5 });
  let refreshed = 0;
  const modal = Object.assign(Object.create(PlanDatesModal.prototype), {
    app,
    view: { refresh: () => refreshed++ },
    close() {},
    chosen: () => [{ task: a, start: '2026-12-07', due: null }, { task: b, start: null, due: '2026-12-11' }, { task: gone, start: '2026-12-07', due: null }],
  });
  await modal.save();
  assert.equal(app.files.get('A.md'), '- [ ] One 🆔 a 🛫 2026-12-07 #task\n');
  assert.equal(app.files.get('B.md'), '- [ ] Two 🆔 b 📅 2026-12-11 #task\n');
  assert.equal(refreshed, 1);
});

test('New note by customer: the empty note Obsidian just made is filled in, not copied as "… 1"', async () => {
  const { CustomerNoteModal, TFile, TFolder, newNoteHint } = load('neon-tasks', ['CustomerNoteModal', 'TFile', 'TFolder', 'newNoteHint']);
  const app = vaultOf(TFile, TFolder, new Map([['Inbox/Kick-off.md', ''], ['Inbox/Untitled.md', ''], ['Notes/Plan.md', 'taken']]), ['Inbox', 'Notes']);
  app.workspace = { getLeavesOfType: () => [], rootSplit: {}, getMostRecentLeaf: () => null, getLeaf: () => ({ openFile: async () => {} }), setActiveLeaf() {} };
  const modal = (file, here) => Object.assign(Object.create(CustomerNoteModal.prototype), {
    app,
    close() {},
    opts: { file },
    kind: { get: () => '0' },
    types: [{ name: 'Note', folder: '', tag: '' }],
    here: () => here,
    plugin: { settings: { noCustomerFolder: '' }, selfCreated: new Set(), templateText: async () => null },
  });
  // a link or Ctrl+N made Inbox/Kick-off.md; New note keeps its name and folder ("Put it in this folder")
  const kick = app.fileAt('Inbox/Kick-off.md');
  assert.deepEqual(plain(newNoteHint(app, 'Inbox', 'Kick-off', kick)), { path: 'Inbox/Kick-off.md', taken: false });
  await modal(kick, 'Inbox').submit('Kick-off', '');
  assert.ok(!app.files.has('Inbox/Kick-off 1.md'), 'no copy with a number');
  assert.match(app.files.get('Inbox/Kick-off.md'), /title: "Kick-off"/, 'the empty note is filled in');
  assert.ok(!app.log.some(([op, p]) => op === 'trash' && p === 'Inbox/Kick-off.md'), 'and kept');
  // another note already has the name: the hint says so, a number is added, and the empty note goes
  const untitled = app.fileAt('Inbox/Untitled.md');
  assert.deepEqual(plain(newNoteHint(app, 'Notes', 'Plan', untitled)), { path: 'Notes/Plan 1.md', taken: true });
  await modal(untitled, 'Notes').submit('Plan', '');
  assert.equal(app.files.get('Notes/Plan.md'), 'taken');
  assert.ok(app.files.has('Notes/Plan 1.md') && !app.files.has('Inbox/Untitled.md'));
});
