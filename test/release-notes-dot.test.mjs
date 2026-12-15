// 1.16: the Release notes button's dot (a newer version than the last notes opened) and where the window opens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const R = load('neon-deck', ['notesCmp', 'notesDot', 'notesStart', 'notesSeenAfter', 'releaseNotesList', 'DEFAULT_SETTINGS']);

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
