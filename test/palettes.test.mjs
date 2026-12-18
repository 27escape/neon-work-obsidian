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

test('Obsidian’s named colours (theme): each its own hue, red the danger red, readable on every background (18 Dec)', async () => {
  const { NAMED, NAMED_MIN, named, build, themeExtras } = await import('../tools/palettes.mjs');
  const { contrast } = await import('../tools/palettes.mjs');
  assert.deepEqual(NAMED.map(([k]) => k), ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink']);
  const hex = (rgb) => rgb.map((v) => Math.round(v * 255)).join(',');
  for (const p of PALETTES)
    for (const dark of [true, false]) {
      const t = build(p, dark);
      const n = named(t, dark);
      assert.equal(hex(n.red), hex(t.danger), `${p.id}: red is the danger red`);
      // the bug: orange and yellow were one colour (the warning colour) and purple was the accent (green in Moss)
      const all = Object.values(n).map(hex);
      assert.equal(new Set(all).size, all.length, `${p.id} ${dark ? 'dark' : 'light'}: eight different colours`);
      assert.notEqual(hex(n.purple), hex(t.accent));
      for (const [k, v] of Object.entries(n)) assert.ok(contrast(v, t.bg) >= NAMED_MIN, `${p.id} ${k}`);
      const lines = themeExtras(t).join('\n');
      for (const [k] of NAMED) assert.match(lines, new RegExp(`--nwt-c-${k}: #[0-9a-f]{6}; --nwt-c-${k}-rgb: \\d+, \\d+, \\d+;`));
    }
});

test('the theme’s palettes.css is what tools/palettes.mjs makes, when the theme repo is next to this one', () => {
  const url = new URL('../../neon-work-theme/src/palettes.css', import.meta.url);
  if (!fs.existsSync(url)) return;
  assert.ok(fs.readFileSync(url, 'utf8').includes('--nwt-c-purple:'), 'out of date: node tools/palettes.mjs --theme ../neon-work-theme/src/palettes.css');
});
