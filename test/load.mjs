// Load a module's real source files in a sandbox with a tiny Obsidian stand-in and return the named top-level values.
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const o = JSON.parse(fs.readFileSync(new URL('../tools/files.json', import.meta.url), 'utf8'));
class Stub {}
const moment = () => ({ format: () => '2026-01-01', subtract: () => ({ format: () => '2025-12-31' }), startOf: () => ({ valueOf: () => 0 }), isValid: () => false });
// normalizePath fails on a missing value, as Obsidian's does (it calls .replace on it)
const normalizePath = (p) => p.replace(/[\\/]+/g, '/').replace(/^\/+|\/+$/g, '') || '/'; // like Obsidian's: '' becomes '/'
const obsidian = new Proxy({ moment, debounce: (f) => f, normalizePath, getAllTags: (c) => (c && c.tags ? c.tags.map((t) => t.tag) : []) }, { get: (t, k) => (k in t ? t[k] : Stub) });

/** id: module id, e.g. 'neon-write'. Loads the shared helpers plus that module's files. */
export function load(id, names) {
  const m = o.modules.find((x) => x.id === id);
  // fork: the read-only guard is on by default; unit tests of write logic run with it off (test/guard.test.mjs turns it on)
  const require = (r) => {
    if (r === 'obsidian') return obsidian;
    throw new Error('no ' + r);
  };
  const ctx = vm.createContext({ require, module: {}, window: { setTimeout, clearTimeout }, document: {}, console: { ...console, info() {} }, setTimeout, clearTimeout, queueMicrotask });
  // each source file runs as its own script in one shared context (top-level names are shared, as in the one-file
  // build), under its own file name, so stack traces and coverage (node --test --experimental-test-coverage) name the file
  for (const f of [...o.shared, ...m.files]) {
    const url = new URL(`../${f}`, import.meta.url);
    vm.runInContext(fs.readFileSync(url, 'utf8'), ctx, { filename: fileURLToPath(url) });
  }
  return vm.runInContext(`NEON_GUARD.readOnly = false;\n({ ${names.join(', ')} })`, ctx);
}
