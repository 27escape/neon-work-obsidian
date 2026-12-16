// The declarative settings helpers: prefixing control keys, routing a key to its owner, linting names and descriptions.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const K = vm.runInNewContext(src('src/kernel/settings-defs.js') + '\n;({ settingsPrefix, settingsRoute, settingsLint, settingsKeys })', {});
const plain = (x) => JSON.parse(JSON.stringify(x));

const sample = () => [
  { name: 'A', control: { type: 'toggle', key: 'x' } },
  { type: 'group', heading: 'G', items: [{ name: 'B', control: { type: 'text', key: 'y' } }] },
  { type: 'page', name: 'P', items: [{ type: 'list', heading: 'L', items: [{ name: 'C', control: { type: 'text', key: 'z' } }] }] },
];

test('settingsPrefix prefixes every control key, deep, without touching the input', () => {
  const input = sample();
  const out = K.settingsPrefix(input, 'neon-tasks');
  assert.deepEqual(plain(K.settingsKeys(out)), ['neon-tasks.x', 'neon-tasks.y', 'neon-tasks.z']);
  assert.deepEqual(plain(input), plain(sample()));
});

test('settingsPrefix keeps functions', () => {
  const f = () => {};
  const out = K.settingsPrefix([{ name: 'Go', action: f }], 'm');
  assert.equal(out[0].action, f);
});

test('settingsRoute splits owner and key', () => {
  assert.deepEqual(plain(K.settingsRoute('neon-people.every')), { owner: 'neon-people', key: 'every' });
  assert.deepEqual(plain(K.settingsRoute('kernel.readOnly')), { owner: 'kernel', key: 'readOnly' });
  assert.deepEqual(plain(K.settingsRoute('kernel.on.neon-time')), { owner: 'kernel', key: 'on.neon-time' });
  assert.equal(K.settingsRoute('nodot'), null);
});

test('settingsLint flags what the guidelines forbid and passes what they allow', () => {
  const bad = K.settingsLint([
    { name: 'Task Tag' },
    { type: 'group', heading: 'Tasks settings', items: [] },
    { name: 'Long', desc: 'x'.repeat(130) },
    { name: 'Two', desc: 'One. Two.' },
    { name: 'Notes', control: { type: 'textarea', key: 'n' } },
  ]);
  assert.equal(bad.length, 5, bad.join('\n'));
  const good = K.settingsLint([{ name: 'Task tag' }, { name: 'Use People' }, { name: 'Help for Planning' }, { name: 'Read-only', desc: 'Only reads your vault.' }]);
  assert.deepEqual(plain(good), []);
});

test('settingsLint allows a textarea below the top level', () => {
  assert.deepEqual(plain(K.settingsLint([{ type: 'page', name: 'P', items: [{ name: 'Notes', control: { type: 'textarea', key: 'n' } }] }])), []);
});

// the kernel tab, with the real kernel files in a sandbox
const files = ['src/kernel/settings-defs.js', 'src/kernel/detect.js', 'src/kernel/settings-page.js'];
class Stub {
  addClass() {}
  empty() {}
}
function tabFor(plugin) {
  const ctx = {
    PluginSettingTab: class { constructor(app, p) { this.app = app; } update() { this.updated = (this.updated || 0) + 1; } },
    SettingPage: class {},
    Modal: Stub, Setting: Stub, Notice: Stub, NEON_MODULES: [{ id: 'neon-tasks', name: 'Tasks', desc: 'Your tasks' }, { id: 'neon-time', name: 'Time', desc: 'Time tracking' }],
    NEON_MOBILE: { on: false }, DESKTOP_ONLY_MODULES: new Set(['neon-time']), appName: () => 'Neon Work', versionLine() {}, HelpModal: class { constructor(a, k) { ctx.helped = k; } open() {} },
    DetectModal: class { constructor() { ctx.detected = true; } open() {} }, PathSuggest: null, PathSuggestBase: null, button() {}, Notice2: Stub,
  };
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(src(f), ctx);
  const tab = vm.runInContext('new NeonModulesTab({}, __p)', Object.assign(ctx, { __p: plugin }));
  return { tab, ctx };
}
const fakePlugin = (over = {}) => {
  const calls = [];
  const child = { settings: { taskTag: '#task' }, async saveSettings() { calls.push('save'); }, onSettingChanged: (k, v) => calls.push(['changed', k, v]), settingItems: () => [{ name: 'Task tag', control: { type: 'text', key: 'taskTag' } }] };
  return Object.assign({
    manifest: { id: 'neon-work', name: 'Neon Work', version: '1.0' }, app: {}, state: { readOnly: true }, modules: new Map([['neon-tasks', child]]), calls,
    isOn: (id) => id === 'neon-tasks', setOn: async (id, v) => calls.push(['on', id, v]), safeMode: () => false, setSafe: async (v) => calls.push(['safe', v]),
    setReadOnly: async (v) => calls.push(['ro', v]), setBaseFolder: async (v) => calls.push(['base', v]), local: () => null, setLocal() {},
  }, over);
};

test('the tab: main page, a page per module, converted modules give their items, the lint is clean', () => {
  const { tab } = tabFor(fakePlugin());
  const defs = tab.getSettingDefinitions();
  assert.deepEqual(plain(settingsLint(defs)), []);
  const sections = defs.find((d) => d.heading === 'Sections').items;
  assert.deepEqual(plain(sections.map((s) => s.name)), ['Tasks', 'Time']);
  const tasks = sections[0];
  assert.deepEqual(plain(settingsKeys(tasks.items)), ['kernel.on.neon-tasks', 'neon-tasks.taskTag']);
  assert.equal(tasks.items[0].name, 'Use Tasks');
  assert.equal(tasks.items.at(-1).name, 'Help for Tasks');
  assert.equal(tasks.displayValue(), '');
  assert.equal(sections[1].displayValue(), 'Off');
  assert.deepEqual(plain(sections[1].items.map((i) => i.name)), ['Use Time', 'Help for Time']); // off: the switch and the help
});

function settingsKeys(items) { return K.settingsKeys(items); }
function settingsLint(items) { return K.settingsLint(items); }

test('the tab: time is hidden on a phone', () => {
  const { tab, ctx } = tabFor(fakePlugin());
  ctx.NEON_MOBILE.on = true;
  const time = tab.getSettingDefinitions().find((d) => d.heading === 'Sections').items[1];
  assert.equal(time.visible(), false);
});

test('the tab: values route to the kernel and to the module', async () => {
  const p = fakePlugin();
  const { tab } = tabFor(p);
  assert.equal(tab.getControlValue('kernel.readOnly'), true);
  assert.equal(tab.getControlValue('kernel.on.neon-tasks'), true);
  assert.equal(tab.getControlValue('kernel.on.neon-time'), false);
  assert.equal(tab.getControlValue('neon-tasks.taskTag'), '#task');
  assert.equal(tab.getControlValue('neon-time.nothing'), undefined);
  await tab.setControlValue('kernel.readOnly', false);
  await tab.setControlValue('kernel.baseFolder', '2.Resources');
  await tab.setControlValue('kernel.safeMode', true);
  await tab.setControlValue('kernel.on.neon-time', true);
  assert.equal(tab.updated, 1); // redrawn after a switch
  await tab.setControlValue('neon-tasks.taskTag', '#todo');
  await tab.setControlValue('neon-time.x', 1); // not running: ignored
  assert.deepEqual(plain(p.calls), [['ro', false], ['base', '2.Resources'], ['safe', true], ['on', 'neon-time', true], 'save', ['changed', 'taskTag', '#todo']]);
  assert.equal(p.modules.get('neon-tasks').settings.taskTag, '#todo');
});

test('the real Use rows: one short sentence each, lint clean', () => {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src('src/kernel/settings-defs.js') + src('src/kernel/settings-page.js').split('class NeonModulesTab')[0] + ';this.U = SECTION_USE; this.L = SECTION_LABEL;', ctx);
  const ids = Object.keys(plain(ctx.L));
  assert.equal(ids.length, 7);
  for (const id of ids) assert.ok(ctx.U[id], id);
  assert.deepEqual(plain(K.settingsLint(ids.map((id) => ({ name: `Use ${ctx.L[id]}`, desc: ctx.U[id] })))), []);
});

test('a module whose change handler fails does not break the page', async () => {
  const p = fakePlugin();
  p.modules.get('neon-tasks').onSettingChanged = async () => { throw new Error('boom'); };
  const { tab, ctx } = tabFor(p);
  ctx.console = { error() {} };
  await tab.setControlValue('neon-tasks.taskTag', '#x');
  assert.equal(p.modules.get('neon-tasks').settings.taskTag, '#x');
});

test('a module can answer and store a value itself (getSettingValue / setSettingValue)', async () => {
  const p = fakePlugin();
  const child = p.modules.get('neon-tasks');
  const own = {};
  child.getSettingValue = (k) => (k === 'taskTag' ? own.tag : undefined);
  child.setSettingValue = async (k, v) => (k === 'taskTag' ? ((own.tag = v), true) : false);
  const { tab } = tabFor(p);
  await tab.setControlValue('neon-tasks.taskTag', '#mine');
  assert.equal(own.tag, '#mine');
  assert.equal(child.settings.taskTag, '#task', 'not written to settings: the module kept it');
  assert.equal(tab.getControlValue('neon-tasks.taskTag'), '#mine');
  assert.ok(!p.calls.includes('save'), 'the module saved it, not the kernel');
  assert.deepEqual(plain(p.calls.at(-1)), ['changed', 'taskTag', '#mine'], 'the change handler still runs');
  own.tag = undefined; // an undefined answer falls back to the settings
  assert.equal(tab.getControlValue('neon-tasks.taskTag'), '#task');
});

test('every module gives settingItems, and the kernel tab is the only PluginSettingTab left', () => {
  for (const dir of ['deck', 'tasks', 'tickets', 'research', 'time', 'write', 'people']) {
    assert.match(src(`src/${dir}/settings.js`), /settingItems\(\)/, dir);
    assert.doesNotMatch(src(`src/${dir}/plugin.js`), /addSettingTab/, dir);
  }
  const tabs = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(new URL(`../${d}`, import.meta.url), { withFileTypes: true })) {
      const f = `${d}/${e.name}`;
      if (e.isDirectory()) walk(f);
      else if (f.endsWith('.js') && /extends\s+PluginSettingTab/.test(src(f))) tabs.push(f);
    }
  };
  walk('src');
  assert.deepEqual(tabs, ['src/kernel/settings-page.js']);
  assert.doesNotMatch(src('src/kernel/settings-page.js'), /LegacySettingsPage/);
  assert.doesNotMatch(src('src/kernel/mother.js'), /moduleTabs/);
  assert.equal(fs.existsSync(new URL('../src/kernel/settings-groups.js', import.meta.url)), false);
});
