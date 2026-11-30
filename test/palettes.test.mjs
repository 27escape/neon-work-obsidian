// Neon Work's palettes: one source (tools/palettes.mjs) for the plugin and the theme, contrast-checked, and the
// plugin's lists (constants.js) in step with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load } from './load.mjs';
import { PALETTES, OLD_THEMES, check, css } from '../tools/palettes.mjs';

const C = load('neon-deck', ['THEMES', 'THEME_LABEL', 'THEME_PATTERN', 'OLD_THEMES']);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('every palette meets the contrast rules, dark and light', () => {
  assert.deepEqual(check(), []);
});

test('constants.js lists the same palettes, names, patterns and old-theme moves as tools/palettes.mjs', () => {
  assert.deepEqual(plain(C.THEMES), PALETTES.map((p) => p.id));
  assert.deepEqual(plain(C.THEME_LABEL), Object.fromEntries(PALETTES.map((p) => [p.id, p.name])));
  assert.deepEqual(plain(C.THEME_PATTERN), Object.fromEntries(PALETTES.map((p) => [p.id, p.pattern])));
  assert.deepEqual(plain(C.OLD_THEMES), OLD_THEMES);
  for (const to of Object.values(OLD_THEMES)) assert.ok(C.THEMES.includes(to), to);
});

test('src/deck/styles-palettes.css is what tools/palettes.mjs makes (run it after changing a seed)', () => {
  const made = fs.readFileSync(new URL('../src/deck/styles-palettes.css', import.meta.url), 'utf8');
  assert.ok(made.includes(css((id, mode) => `body.nd-theme-${id}${mode}`)), 'out of date: node tools/palettes.mjs --plugin src/deck/styles-palettes.css');
});
