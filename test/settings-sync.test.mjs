// 1.11: settings changed on another device are merged, not overwritten by this device's next save.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code = fs.readFileSync(new URL('../src/kernel/settings-sync.js', import.meta.url), 'utf8') + '\n;({ settingsMerge, settingsAssign, SettingsSync })';
const S = vm.runInNewContext(code, { NeonMother: class {}, normalizePath: (p) => p, console });
const plain = (x) => JSON.parse(JSON.stringify(x));

test('three-way merge: this device’s changes win, the rest comes from the file', () => {
  const base = { theme: 'harbour', name: 'Jordan', dashByKind: { tablet: null, phone: null }, days: { a: 1 } };
  const ours = { theme: 'sandstone', name: 'Jordan', dashByKind: { tablet: null, phone: null }, days: { a: 1, b: 2 } };
  const theirs = { theme: 'harbour', name: 'Jordan', dashByKind: { tablet: { rows: ['T'] }, phone: null }, days: { a: 1, c: 3 } };
  assert.deepEqual(plain(S.settingsMerge(base, ours, theirs)), {
    theme: 'sandstone', // ours changed it
    name: 'Jordan',
    dashByKind: { tablet: { rows: ['T'] }, phone: null }, // the tablet's layout survives the desktop's save
    days: { a: 1, b: 2, c: 3 }, // both devices logged a different day
  });
  assert.deepEqual(plain(S.settingsMerge(base, base, theirs)), plain(theirs), 'nothing changed here: the file wins');
  assert.deepEqual(plain(S.settingsMerge({ x: 1 }, { x: 2 }, { x: 3 })), { x: 2 }, 'both changed the same setting: this device’s');
  assert.deepEqual(plain(S.settingsMerge({ a: 1, b: 2 }, { a: 1 }, { a: 1, b: 2 })), { a: 1 }, 'a setting removed here stays removed');
  const keep = { a: 1, gone: 1 };
  assert.equal(S.settingsAssign(keep, { a: 2 }), keep, 'the same object is kept');
  assert.deepEqual(plain(keep), { a: 2 });
});

/** A file store shared by two devices (sync is immediate here). */
function store(initial) {
  let text = JSON.stringify(initial);
  let mtime = 1;
  const adapter = {
    exists: async () => true,
    stat: async () => ({ mtime }),
    read: async () => text,
    write: (data) => ((text = JSON.stringify(data)), (mtime += 1)),
  };
  return adapter;
}
async function device(adapter) {
  const sync = new S.SettingsSync(adapter, 'data.json');
  const settings = sync.loaded(JSON.parse(await adapter.read()));
  await new Promise((r) => setTimeout(r, 0));
  const save = async () => {
    await sync.beforeSave(settings);
    adapter.write(settings);
    await sync.afterSave();
  };
  return { settings, save, check: () => sync.check(settings) };
}

test('two devices: the tablet’s layout isn’t undone by the desktop’s next save', async () => {
  const disk = store({ theme: 'harbour', dashByKind: { tablet: null }, timeLog: 0 });
  const desktop = await device(disk);
  const tablet = await device(disk);
  tablet.settings.dashByKind.tablet = { rows: ['mine'] };
  await tablet.save();
  desktop.settings.timeLog = 5; // the desktop still has the old layout in memory, and saves something else
  await desktop.save();
  assert.deepEqual(plain(JSON.parse(await disk.read())), { theme: 'harbour', dashByKind: { tablet: { rows: ['mine'] } }, timeLog: 5 });
  assert.deepEqual(plain(desktop.settings.dashByKind), { tablet: { rows: ['mine'] } }, 'and the desktop now has it in memory');
});

test('two devices: a check takes the other device’s change in, keeping unsaved changes of ours', async () => {
  const disk = store({ theme: 'harbour', name: 'K' });
  const desktop = await device(disk);
  const phone = await device(disk);
  phone.settings.theme = 'terminal';
  await phone.save();
  desktop.settings.name = 'Jordan'; // not saved yet
  assert.equal(await desktop.check(), true);
  assert.deepEqual(plain(desktop.settings), { theme: 'terminal', name: 'Jordan' });
  assert.equal(await desktop.check(), false, 'nothing new');
  await desktop.save();
  assert.deepEqual(plain(JSON.parse(await disk.read())), { theme: 'terminal', name: 'Jordan' });
});

test('after another device’s change is taken in, the settings page is redrawn', async () => {
  const proto = {};
  const ctx = { NeonMother: class {}, normalizePath: (p) => p, console: { info() {}, error() {} }, appName: () => 'Neon Work', SECTION_LABEL: {} };
  vm.runInNewContext(fs.readFileSync(new URL('../src/kernel/settings-sync.js', import.meta.url), 'utf8') + '\nthis.proto = NeonMother.prototype;', Object.assign(ctx, { Object }));
  const calls = [];
  const child = { settings: {}, neonSettingsSync: { check: async () => true }, onExternalSettingsChange: async () => void calls.push('applied') };
  const quiet = { settings: {}, neonSettingsSync: { check: async () => false } };
  const mother = { modules: new Map([['a', child], ['b', quiet]]), redrawSettings: () => void calls.push('redraw') };
  await ctx.proto.checkSettings.call(mother);
  assert.deepEqual(calls, ['applied', 'redraw'], 'redrawn once, after the module applied it');
  calls.length = 0;
  child.neonSettingsSync.check = async () => false;
  await ctx.proto.checkSettings.call(mother);
  assert.deepEqual(calls, [], 'nothing changed: no redraw');
});
