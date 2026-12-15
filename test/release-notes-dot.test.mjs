// 1.16: the Release notes button's dot (a newer version than the last notes opened) and where the window opens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const R = load('neon-deck', ['notesCmp', 'notesDot', 'notesStart', 'notesSeenAfter', 'releaseNotesList', 'DEFAULT_SETTINGS', 'helpNavKeys', 'dashHelpKey', 'HELP_NOTES_KEY', 'notesAutoOpen', 'notesYours']);

test('versions compare as numbers', () => {
  assert.ok(R.notesCmp('1.10.0', '1.9.0') > 0);
  assert.equal(R.notesCmp('1.15.1', '1.15.1'), 0);
});

test('the dot: only when the installed version is newer than the last notes opened', () => {
  assert.equal(R.notesDot('1.16.0', '1.15.1'), true);
  assert.equal(R.notesDot('1.15.1', '1.15.1'), false);
  assert.equal(R.notesDot('1.15.0', '1.16.0'), false); // a phone on an older build, synced from a newer one
  assert.equal(R.notesDot('1.16.0', ''), true); // updated from a version before this setting existed
});

test('the window opens at the installed version, else the newest it has', () => {
  assert.equal(R.notesStart([{ version: '1.15.1' }, { version: '1.15.0' }], '1.15.0'), '1.15.0');
  assert.equal(R.notesStart([{ version: '1.15.1' }], '1.16.0'), '1.15.1');
  assert.equal(R.notesStart([], '1.0.0'), '');
});

test('opening the notes never moves the last-seen version backwards', () => {
  assert.equal(R.notesSeenAfter('1.15.0', '1.16.0'), '1.16.0');
  assert.equal(R.notesSeenAfter('1.16.0', '1.15.1'), '1.16.0');
  assert.equal(R.notesSeenAfter('1.16.0', ''), '1.16.0');
});

test('no notes in a unit-test build, and the setting starts empty', () => {
  assert.equal(R.releaseNotesList().length, 0);
  assert.equal(R.DEFAULT_SETTINGS.notesSeen, '');
});

// A Dashboard module with a stand-in vault: what loadSettings saves for the release notes' last-seen version.
async function loaded(raw, { noMigration = false } = {}) {
  const M = load('neon-deck', ['NeonDeck', 'ND_VERSION']);
  const p = Object.create(M.NeonDeck.prototype);
  const saves = [];
  const vault = { configDir: '.obsidian', getAbstractFileByPath: () => null, adapter: { read: async () => { throw new Error('none'); }, exists: async () => false } };
  p.app = { vault, internalPlugins: { getPluginById: () => null, plugins: {} }, plugins: { plugins: {} }, workspace: {} };
  p.loadData = async () => (raw === null ? null : JSON.parse(JSON.stringify(raw)));
  p.saveData = async (d) => saves.push(JSON.parse(JSON.stringify(d)));
  await p.loadSettings();
  return { s: p.settings, saves, version: M.ND_VERSION };
}

test('a fresh install saves the installed version as seen (no dot), on its own', async () => {
  const { s, saves, version } = await loaded(null);
  assert.equal(s.notesSeen, version);
  assert.ok(saves.some((d) => d.notesSeen === version), 'notesSeen is saved');
});

test('an update from a version before the setting keeps it empty, so the dot shows', async () => {
  const { s } = await loaded({ settingsVersion: 3, theme: 'harbour', sortRule: 1, dailySeeded: true });
  assert.equal(s.notesSeen, '');
});

test("the help window: What's new comes after the README's topics, only when there are notes", () => {
  assert.equal(R.HELP_NOTES_KEY, 'whats-new');
  assert.deepEqual([...R.helpNavKeys({ overview: {}, dashboard: {} }, [{ version: '1.16.0' }])], ['overview', 'dashboard', 'whats-new']);
  assert.deepEqual([...R.helpNavKeys({ overview: {} }, [])], ['overview']);
});

test("the Dashboard's ? opens What's new while there is something new, else the Dashboard's help", () => {
  assert.equal(R.dashHelpKey(true), 'whats-new');
  assert.equal(R.dashHelpKey(false), 'dashboard');
});

test("What's new opens by itself once, the first time a dashboard is in view after an update", () => {
  assert.equal(R.notesAutoOpen(true, false, true), true); // something new, not shown yet, dashboard in view
  assert.equal(R.notesAutoOpen(true, true, true), false); // already shown since Obsidian started
  assert.equal(R.notesAutoOpen(true, false, false), false); // dashboard in a hidden tab: wait until it is shown
  assert.equal(R.notesAutoOpen(false, false, true), false); // nothing new
});

test('betas: the dot comes back for each new beta, and What\'s new opens at its draft notes', () => {
  assert.equal(R.notesDot('1.16.0-beta.8', '1.16.0-beta.7'), true);
  assert.equal(R.notesDot('1.16.0', '1.16.0-beta.9'), true); // the release after its betas
  assert.equal(R.notesDot('1.16.0-beta.7', '1.16.0'), false);
  assert.equal(R.notesStart([{ version: '1.16.0' }, { version: '1.15.0' }], '1.16.0-beta.7'), '1.16.0');
  assert.equal(R.notesYours('1.16.0', '1.16.0-beta.7'), ' (yours, beta 7)');
  assert.equal(R.notesYours('1.16.0', '1.16.0'), ' (yours)');
  assert.equal(R.notesYours('1.15.0', '1.16.0-beta.7'), '');
});
