// A debounced settings save that is still waiting is written when the module unloads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

// a debounce like Obsidian's: it has cancel(), and it fires only when the test says so
function makeDebounce() {
  const made = [];
  const debounce = (fn) => {
    const d = () => void (d.pending = true);
    d.pending = false;
    d.cancel = () => ((d.pending = false), d);
    d.fn = fn;
    made.push(d);
    return d;
  };
  return { debounce, made };
}
const noApp = {};

test('Tasks: an edit, then unload, then the settings are saved', async () => {
  const { debounce } = makeDebounce();
  const T = load('neon-tasks', ['NeonTasks', 'TASKS_DEFAULTS'], { obsidian: { debounce } });
  const p = Object.create(T.NeonTasks.prototype);
  p.app = noApp;
  p.settings = { noteTypes: [] };
  p.redraw = () => {};
  let saved = 0;
  p.saveSettings = async () => void saved++;
  p.settingItems();
  p.saveSoon(); // an edit
  assert.equal(saved, 0);
  p.onunload();
  assert.equal(p.saveSoon.pending, false, 'the timer is cancelled');
  assert.equal(saved, 1);
});

test('People: an edit, then unload, then the settings are saved', async () => {
  const { debounce } = makeDebounce();
  const P = load('neon-people', ['NeonPeople', 'NP_DEFAULTS'], { obsidian: { debounce } });
  const p = Object.create(P.NeonPeople.prototype);
  p.app = noApp;
  p.settings = JSON.parse(JSON.stringify(P.NP_DEFAULTS));
  let saved = 0;
  p.saveSettings = async () => void saved++;
  p.settingItems();
  p.saveSoon();
  p.onunload();
  assert.equal(p.saveSoon.pending, false);
  assert.equal(saved, 1);
});

test('Research: a folder edit, then unload, then the settings are saved', async () => {
  const { debounce } = makeDebounce();
  const R = load('neon-research', ['NeonResearch'], { obsidian: { debounce } });
  const p = Object.create(R.NeonResearch.prototype);
  p.app = noApp;
  p.settings = { roots: [{ path: 'a' }] };
  let saved = 0;
  p.saveSettings = async () => void saved++;
  p.rescanSoon();
  p.onunload();
  assert.equal(p._rescan.pending, false);
  assert.equal(saved, 1);
});

test('nothing pending: unload saves nothing extra and does not throw', () => {
  const { debounce } = makeDebounce();
  const T = load('neon-tasks', ['NeonTasks'], { obsidian: { debounce } });
  const p = Object.create(T.NeonTasks.prototype);
  p.app = noApp;
  assert.doesNotThrow(() => p.onunload());
});
