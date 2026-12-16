// Research on the declarative settings page: keys, wording, list actions and the side effects of each change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { load } from './load.mjs';

const R = load('neon-research', ['NeonResearch', 'NR_DEFAULTS']);
const plain = (x) => JSON.parse(JSON.stringify(x));
const K = vm.runInNewContext(fs.readFileSync(new URL('../src/kernel/settings-defs.js', import.meta.url), 'utf8') + '\n;({ settingsKeys, settingsLint })', {});
// every key the old tab set (the s.<key> = assignments and controls bound to s.<key> in the old settings.js); roots is the list
const OLD_KEYS = ['statusProperty', 'doneStatuses', 'noteTemplate', 'newStatus', 'newNoteTags', 'countAsWork', 'linkSuggest'];

function res(over = {}) {
  const p = Object.create(R.NeonResearch.prototype);
  p.settings = Object.assign({}, plain(R.NR_DEFAULTS), { roots: [] }, over);
  p.saved = 0;
  p.emitted = 0;
  p.hints = 0;
  p.redrawn = 0;
  p.saveSettings = async () => void p.saved++;
  p.soon = 0;
  p.saveSoon = () => void p.soon++; // the debounced save
  p.emitSoon = () => void p.emitted++;
  p.updateLinkHint = () => void p.hints++;
  p.redraw = () => void p.redrawn++;
  return p;
}
const all = (items) => items.flatMap((i) => [i, ...(i.items ? all(i.items) : [])]);
const sections = (p) => all(p.settingItems()).find((i) => i.heading === 'Sections');
const chain = (box) => {
  const c = { setPlaceholder: () => c, setValue: () => c, onChange: (f) => ((box.push(f)), c), setIcon: () => c };
  return c;
};

test('the items hold every key the old tab set, all real settings, lint clean', () => {
  const p = res();
  const items = p.settingItems();
  const keys = K.settingsKeys(items);
  for (const k of OLD_KEYS) assert.ok(keys.includes(k), k);
  for (const k of keys) assert.ok(k in R.NR_DEFAULTS, `${k} is a setting`);
  assert.deepEqual(plain(K.settingsLint(items)), []);
  assert.equal(items.at(-1).heading, 'Advanced');
  assert.equal(items.filter((i) => i.heading === 'Advanced').length, 1);
  assert.ok(K.settingsKeys(items.at(-1).items).includes('statusProperty'));
  assert.equal(sections(p).type, 'list');
});

test('a section row edits the stored object: name falls back to the folder, path is cleaned and rescans', async () => {
  const p = res({ roots: [{ name: 'A', path: 'Learn/A' }, { name: 'B', path: 'Learn/B' }] });
  const items = sections(p).items;
  assert.equal(items.length, 2);
  const fns = [];
  const setting = { setClass() {}, addText: (f) => f(chain(fns)) };
  items[1].render(setting);
  const before = p.saved;
  fns[0]('  New name ');
  fns[0]('  New name 2');
  fns[0]('  New name ');
  assert.equal(p.saved, before, 'name keystrokes never save directly');
  assert.equal(p.soon, 3, 'they go through the debounced save');
  assert.equal(p.settings.roots[1].name, 'New name');
  fns[0]('   ');
  assert.equal(p.settings.roots[1].name, 'B');
  fns[1](' Learn/C ');
  assert.equal(p.settings.roots[1].path, 'Learn/C');
  fns[1]('  ');
  assert.equal(p.settings.roots[1].path, 'Learn/C');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(p.settings.root, 'Learn/A');
  assert.ok(p.saved >= 1);
  assert.ok(p.emitted >= 1);
  assert.ok(p.hints >= 1);
});

test('deleting a section keeps activeRoot in range, saves and redraws; the others stay', async () => {
  const p = res({ roots: [{ name: 'A', path: 'a' }, { name: 'B', path: 'b' }], activeRoot: 1 });
  await sections(p).onDelete(1);
  assert.deepEqual(plain(p.settings.roots), [{ name: 'A', path: 'a' }]);
  assert.equal(p.settings.activeRoot, 0);
  assert.equal(p.settings.root, 'a');
  assert.ok(p.saved >= 1);
  assert.equal(p.redrawn, 1);
  await sections(p).onDelete(0);
  assert.deepEqual(plain(p.settings.roots), []);
  assert.equal(p.settings.root, '');
});

test('add section opens the picker, which redraws when done', async () => {
  const p = res();
  p.app = {};
  let modal;
  p.openSectionPicker = (after) => ((modal = { after }), modal);
  sections(p).addItem.action();
  assert.ok(modal);
  modal.after();
  assert.equal(p.redrawn, 1);
});

test('status property is cleaned and re-reads notes; done statuses re-read notes', async () => {
  const p = res();
  p.settings.statusProperty = '  ';
  await p.onSettingChanged('statusProperty', '  ');
  assert.equal(p.settings.statusProperty, 'status');
  assert.equal(p.emitted, 1);
  p.settings.statusProperty = ' state ';
  await p.onSettingChanged('statusProperty', ' state ');
  assert.equal(p.settings.statusProperty, 'state');
  await p.onSettingChanged('doneStatuses', 'done');
  assert.equal(p.emitted, 3);
});

test('new-note settings are cleaned and only save', async () => {
  const p = res();
  p.settings.noteTemplate = ' t.md ';
  await p.onSettingChanged('noteTemplate', ' t.md ');
  assert.equal(p.settings.noteTemplate, 't.md');
  p.settings.newStatus = ' init ';
  await p.onSettingChanged('newStatus', ' init ');
  assert.equal(p.settings.newStatus, 'init');
  await p.onSettingChanged('newNoteTags', 'a, b');
  await p.onSettingChanged('countAsWork', false);
  assert.equal(p.emitted, 0);
  assert.equal(p.hints, 0);
});

test('link suggestions toggle refreshes the status bar hint', async () => {
  const p = res();
  await p.onSettingChanged('linkSuggest', false);
  assert.equal(p.hints, 1);
});

test('the template note is a file picker limited to markdown notes', () => {
  const item = all(res().settingItems()).find((i) => i.control && i.control.key === 'noteTemplate');
  assert.equal(item.control.type, 'file');
  assert.equal(item.control.filter({ extension: 'md' }), true);
  assert.equal(item.control.filter({ extension: 'png' }), false);
});

test('research styles hide the info column of a section row', () => {
  const css = fs.readFileSync(new URL('../src/research/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.nr-set-row \.setting-item-info\s*\{\s*display:\s*none/);
});
