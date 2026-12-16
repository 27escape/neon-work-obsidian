// Load a module's real source files in a sandbox with a tiny Obsidian stand-in and return the named top-level values.
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const o = JSON.parse(fs.readFileSync(new URL('../tools/files.json', import.meta.url), 'utf8'));
class Stub {}
const moment = () => ({ format: () => '2026-01-01', subtract: () => ({ format: () => '2025-12-31' }), startOf: () => ({ valueOf: () => 0 }), isValid: () => false });
// normalizePath fails on a missing value, as Obsidian's does (it calls .replace on it)
const normalizePath = (p) => p.replace(/[\\/]+/g, '/').replace(/^\/+|\/+$/g, '') || '/'; // like Obsidian's: '' becomes '/'
const obsidian = new Proxy({ TFile: class TFile {}, TFolder: class TFolder {}, moment, debounce: (f) => f, normalizePath, getAllTags: (c) => (c && c.tags ? c.tags.map((t) => t.tag) : []) }, { get: (t, k) => (k in t ? t[k] : Stub) });

/** Run source files as scripts in one fresh context (each under its own file name) and return the named top-level values. */
function run(files, names, after = '', over = null) {
  const ob = over ? new Proxy(over, { get: (t, k) => (k in t ? t[k] : obsidian[k]) }) : obsidian;
  const require = (r) => {
    if (r === 'obsidian') return ob;
    throw new Error('no ' + r);
  };
  // Obsidian's DOM globals, enough for code that builds a notice's text
  const el = () => ({ appendText() {}, setText() {}, addClass() {}, addEventListener() {}, createEl: el, createDiv: el, createSpan: el });
  const createFragment = (fn) => {
    const f = el();
    if (fn) fn(f);
    return f;
  };
  const ctx = vm.createContext({ require, module: {}, window: { setTimeout, clearTimeout }, document: { querySelectorAll: () => [] }, console: { ...console, info() {} }, setTimeout, clearTimeout, queueMicrotask, createFragment, createDiv: el, createEl: el });
  // each source file runs as its own script in one shared context (top-level names are shared, as in the one-file
  // build), under its own file name, so stack traces and coverage (node --test --experimental-test-coverage) name the file
  for (const f of files) {
    const url = new URL(`../${f}`, import.meta.url);
    vm.runInContext(fs.readFileSync(url, 'utf8'), ctx, { filename: fileURLToPath(url) });
  }
  return vm.runInContext(`${after}\nNEON_GUARD.readOnly = false;\n({ ${names.join(', ')} })`, ctx);
}

/** id: module id, e.g. 'neon-write'. Loads the shared helpers plus that module's files. */
export function load(id, names, { obsidian: over = null } = {}) {
  const m = o.modules.find((x) => x.id === id);
  // fork: the read-only guard is on by default; unit tests of write logic run with it off (test/guard.test.mjs turns it on)
  return run([...o.shared, ...m.files], names, '', over);
}
/**
 * A small moment() on real dates, in UTC, for tests where days matter (midnight, day keys): load(id, names,
 * { obsidian: { moment: utcMoment } }). Covers format (YYYY-MM-DD, HH:mm), add / subtract days, startOf('day'), valueOf.
 */
export function utcMoment(t = Date.now()) {
  const d = new Date(typeof t === 'number' ? t : t && t.valueOf ? t.valueOf() : Date.parse(t));
  const pad = (n) => String(n).padStart(2, '0');
  const m = {
    valueOf: () => d.getTime(),
    clone: () => utcMoment(d.getTime()),
    isValid: () => !Number.isNaN(d.getTime()),
    format: (f = 'YYYY-MM-DD') => f.replace('YYYY', d.getUTCFullYear()).replace('MM', pad(d.getUTCMonth() + 1)).replace('DD', pad(d.getUTCDate())).replace('HH', pad(d.getUTCHours())).replace('mm', pad(d.getUTCMinutes())),
    add: (n, unit) => (/^d/.test(unit) ? d.setUTCDate(d.getUTCDate() + n) : d.setTime(d.getTime() + n * { minutes: 60000, minute: 60000, hours: 3600000, hour: 3600000 }[unit]), m),
    subtract: (n, unit) => m.add(-n, unit),
    startOf: (unit) => (unit === 'day' && d.setUTCHours(0, 0, 0, 0), m),
  };
  return m;
}
/** The kernel (src/kernel) with the shared helpers, no modules (review R7.2: counted in coverage like the rest). */
export function loadKernel(names) {
  return run([...o.shared, ...o.kernel], names, 'var NEON_MODULES = [];');
}
