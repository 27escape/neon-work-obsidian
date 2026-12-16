// Theme (was Write): Write's items, and the kernel's Theme page built from the Dashboard's and Write's.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { load } from './load.mjs';

const W = load('neon-write', ['NeonWrite', 'NW_DEFAULTS']);
const plain = (x) => JSON.parse(JSON.stringify(x));
const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const K = vm.runInNewContext(src('src/kernel/settings-defs.js') + '\n;({ settingsKeys, settingsLint })', {});
// every key the old Write tab set
const OLD_KEYS = ['liftedWindow', 'themeFonts', 'styledTables', 'limeDividers', 'notePattern', 'patternOpacity'];

function write(over = {}) {
  const p = Object.create(W.NeonWrite.prototype);
  p.settings = Object.assign({}, plain(W.NW_DEFAULTS), over);
  p.calls = [];
  p.applyLook = () => void p.calls.push('look');
  p.mountNotePattern = () => void p.calls.push('mount');
  p.applyPatternOpacity = () => void p.calls.push('opacity');
  return p;
}

test('Write’s items hold every key the old tab set, all real settings, lint clean', () => {
  const items = write().settingItems();
  const keys = K.settingsKeys(items);
  for (const k of OLD_KEYS) assert.ok(keys.includes(k), k);
  for (const k of keys) assert.ok(k in W.NW_DEFAULTS, `${k} is a setting`);
  assert.deepEqual(plain(K.settingsLint(items)), []);
  const slider = items.find((i) => i.control && i.control.key === 'patternOpacity').control;
  assert.deepEqual([slider.type, slider.min, slider.max, slider.step], ['slider', 5, 100, 5]);
});

test('side effects: the look, the pattern and its strength', async () => {
  const p = write();
  for (const k of ['liftedWindow', 'themeFonts', 'styledTables', 'limeDividers']) await p.onSettingChanged(k, true);
  assert.deepEqual(plain(p.calls), ['look', 'look', 'look', 'look']);
  p.calls.length = 0;
  await p.onSettingChanged('notePattern', false);
  await p.onSettingChanged('patternOpacity', 50);
  assert.deepEqual(plain(p.calls), ['mount', 'opacity']);
});

test('no settings tab is left on the Write plugin', () => {
  assert.doesNotMatch(src('src/write/plugin.js'), /addSettingTab/);
  assert.doesNotMatch(src('src/write/settings.js'), /PluginSettingTab/);
});

// the kernel tab with the real kernel files
class Stub { addClass() {} empty() {} }
function tabFor(plugin, mobile = false) {
  const ctx = {
    PluginSettingTab: class { constructor(app, p) { this.app = app; } update() { this.updated = (this.updated || 0) + 1; } },
    SettingPage: class {}, Modal: Stub, Setting: Stub, Notice: Stub,
    NEON_MODULES: [{ id: 'neon-deck', name: 'Dashboard', desc: 'd' }, { id: 'neon-time', name: 'Time', desc: 't' }, { id: 'neon-write', name: 'Write', desc: 'w' }],
    NEON_MOBILE: { on: mobile }, DESKTOP_ONLY_MODULES: new Set(['neon-time', 'neon-write']), appName: () => 'Neon Work', versionLine() {},
    HelpModal: class { constructor(a, k) { ctx.helped = k; } open() {} }, DetectModal: Stub, PathSuggest: null, PathSuggestBase: null, button() {},
  };
  vm.createContext(ctx);
  for (const f of ['src/kernel/settings-defs.js', 'src/kernel/detect.js', 'src/kernel/settings-page.js']) vm.runInContext(src(f), ctx);
  return { tab: vm.runInContext('new NeonModulesTab({}, __p)', Object.assign(ctx, { __p: plugin })), ctx };
}
function plugin({ deckOn = true, writeOn = true } = {}) {
  const calls = [];
  const deck = {
    settings: { theme: 'x' }, async saveSettings() { calls.push('deck-save'); },
    themeItems: () => [{ name: 'Palette', control: { type: 'dropdown', key: 'theme', options: {} } }],
    settingItems: () => [{ type: 'group', heading: 'Look', items: [{ name: 'Your name', control: { type: 'text', key: 'name' } }] }],
    getSettingValue: (k) => (k === 'theme' ? 'ember' : undefined),
    setSettingValue: async (k, v) => (k === 'theme' ? (calls.push(['deck-set', k, v]), true) : false),
    onSettingChanged: (k, v) => calls.push(['deck-changed', k, v]),
  };
  const wr = { settings: { liftedWindow: true }, async saveSettings() { calls.push('write-save'); }, onSettingChanged: (k, v) => calls.push(['write-changed', k, v]), settingItems: () => [{ name: 'Lifted writing window', control: { type: 'toggle', key: 'liftedWindow' } }] };
  const on = { 'neon-deck': deckOn, 'neon-write': writeOn };
  return {
    manifest: { id: 'neon-work', name: 'Neon Work', version: '1.0' }, app: {}, state: { readOnly: true }, calls,
    modules: new Map([['neon-deck', deck], ['neon-write', wr], ['neon-time', { settings: {}, settingItems: () => [] }]]),
    isOn: (id) => !!on[id], setOn: async () => {}, safeMode: () => false, local: () => null, setLocal() {},
  };
}
const sections = (tab) => tab.getSettingDefinitions().find((d) => d.heading === 'Sections').items;

test('the Theme page: Palette and pattern from the Dashboard, then In notes with Write’s items, then Help', () => {
  const { tab } = tabFor(plugin());
  const theme = sections(tab).find((s) => s.name === 'Theme');
  assert.ok(theme);
  assert.equal(sections(tab).filter((s) => s.name === 'Theme').length, 1);
  assert.equal(sections(tab).some((s) => s.name === 'Write'), false);
  assert.deepEqual(plain(theme.items.slice(0, -1).map((i) => i.heading)), ['Palette and pattern', 'In notes']);
  assert.deepEqual(plain(K.settingsKeys(theme.items)), ['neon-deck.theme', 'kernel.on.neon-write', 'neon-write.liftedWindow']);
  assert.equal(theme.items.at(-1).name, 'Help for Theme');
  const inNotes = theme.items[1].items;
  assert.equal(inNotes[0].name, 'Use theme in notes');
  assert.deepEqual(plain(K.settingsLint(tab.getSettingDefinitions())), []);
});

test('the Theme page: palette group only with the Dashboard on; Write’s items only with Write on', () => {
  let { tab } = tabFor(plugin({ deckOn: false, writeOn: false }));
  let theme = sections(tab).find((s) => s.name === 'Theme');
  assert.deepEqual(plain(K.settingsKeys(theme.items)), ['kernel.on.neon-write']);
  ({ tab } = tabFor(plugin({ deckOn: true, writeOn: false })));
  theme = sections(tab).find((s) => s.name === 'Theme');
  assert.deepEqual(plain(K.settingsKeys(theme.items)), ['neon-deck.theme', 'kernel.on.neon-write']);
});

test('the Theme page shows on a phone, without the notes group; Time does not', () => {
  const { tab } = tabFor(plugin(), true);
  const s = sections(tab);
  assert.equal(s.find((x) => x.name === 'Theme').visible, undefined, 'no rule: shown on every device');
  assert.equal(s.find((x) => x.name === 'Time').visible(), false);
  const inNotes = s.find((x) => x.name === 'Theme').items[1];
  assert.equal(inNotes.visible(), false);
});

test('the Dashboard’s page no longer holds the theme items', () => {
  const { tab } = tabFor(plugin());
  const dash = sections(tab).find((s) => s.name === 'Dashboard');
  assert.equal(K.settingsKeys(dash.items).includes('neon-deck.theme'), false);
});

test('the Help row opens the theme topic', () => {
  const { tab, ctx } = tabFor(plugin());
  sections(tab).find((s) => s.name === 'Theme').items.at(-1).action();
  assert.equal(ctx.helped, 'theme');
});

test('routing: neon-deck.theme goes through the deck’s get/setSettingValue, neon-write keys to Write', async () => {
  const p = plugin();
  const { tab } = tabFor(p);
  assert.equal(tab.getControlValue('neon-deck.theme'), 'ember');
  assert.equal(tab.getControlValue('neon-write.liftedWindow'), true);
  await tab.setControlValue('neon-deck.theme', 'moss');
  await tab.setControlValue('neon-write.liftedWindow', false);
  assert.deepEqual(plain(p.calls), [['deck-set', 'theme', 'moss'], ['deck-changed', 'theme', 'moss'], 'write-save', ['write-changed', 'liftedWindow', false]]);
});

test('the names: Theme everywhere the user sees it', () => {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src('src/kernel/settings-defs.js') + src('src/kernel/settings-page.js').split('class NeonModulesTab')[0] + ';this.U = SECTION_USE; this.L = SECTION_LABEL; this.H = SECTION_HELP;', ctx);
  assert.equal(ctx.L['neon-write'], 'Theme');
  assert.equal(ctx.H['neon-write'], 'theme');
  assert.doesNotMatch(ctx.U['neon-write'], /writing view/);
  const files = JSON.parse(src('tools/files.json'));
  const m = files.modules.find((x) => x.id === 'neon-write');
  assert.equal(m.name, 'Theme');
  assert.equal(m.old, 'Neon Write');
  assert.match(src('README.md'), /^### Theme$/m);
  assert.doesNotMatch(src('README.md'), /^### Write$/m);
  assert.doesNotMatch(src('README.md'), /Dashboard → Theme → Applies to/);
  assert.match(src('README.md'), /Settings → Theme → Palette and pattern/);
});

test('the Theme page says the palette and pattern need the Dashboard, only while it is off', () => {
  let { tab } = tabFor(plugin({ deckOn: false }));
  let theme = sections(tab).find((s) => s.name === 'Theme');
  const hint = theme.items.find((i) => i.name === 'Palette and pattern');
  assert.ok(hint, 'a note row');
  assert.equal(hint.control, undefined);
  assert.match(hint.desc, /Dashboard/);
  assert.deepEqual(plain(K.settingsLint(tab.getSettingDefinitions())), []);
  ({ tab } = tabFor(plugin({ deckOn: true })));
  theme = sections(tab).find((s) => s.name === 'Theme');
  assert.equal(theme.items.some((i) => i.name === 'Palette and pattern'), false);
});
