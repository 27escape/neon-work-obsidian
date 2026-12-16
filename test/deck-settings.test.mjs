// Dashboard on the declarative settings page: items, keys, wording, side effects, the per-device look and the kernel hook.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { load } from './load.mjs';

const D = load('neon-deck', ['NeonDeck', 'DEFAULT_SETTINGS', 'THEMES', 'PATTERNS']);
const plain = (x) => JSON.parse(JSON.stringify(x));
const K = vm.runInNewContext(fs.readFileSync(new URL('../src/kernel/settings-defs.js', import.meta.url), 'utf8') + '\n;({ settingsKeys, settingsLint })', {});

// every key the old Dashboard tab set at HEAD (its `s.<key> =` assignments and setLook patches)
const OLD_KEYS = [
  'name', 'mobileButtons', 'openDashboardOnStartup', 'theme', 'pattern',
  'reviewFolder', 'pinBoardPath', 'pinnedFolder', 'bridgeFolder',
  'inboxFolder', 'inboxCard', 'inboxDone', 'inboxTag', 'inboxStatus', 'inboxTemplate',
  'excludeFolders', 'excludeUnderscore', 'excludeTags', 'excludeTemplates', 'excludeArchive',
  'areasCard', 'claudeCard', 'claudeProperty', 'claudeWaiting', 'claudeReview',
  'dailyFolder', 'dailyFormat', 'dailyTemplate', 'cardsInSidebar', 'replaceFileExplorer', 'graphMaxNodes', 'weaveSkip',
];

function deck(over = {}, kind = 'desktop') {
  const d = Object.create(D.NeonDeck.prototype);
  d.settings = Object.assign({}, plain(D.DEFAULT_SETTINGS), over);
  d.saved = 0;
  d.calls = [];
  d.local = {};
  d.saveSettings = async () => void d.saved++;
  d.deviceKind = () => kind;
  d.devLocal = (k) => d.local[k] ?? null;
  d.setDevLocal = (k, v) => void (d.local[k] = v);
  d.afterLookChange = async () => void d.calls.push('look');
  d.redraw = () => void d.calls.push('redraw');
  d.registerInboxCard = () => void d.calls.push('inboxCard');
  d.registerClaudeCard = () => void d.calls.push('claudeCard');
  d.applyDailyFallback = () => void d.calls.push('daily');
  d.app = { workspace: { trigger: (n) => void d.calls.push(n) } };
  return d;
}
const all = (items) => items.flatMap((i) => [i, ...(i.items ? all(i.items) : [])]);
const find = (items, name) => all(items).find((i) => i.name === name);

test('the items and themeItems hold every key the old tab set, real keys, lint clean', () => {
  const d = deck();
  const keys = [...K.settingsKeys(d.settingItems()), ...K.settingsKeys(d.themeItems())];
  for (const k of OLD_KEYS) assert.ok(keys.includes(k), k);
  for (const k of keys) assert.ok(k in D.DEFAULT_SETTINGS || ['weaveSkip', 'lookApplies'].includes(k), `${k} is a setting`);
  assert.deepEqual(plain(K.settingsLint(d.settingItems())), []);
  assert.deepEqual(plain(K.settingsLint(d.themeItems())), []);
  assert.deepEqual(plain(K.settingsKeys(d.themeItems())), ['lookApplies', 'theme', 'pattern']);
  assert.ok('notesSeen' in D.DEFAULT_SETTINGS);
});

test('groups: Advanced last, with the groups marked adv; the theme items live on the Theme page', () => {
  const d = deck();
  const groups = d.settingItems().map((g) => g.heading);
  assert.equal(groups.at(-1), 'Advanced');
  assert.ok(!groups.includes('Theme'));
  assert.ok(!K.settingsKeys(d.settingItems()).some((k) => ['theme', 'pattern', 'lookApplies'].includes(k)));
  for (const g of ['Look', 'Inbox', 'Left out', 'Areas card', 'Claude card', 'Card explorer']) assert.ok(groups.includes(g), g);
  const adv = all(d.settingItems().find((g) => g.heading === 'Advanced').items).map((i) => i.control && i.control.key);
  for (const k of ['reviewFolder', 'dailyFolder', 'graphMaxNodes', 'weaveSkip']) assert.ok(adv.includes(k), k);
  assert.ok(!K.settingsKeys(d.settingItems().filter((g) => g.heading === 'Look')).some((k) => ['theme', 'pattern'].includes(k)));
});

test('side effects: exclusions rescan, claude and inbox cards re-register, daily fallback, buttons', async () => {
  const d = deck();
  d._ex = {};
  await d.onSettingChanged('excludeFolders', 'x');
  assert.equal(d._ex, null);
  await d.onSettingChanged('excludeTags', 'vault_index');
  await d.onSettingChanged('inboxCard', false);
  await d.onSettingChanged('areasCard', true);
  await d.onSettingChanged('dailyFolder', ' Daily ');
  await d.onSettingChanged('mobileButtons', 'short');
  assert.deepEqual(plain(d.calls), ['inboxCard', 'claudeCard', 'daily', 'neon-deck:slots-changed']);
  assert.equal(d.settings.dailyFolder, 'Daily');
});

test('repairs: trimmed names, # off the inbox tag, claude property falls back, folders normalised', async () => {
  const d = deck();
  d.settings.name = ' Kev ';
  await d.onSettingChanged('name', ' Kev ');
  assert.equal(d.settings.name, 'Kev');
  d.settings.inboxTag = ' #in ';
  await d.onSettingChanged('inboxTag', ' #in ');
  assert.equal(d.settings.inboxTag, 'in');
  d.settings.claudeProperty = '  ';
  await d.onSettingChanged('claudeProperty', '  ');
  assert.equal(d.settings.claudeProperty, 'claude');
  d.settings.reviewFolder = '/a//b/';
  await d.onSettingChanged('reviewFolder', '/a//b/');
  assert.equal(d.settings.reviewFolder, 'a/b');
  d.settings.pinnedFolder = '   ';
  await d.onSettingChanged('pinnedFolder', '   ');
  assert.equal(d.settings.pinnedFolder, '');
  d.settings.mobileButtons = 'weird';
  await d.onSettingChanged('mobileButtons', 'weird');
  assert.equal(d.settings.mobileButtons, 'icons');
});

test('graph size: clamped on the way', async () => {
  const d = deck();
  d.settingItems();
  d.settings.graphMaxNodes = 9999;
  await d.onSettingChanged('graphMaxNodes', 9999);
  assert.equal(d.settings.graphMaxNodes, 400);
  d.settings.graphMaxNodes = 5;
  await d.onSettingChanged('graphMaxNodes', 5);
  assert.equal(d.settings.graphMaxNodes, 20);
  d.settings.graphMaxNodes = NaN;
  await d.onSettingChanged('graphMaxNodes', NaN);
  assert.equal(d.settings.graphMaxNodes, 120, 'the last committed (valid) value, not a clamp');
});

test('the look is stored per device kind, and read back from there', async () => {
  const phone = deck({}, 'phone');
  assert.equal(phone.getSettingValue('theme'), 'harbour');
  assert.equal(phone.getSettingValue('lookApplies'), 'kind');
  assert.equal(phone.getSettingValue('name'), undefined, 'other keys use the kernel’s default routing');
  assert.equal(await phone.setSettingValue('theme', 'ember'), true);
  assert.equal(phone.settings.theme, 'harbour', 'the desktop look is untouched');
  assert.equal(phone.settings.lookByKind.phone.theme, 'ember');
  assert.equal(phone.getSettingValue('theme'), 'ember');
  assert.equal(await phone.setSettingValue('lookApplies', 'device'), true);
  assert.equal(phone.local.look.theme, 'ember');
  assert.equal(await phone.setSettingValue('pattern', 'dots'), true);
  assert.equal(phone.local.look.pattern, 'dots');
  assert.equal(phone.settings.lookByKind.phone.pattern, 'auto', 'this device only: the type’s look is not touched');
  assert.equal(phone.getSettingValue('lookApplies'), 'device');
  await phone.setSettingValue('lookApplies', 'kind');
  assert.equal(phone.local.look, null);
  const desk = deck();
  await desk.setSettingValue('theme', 'moss');
  assert.equal(desk.settings.theme, 'moss');
  assert.equal(await desk.setSettingValue('name', 'x'), false);
});

test('a look change applies the palette and redraws; the desktop-look button shows only on a borrowing kind', async () => {
  const d = deck({}, 'tablet');
  for (const k of ['theme', 'pattern', 'lookApplies']) {
    d.calls = [];
    await d.onSettingChanged(k, 'x');
    assert.deepEqual(plain(d.calls), ['look', 'redraw'], k);
  }
  const btn = () => find(d.themeItems(), 'Use the desktop look');
  assert.equal(btn().visible(), false, 'still borrowing the desktop look: nothing to go back from');
  await d.setSettingValue('theme', 'ember');
  assert.equal(btn().visible(), true, 'has its own look now');
  await btn().action();
  assert.equal(d.settings.lookByKind.tablet, null);
  assert.equal(deck().themeItems().find((i) => i.name === 'Use the desktop look').visible(), false, 'never on a desktop');
});

test('the theme options are the palettes and patterns', () => {
  const d = deck();
  const ti = d.themeItems();
  assert.deepEqual(plain(Object.keys(find(ti, 'Palette').control.options)), plain(D.THEMES));
  assert.ok('auto' in find(ti, 'Pattern').control.options);
  assert.deepEqual(plain(Object.keys(find(ti, 'Applies to').control.options)), ['kind', 'device']);
});

test('graph size: 0, empty, NaN and null keep the last committed value; only a valid entry becomes the new one', async () => {
  const d = deck({ graphMaxNodes: 150 });
  d.settingItems(); // commits 150
  for (const bad of [0, '', NaN, null, undefined, 'abc']) {
    d.settings.graphMaxNodes = bad;
    await d.onSettingChanged('graphMaxNodes', bad);
    assert.equal(d.settings.graphMaxNodes, 150, String(bad));
  }
  d.settings.graphMaxNodes = 200;
  await d.onSettingChanged('graphMaxNodes', 200);
  assert.equal(d.settings.graphMaxNodes, 200);
  d.settings.graphMaxNodes = 0;
  await d.onSettingChanged('graphMaxNodes', 0);
  assert.equal(d.settings.graphMaxNodes, 200, 'back to the last valid, not the first');
  // typing 5000 stores 400, but an intermediate clamp does not become the value a later empty entry returns to
  d.settings.graphMaxNodes = 3;
  await d.onSettingChanged('graphMaxNodes', 3);
  assert.equal(d.settings.graphMaxNodes, 20);
  d.settings.graphMaxNodes = 0;
  await d.onSettingChanged('graphMaxNodes', 0);
  assert.equal(d.settings.graphMaxNodes, 200, 'a clamped intermediate entry is not committed');
  d.settings.graphMaxNodes = 40;
  await d.onSettingChanged('graphMaxNodes', 40);
  assert.equal(d.settings.graphMaxNodes, 40);
});
