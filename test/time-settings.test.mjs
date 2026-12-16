// Time on the declarative settings page: keys, wording, numbers and the side effects of each change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { load } from './load.mjs';

const T = load('neon-time', ['NeonTime', 'TIME_DEFAULTS']);
const plain = (x) => JSON.parse(JSON.stringify(x));
const K = vm.runInNewContext(fs.readFileSync(new URL('../src/kernel/settings-defs.js', import.meta.url), 'utf8') + '\n;({ settingsKeys, settingsLint })', {});
// every key the old Time tab set (its toggles, text fields and numSetting keys)
const OLD_KEYS = ['tracking', 'idleMin', 'workIdleH', 'dayHours', 'wrapLead', 'writeNotes', 'logFolder'];

function time(over = {}) {
  const p = Object.create(T.NeonTime.prototype);
  p.settings = Object.assign({}, plain(T.TIME_DEFAULTS), over);
  p.calls = [];
  p.saved = 0;
  p.saveSettings = async () => void p.saved++;
  p.setTracking = (v) => void p.calls.push(['tracking', v]);
  p.readmeSoon = () => void p.calls.push('readme');
  p.emit = () => void p.calls.push('emit');
  p.writeDay = (k, force) => void p.calls.push(['writeDay', force]);
  return p;
}
const all = (items) => items.flatMap((i) => [i, ...(i.items ? all(i.items) : [])]);

test('the items hold every key the old tab set, all real settings, lint clean, Advanced last', () => {
  const items = time().settingItems();
  const keys = K.settingsKeys(items);
  for (const k of OLD_KEYS) assert.ok(keys.includes(k), k);
  for (const k of keys) assert.ok(k in T.TIME_DEFAULTS, `${k} is a setting`);
  assert.deepEqual(plain(K.settingsLint(items)), []);
  assert.equal(items.at(-1).heading, 'Advanced');
  assert.deepEqual(plain(K.settingsKeys(items.at(-1).items)), ['writeNotes', 'logFolder']);
  assert.equal(items[0].heading, 'Tracking');
});

test('paths use the folder control; numbers carry their limits', () => {
  const by = Object.fromEntries(all(time().settingItems()).filter((i) => i.control).map((i) => [i.control.key, i.control]));
  assert.equal(by.logFolder.type, 'folder');
  assert.deepEqual([by.idleMin.type, by.idleMin.min, by.idleMin.max], ['number', 1, 120]);
  assert.deepEqual([by.workIdleH.min, by.workIdleH.max], [1, 12]);
  assert.deepEqual([by.dayHours.min, by.dayHours.max], [1, 16]);
  assert.deepEqual([by.wrapLead.min, by.wrapLead.max], [0, 240]);
});

test('the log note button writes today’s note now', () => {
  const p = time();
  const btn = all(p.settingItems()).find((i) => typeof i.action === 'function');
  assert.ok(btn);
  btn.action();
  assert.deepEqual(plain(p.calls), [['writeDay', true]]);
});

test('side effects: tracking, idle cutoff and the workday', async () => {
  const p = time();
  p.settingItems();
  await p.onSettingChanged('tracking', false);
  assert.deepEqual(plain(p.calls), [['tracking', false]]);
  p.calls.length = 0;
  p.settings.idleMin = 20;
  await p.onSettingChanged('idleMin', 20);
  assert.deepEqual(plain(p.calls), ['readme']);
  p.calls.length = 0;
  p.settings.dayHours = 7;
  await p.onSettingChanged('dayHours', 7);
  assert.deepEqual(plain(p.calls), ['emit', 'readme']);
  p.calls.length = 0;
  p.settings.workIdleH = 3;
  await p.onSettingChanged('workIdleH', 3);
  assert.deepEqual(plain(p.calls), []);
});

test('numbers: a cleared field (0) or an out-of-range entry keeps the last committed value; 0 is real for wrap up', async () => {
  const p = time({ idleMin: 30, wrapLead: 30 });
  p.settingItems();
  p.settings.idleMin = 0; // what the kernel stored for a cleared field
  await p.onSettingChanged('idleMin', 0);
  assert.equal(p.settings.idleMin, 30);
  p.settings.idleMin = 500;
  await p.onSettingChanged('idleMin', 500);
  assert.equal(p.settings.idleMin, 30);
  p.settings.idleMin = 45;
  await p.onSettingChanged('idleMin', 45);
  assert.equal(p.settings.idleMin, 45);
  p.settings.idleMin = 0;
  await p.onSettingChanged('idleMin', 0);
  assert.equal(p.settings.idleMin, 45, 'the last valid entry is the one kept');
  p.settings.wrapLead = 0;
  await p.onSettingChanged('wrapLead', 0);
  assert.equal(p.settings.wrapLead, 0);
  assert.ok(p.saved >= 3, 'a repaired value is saved');
});

test('the log folder is cleaned', async () => {
  const p = time();
  p.settingItems();
  p.settings.logFolder = '  Logs/Time/ ';
  await p.onSettingChanged('logFolder', '  Logs/Time/ ');
  assert.equal(p.settings.logFolder, 'Logs/Time');
  p.settings.logFolder = '  ';
  await p.onSettingChanged('logFolder', '  ');
  assert.equal(p.settings.logFolder, '');
});

test('no settings tab is left on the Time plugin', () => {
  const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.doesNotMatch(src('src/time/plugin.js'), /addSettingTab/);
  assert.doesNotMatch(src('src/time/settings.js'), /PluginSettingTab/);
});
