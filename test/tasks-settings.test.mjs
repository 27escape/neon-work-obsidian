// Tasks on the declarative settings page: the items, their keys, the wording, the list actions and the side effects.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { load } from './load.mjs';

const T = load('neon-tasks', ['NeonTasks', 'TASKS_DEFAULTS', 'NEON_PLAN']);
const plain = (x) => JSON.parse(JSON.stringify(x));
const K = vm.runInNewContext(fs.readFileSync(new URL('../src/kernel/settings-defs.js', import.meta.url), 'utf8') + '\n;({ settingsKeys, settingsLint })', {});
// every key the old tab set (from its s.<key> = assignments)
const OLD_KEYS = ['taskTag', 'projectTasks', 'carryDays', 'stampDone', 'showTimeline', 'quickTasksPath', 'noCustomerFolder', 'askOnCreate', 'showNoCategoryBar'];

function tasks(over = {}) {
  const p = Object.create(T.NeonTasks.prototype);
  p.settings = Object.assign({}, plain(T.TASKS_DEFAULTS), { noteTypes: [{ name: 'Note', folder: '{group}' }, { name: 'Meeting', folder: '{group}/Meetings' }] }, over);
  p.saved = 0;
  p.emitted = 0;
  p.bars = 0;
  p.saveSettings = async () => void p.saved++;
  p.emit = () => void p.emitted++;
  p.updateBar = () => void p.bars++;
  p.redraw = () => {};
  return p;
}
const all = (items) => items.flatMap((i) => [i, ...(i.items ? all(i.items) : [])]);
const find = (p, heading) => all(p.settingItems()).find((i) => i.heading === heading);
const tick = () => new Promise((r) => setTimeout(r, 0));

test('the items hold every key the old tab set, all real settings, lint clean', () => {
  const p = tasks();
  const keys = K.settingsKeys(p.settingItems());
  for (const k of OLD_KEYS) assert.ok(keys.includes(k), k);
  for (const k of keys) assert.ok(k in T.TASKS_DEFAULTS, `${k} is a setting`);
  assert.deepEqual(plain(K.settingsLint(p.settingItems())), []);
  assert.equal(all(p.settingItems()).filter((i) => i.type === 'list').map((i) => i.heading)[0], 'Note kinds');
});

test('a task tag change is cleaned, synced to the plans and rescans', async () => {
  const p = tasks();
  p.settings.taskTag = 'task,  #todo';
  await p.onSettingChanged('taskTag', 'task,  #todo');
  assert.equal(p.settings.taskTag, '#task, #todo');
  assert.equal(T.NEON_PLAN.taskTag, '#task, #todo');
  assert.equal(p.emitted, 1);
});

test('project tasks, Todo note, carry-over and the reminder bar', async () => {
  const p = tasks();
  await p.onSettingChanged('projectTasks', 'weird');
  assert.equal(p.settings.projectTasks, 'none');
  assert.equal(p.emitted, 1);
  p.settings.quickTasksPath = ' Todo.md ';
  await p.onSettingChanged('quickTasksPath', ' Todo.md ');
  assert.equal(p.settings.quickTasksPath, 'Todo.md');
  assert.equal(p.emitted, 2);
  p.settings.carryDays = 500;
  await p.onSettingChanged('carryDays', 500);
  assert.equal(p.settings.carryDays, 90);
  await p.onSettingChanged('showNoCategoryBar', true);
  assert.equal(p.bars, 1);
});

test('note kinds: add, delete (keeping one), reorder', async () => {
  const p = tasks();
  find(p, 'Note kinds').addItem.action();
  await tick();
  assert.equal(p.settings.noteTypes.length, 3);
  assert.deepEqual(plain(p.settings.noteTypes[2]), { name: '', folder: '{group}', template: '', tag: '', person: false });
  find(p, 'Note kinds').onReorder(2, 0);
  await tick();
  assert.equal(p.settings.noteTypes[0].name, '');
  find(p, 'Note kinds').onDelete(0);
  await tick();
  assert.deepEqual(plain(p.settings.noteTypes.map((t) => t.name)), ['Note', 'Meeting']);
  const one = tasks({ noteTypes: [{ name: 'Only' }] });
  find(one, 'Note kinds').onDelete(0);
  await tick();
  assert.equal(one.settings.noteTypes.length, 1);
  assert.ok(p.saved >= 3);
});

// a fake Setting that records what the row's controls do
function renderRow(item) {
  const h = {};
  const chain = { setPlaceholder: () => chain, setValue: () => chain, setTooltip: () => chain, onChange: (f) => ((h.change = f), chain) };
  const setting = { setClass() {}, addText: (f) => (f(chain), (h.change0 = h.change)), addToggle: (f) => (f(chain), (h.change0 = h.change)) };
  item.render(setting);
  return h.change0;
}
const kindPage = (p, i) => find(p, 'Note kinds').items[i];

test('each note kind is a page: name, folder as its value, one control per row', () => {
  const p = tasks();
  const pg = kindPage(p, 1);
  assert.equal(pg.type, 'page');
  assert.equal(pg.name, 'Meeting');
  assert.equal(pg.displayValue(), '{group}/Meetings');
  assert.deepEqual(plain(pg.items.map((r) => r.name)), ['Name', 'Folder', 'Template', 'Tag', 'Person']);
  for (const r of pg.items) assert.ok(typeof r.render === 'function' && r.desc && r.desc.length <= 120, r.name);
  assert.deepEqual(plain(K.settingsLint(p.settingItems())), []);
  assert.notEqual(kindPage(p, 0).id, pg.id);
});

test('kind page rows edit the stored kind', () => {
  const p = tasks();
  const pg = kindPage(p, 1);
  const [name, folder, template, tag, person] = pg.items.map(renderRow);
  name(' Call ');
  folder(' {group}/Calls ');
  template(' T.md ');
  tag('#mtg');
  person(true);
  assert.deepEqual(plain(p.settings.noteTypes[1]), { name: 'Call', folder: '{group}/Calls', template: 'T.md', tag: 'mtg', person: true });
});

test('clearing the first kind’s name and typing keeps the second kind as it was', () => {
  const p = tasks();
  const rows = p.settingItems() && kindPage(p, 0).items.map(renderRow);
  rows[0]('');
  rows[0]('N');
  rows[0]('Notes');
  assert.equal(p.settings.noteTypes[0].name, 'Notes');
  assert.deepEqual(plain(p.settings.noteTypes[1]), { name: 'Meeting', folder: '{group}/Meetings' });
});

test('carry-over: an empty or non-numeric entry keeps the previous value', async () => {
  const p = tasks({ carryDays: 7 });
  p.settingItems();
  for (const bad of [null, '', 'abc', NaN, undefined]) {
    p.settings.carryDays = bad;
    await p.onSettingChanged('carryDays', bad);
    assert.equal(p.settings.carryDays, 7, String(bad));
  }
  p.settings.carryDays = 0;
  await p.onSettingChanged('carryDays', 0);
  assert.equal(p.settings.carryDays, 0);
  p.settings.carryDays = null;
  await p.onSettingChanged('carryDays', null);
  assert.equal(p.settings.carryDays, 0);
});
