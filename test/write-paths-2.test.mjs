// Code review step 7, finished: an older version's settings brought in, the time tracker's sessions, files dropped
// onto the Dashboard. Each with a stand-in vault; each checks nothing is overwritten.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load, loadKernel, utcMoment } from './load.mjs';

const plain = (x) => JSON.parse(JSON.stringify(x));

test('Kernel: an older version’s settings are copied in once, never over settings already there', async () => {
  const { NeonMother } = loadKernel(['NeonMother']);
  const files = new Map([['.obsidian/plugins/neon-time/data.json', '{"old":true}'], ['.obsidian/plugins/neon-tasks/data.json', '{"old":true}'], ['.obsidian/plugins/neon-work/tasks/data.json', '{"mine":true}']]);
  const dirs = new Set();
  const adapter = { exists: async (p) => files.has(p) || dirs.has(p), mkdir: async (p) => dirs.add(p), read: async (p) => files.get(p), write: async (p, t) => files.set(p, t) };
  const self = { app: { vault: { adapter, configDir: '.obsidian' } } };
  await NeonMother.prototype.adoptData.call(self, 'neon-time', '.obsidian/plugins/neon-work/time');
  assert.ok(dirs.has('.obsidian/plugins/neon-work/time'));
  assert.equal(files.get('.obsidian/plugins/neon-work/time/data.json'), '{"old":true}', 'copied in');
  assert.equal(files.get('.obsidian/plugins/neon-time/data.json'), '{"old":true}', 'the old file stays (copied, not moved)');
  await NeonMother.prototype.adoptData.call(self, 'neon-tasks', '.obsidian/plugins/neon-work/tasks');
  assert.equal(files.get('.obsidian/plugins/neon-work/tasks/data.json'), '{"mine":true}', 'settings already there are kept');
  await NeonMother.prototype.adoptData.call(self, 'neon-deck', '.obsidian/plugins/neon-work');
  assert.equal(files.size, 4, 'the Dashboard uses the plugin’s own data.json: nothing copied');
});

const T = load('neon-time', ['NeonTime', 'TFile'], { obsidian: { moment: utcMoment } });
const at = (s) => Date.parse(`${s}Z`);
function tracker() {
  const p = Object.assign(Object.create(T.NeonTime.prototype), {
    days: {},
    pending: new Map(),
    settings: { idleMin: 5 },
    changed() {},
    emit() {},
    updateStatus() {},
    addDone() {},
    app: { vault: { getAbstractFileByPath: () => null } },
  });
  return p;
}
const session = (path, start, last) => ({ path, name: path, cat: 'operations', jira: '', start: at(start), last: at(last) });

test('Time: a session past midnight is split, each day getting its own part', () => {
  const p = tracker();
  p.session = session('Notes/A.md', '2026-12-03T23:40:00', '2026-12-04T00:25:00');
  p.closeSession();
  const a = p.days['2026-12-03'].entries;
  const b = p.days['2026-12-04'].entries;
  assert.equal(a.length, 1);
  assert.equal(a[0].ms, 20 * 60000);
  assert.equal(a[0].end, at('2026-12-04T00:00:00'));
  assert.equal(b[0].ms, 25 * 60000);
  assert.equal(p.session, null);
});

test('Time: back on the same note within the idle time, the session joins the last entry', () => {
  const p = tracker();
  p.session = session('Notes/A.md', '2026-12-04T09:00:00', '2026-12-04T09:10:00');
  p.closeSession();
  p.session = session('Notes/A.md', '2026-12-04T09:13:00', '2026-12-04T09:20:00');
  p.closeSession();
  p.session = session('Notes/A.md', '2026-12-04T10:00:00', '2026-12-04T10:05:00'); // after the 5-minute idle limit: its own entry
  p.closeSession();
  const e = plain(p.days['2026-12-04'].entries.map((x) => [x.ms / 60000, x.end === at('2026-12-04T09:20:00')]));
  assert.deepEqual(e, [[17, true], [5, false]]);
});

test('Time: short glances add up, and become an entry once they reach a minute', () => {
  const p = tracker();
  p.session = session('Notes/B.md', '2026-12-04T11:00:00', '2026-12-04T11:00:30');
  p.closeSession();
  assert.equal(p.days['2026-12-04'].entries.length, 0);
  assert.equal(p.pending.get('Notes/B.md').ms, 30000);
  p.session = session('Notes/B.md', '2026-12-04T11:20:00', '2026-12-04T11:20:40');
  p.closeSession();
  assert.equal(p.days['2026-12-04'].entries.length, 1);
  assert.equal(p.days['2026-12-04'].entries[0].ms, 70000);
  assert.equal(p.pending.size, 0);
  // pausing saves what is left over
  p.session = session('Notes/C.md', '2026-12-04T12:00:00', '2026-12-04T12:00:20');
  p.closeSession();
  assert.deepEqual(plain([...p.flushPending()]), ['2026-12-04']);
  assert.equal(p.days['2026-12-04'].entries.length, 2);
});

test('Time: a note set to untracked mid-session keeps none of it', () => {
  const p = tracker();
  const f = Object.assign(Object.create(T.TFile.prototype), { path: 'Notes/Private.md', extension: 'md' });
  p.app.vault.getAbstractFileByPath = () => f;
  p.trackCat = () => null;
  p.pending.set('Notes/Private.md', { key: '2026-12-04', ms: 30000 });
  p.session = session('Notes/Private.md', '2026-12-04T09:00:00', '2026-12-04T09:30:00');
  p.closeSession();
  assert.equal(p.days['2026-12-04'], undefined);
  assert.equal(p.pending.size, 0);
});

test('Dashboard: dropped files and folders are copied in; a taken name gets a number, nothing is overwritten', async () => {
  const { NeonDeck } = load('neon-deck', ['NeonDeck']);
  const files = new Map([['Inbox/report.pdf', 'old'], ['Inbox/Photos', 'dir']]);
  const log = [];
  const app = {
    vault: {
      adapter: { exists: async (p) => files.has(p) },
      createBinary: async (p, data) => (log.push(p), files.set(p, data), { path: p }),
      createFolder: async (p) => (log.push(`${p}/`), files.set(p, 'dir')),
    },
  };
  const file = (name) => ({ name, arrayBuffer: async () => `bytes of ${name}` });
  const dirEntry = (name, children) => ({
    isDirectory: true,
    name,
    createReader: () => {
      let done = false;
      return { readEntries: (res) => res(done ? [] : ((done = true), children)) };
    },
  });
  const fileEntry = (name) => ({ isDirectory: false, name, file: (res) => res(file(name)) });
  const dt = {
    files: [file('report.pdf'), file('notes.docx'), file('Photos')],
    items: [{ webkitGetAsEntry: () => fileEntry('report.pdf') }, { webkitGetAsEntry: () => fileEntry('notes.docx') }, { webkitGetAsEntry: () => dirEntry('Photos', [fileEntry('a.jpg'), dirEntry('Raw', [fileEntry('b.raw')])]) }],
  };
  const deck = Object.assign(Object.create(NeonDeck.prototype), { app });
  const made = await deck.importFiles(dt, 'Inbox');
  assert.deepEqual(plain(log), ['Inbox/report 1.pdf', 'Inbox/notes.docx', 'Inbox/Photos 1/', 'Inbox/Photos 1/a.jpg', 'Inbox/Photos 1/Raw/', 'Inbox/Photos 1/Raw/b.raw']);
  assert.equal(files.get('Inbox/report.pdf'), 'old', 'the file already there is untouched');
  assert.deepEqual(plain(made.map((f) => f.path)), ['Inbox/report 1.pdf', 'Inbox/notes.docx'], 'only top-level files are handed back (to pin)');
  assert.ok(deck.placed.has('Inbox/Photos 1/a.jpg'), 'files of a dropped folder stay where they are');
});
