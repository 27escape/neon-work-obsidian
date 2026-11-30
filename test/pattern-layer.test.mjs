// Bug in 1.6.0: the still pattern layer lost kick(), which the Projects tab and the card explorer call on every
// redraw, so they drew nothing. Every method a view calls on its pattern layer must exist.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load } from './load.mjs';

const { PatternLayer } = load('neon-deck', ['PatternLayer']);

function sources(dir) {
  const out = [];
  for (const e of fs.readdirSync(new URL(dir, import.meta.url), { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...sources(`${dir}${e.name}/`));
    else if (e.name.endsWith('.js')) out.push(fs.readFileSync(new URL(`${dir}${e.name}`, import.meta.url), 'utf8'));
  }
  return out;
}

test('every method the views call on their pattern layer exists', () => {
  const called = new Set();
  for (const src of sources('../src/')) for (const m of src.matchAll(/\bthis\.pattern\.([a-zA-Z]+)\(/g)) called.add(m[1]);
  assert.ok(called.has('kick') && called.has('destroy'));
  for (const name of called) assert.equal(typeof PatternLayer.prototype[name], 'function', `PatternLayer.${name}()`);
});
