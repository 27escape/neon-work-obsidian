// Settings pages wait for a module to load, and say why a module is not running.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const o = JSON.parse(fs.readFileSync(new URL('../tools/files.json', import.meta.url), 'utf8'));
const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));
class Stub { addClass() {} empty() {} }

// ---- the page ----
function tabFor(plugin, mobile = false) {
  const ctx = {
    PluginSettingTab: class { constructor(app, p) { this.app = app; } update() {} },
    SettingPage: class {}, Modal: Stub, Setting: Stub, Notice: Stub,
    NEON_MODULES: [{ id: 'neon-deck', name: 'Dashboard', desc: 'd' }, { id: 'neon-tasks', name: 'Tasks', desc: 't' }, { id: 'neon-write', name: 'Write', desc: 'w' }],
    NEON_MOBILE: { on: mobile }, DESKTOP_ONLY_MODULES: new Set(['neon-write']), appName: () => 'Neon Work', versionLine() {},
    HelpModal: Stub, DetectModal: Stub, PathSuggest: null, PathSuggestBase: null, button() {},
  };
  vm.createContext(ctx);
  for (const f of ['src/kernel/settings-defs.js', 'src/kernel/detect.js', 'src/kernel/settings-page.js']) vm.runInContext(src(f), ctx);
  const tab = vm.runInContext('new NeonModulesTab({}, __p)', Object.assign(ctx, { __p: plugin }));
  return { tab, lint: (d) => plain(vm.runInContext('settingsLint', ctx)(d)) };
}
function plugin({ on = ['neon-deck', 'neon-tasks', 'neon-write'], safe = false, failed = {}, modules } = {}) {
  const items = () => [{ name: 'Task tag', control: { type: 'text', key: 'taskTag' } }];
  const mods = modules || new Map([['neon-tasks', { settings: {}, settingItems: items }]]);
  return {
    manifest: { id: 'neon-work', name: 'Neon Work', version: '1.0' }, app: {}, state: {}, modules: mods,
    failed: new Map(Object.entries(failed)), isOn: (id) => on.includes(id), safeMode: () => safe, local: () => null, setLocal() {},
  };
}
const section = (tab, name) => tab.getSettingDefinitions().find((d) => d.heading === 'Sections').items.find((s) => s.name === name);

test('a module that has not loaded its settings yet does not break the page', () => {
  const loading = { settingItems() { return this.settings.x; }, themeItems() { return this.settings.x; } }; // settings undefined, as before onload finishes
  const { tab } = tabFor(plugin({ modules: new Map([['neon-tasks', loading], ['neon-deck', loading], ['neon-write', loading]]) }));
  assert.doesNotThrow(() => tab.getSettingDefinitions());
  assert.deepEqual(plain(section(tab, 'Tasks').items.map((i) => i.name)), ['Use Tasks', 'Help for Tasks']);
  assert.ok(section(tab, 'Theme'));
});

test('Use row says why a module is not running: safe mode', () => {
  const { tab, lint } = tabFor(plugin({ safe: true, modules: new Map() }));
  const s = section(tab, 'Tasks');
  assert.equal(s.items[0].desc, 'Not running: safe mode is on.');
  assert.equal(s.displayValue(), 'Safe mode');
  assert.equal(s.status(), 'warning');
  assert.deepEqual(lint(tab.getSettingDefinitions()), []);
});

test('Use row says why a module is not running: it failed to start', () => {
  const { tab, lint } = tabFor(plugin({ modules: new Map(), failed: { 'neon-tasks': 'boom happened' } }));
  const s = section(tab, 'Tasks');
  assert.equal(s.items[0].desc, 'Not running: boom happened.');
  assert.equal(s.displayValue(), 'Not running');
  assert.equal(s.status(), 'warning');
  assert.deepEqual(lint(tab.getSettingDefinitions()), []);
});

test('a module that is switched off says Off; a running one says nothing', () => {
  const { tab } = tabFor(plugin({ on: [] }));
  const off = section(tab, 'Tasks');
  assert.equal(off.displayValue(), 'Off');
  assert.equal(off.status(), null);
  assert.match(off.items[0].desc, /tasks/i);
  const run = tabFor(plugin()).tab;
  const s = section(run, 'Tasks');
  assert.equal(s.displayValue(), '');
  assert.equal(s.status(), null);
  assert.doesNotMatch(s.items[0].desc, /Not running/);
});

test('desktop only: the Theme page says so on a phone', () => {
  const { tab, lint } = tabFor(plugin({ on: ['neon-deck'], modules: new Map() }), true);
  const theme = section(tab, 'Theme');
  const row = theme.items.find((i) => i.heading === 'In notes').items[0];
  assert.equal(row.desc, 'Desktop only.');
  assert.deepEqual(lint(tab.getSettingDefinitions()), []);
});

// ---- the kernel ----
class Component { register() {} registerEvent() {} registerDomEvent() {} registerInterval() {} addChild() {} }
class Plugin extends Component { constructor(app, manifest) { super(); this.app = app; this.manifest = manifest; } addSettingTab() {} addCommand() {} registerObsidianProtocolHandler() {} }
const obsidian = new Proxy({ Plugin, Component, Notice: class {}, moment: () => ({ format: () => 'x' }), normalizePath: (p) => p, debounce: (f) => f, getAllTags: () => [], Platform: {} }, { get: (t, k) => (k in t ? t[k] : Stub) });
const code = [...o.shared, ...o.kernel].map(src).join('\n') + '\n;const NEON_MODULES = [];\n;({ NeonMother })';
const { NeonMother } = vm.runInNewContext(code, { require: (r) => (r === 'obsidian' ? obsidian : {}), module: {}, window: { setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {} }, document: {}, console });

test('switching a module on: no throw while it loads; the page is redrawn once it has loaded and its items appear', async () => {
  const files = new Map();
  const app = { vault: { adapter: { read: async () => { throw new Error('ENOENT'); }, write: async (p, t) => files.set(p, t), exists: async () => true, mkdir: async () => {} }, configDir: '.obsidian', on() {}, getMarkdownFiles: () => [] }, metadataCache: { on() {}, offref() {} }, fileManager: {}, workspace: { onLayoutReady() {} }, loadLocalStorage: () => null, saveLocalStorage() {} };
  const p = new NeonMother(app, { id: 'neon-work', name: 'Neon Work', dir: '.obsidian/plugins/neon-work' });
  p.modules = new Map(); p.failed = new Map(); p.timing = []; p.enabled = new Set(); p.state = { off: {} }; p.guardedApp = app;
  p.hookSettingsSync = () => {}; p.hookViews = () => {}; p.adoptData = async () => {}; p.step = () => {};
  class Mod {
    async onload() { await Promise.resolve(); await Promise.resolve(); this.settings = { a: 1 }; }
    settingItems() { return [{ name: 'Alpha', control: { type: 'text', key: 'a' } }]; }
  }
  p.addChild = (c) => { p.loading = c.onload(); };
  const redraws = [];
  p.redrawSettings = () => redraws.push(p.modules.get('neon-tasks').settings ? 'loaded' : 'early');
  let started;
  assert.doesNotThrow(() => { started = p.start({ id: 'neon-tasks', name: 'Tasks', cls: Mod }); });
  await started;
  assert.deepEqual(redraws, [], 'not before the module has loaded');
  await p.loading;
  assert.deepEqual(redraws, ['loaded']);
});
