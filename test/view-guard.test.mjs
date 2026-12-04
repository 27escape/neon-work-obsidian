// Review R2.1: views are built by Obsidian with its own app; the kernel must hand them the module's guarded app,
// so a write made from a view (a Planning report, a graph "Create note") is blocked while read-only is on.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const o = JSON.parse(fs.readFileSync(new URL('../tools/files.json', import.meta.url), 'utf8'));
const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
class Stub {}
const obsidian = new Proxy({ Notice: class {}, normalizePath: (p) => p, debounce: (f) => f, moment: () => ({}), Platform: {} }, { get: (t, k) => (k in t ? t[k] : Stub) });
const code = [...o.shared, ...o.kernel].map(src).join('\n') + '\n;const NEON_MODULES = [];\n;({ NeonMother, guardApp, NEON_GUARD })';
const { NeonMother, guardApp, NEON_GUARD } = vm.runInNewContext(code, {
  require: (r) => (r === 'obsidian' ? obsidian : {}), module: {}, console: { info() {}, log() {}, error() {} },
  window: { setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {} }, document: {},
});

test('a view built through the kernel gets the module’s guarded app, so its writes are blocked while read-only', async () => {
  const written = [];
  const real = { vault: { create: async (p) => written.push(p), adapter: {} }, fileManager: { processFrontMatter: async (f) => written.push(f.path) }, workspace: {} };
  NEON_GUARD.readOnly = true;
  NEON_GUARD.lastNotice = Date.now();
  const guarded = guardApp(real);
  let factory = null;
  const child = { app: guarded, registerView: (type, make) => (factory = make) };
  const types = new Set();
  NeonMother.prototype.hookViews.call({}, child, types);
  class View {
    constructor(leaf) {
      this.app = leaf.app; // what Obsidian does
    }
  }
  child.registerView('neon-plan', (leaf) => new View(leaf));
  const view = factory({ app: real });
  assert.ok(types.has('neon-plan'));
  assert.equal(view.neonView, true);
  assert.equal(view.app, guarded, 'the view holds the guarded app, not Obsidian’s');
  await assert.rejects(view.app.vault.create('Reports/x.md', ''), (e) => e.neonReadOnly === true);
  await assert.rejects(view.app.fileManager.processFrontMatter({ path: 'P.md' }, () => {}), (e) => e.neonReadOnly === true);
  assert.deepEqual(written, [], 'nothing reached the vault');
  NEON_GUARD.readOnly = false;
  await view.app.vault.create('Reports/y.md', '');
  assert.deepEqual(written, ['Reports/y.md'], 'with read-only off the write goes through');
});
