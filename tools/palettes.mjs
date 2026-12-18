#!/usr/bin/env node
/* ---- Neon Work palettes: one source for the plugin and the Neon Work theme ---------------------------------------
 * Each palette is a few seeds (hues and strengths in OKLCH); this script turns them into the --nd-* colours for dark
 * and light, raises or lowers lightness until the contrast rules below hold, and writes:
 *   --plugin <file>   the plugin's palette blocks (body.nd-theme-<id>.theme-dark / .theme-light): src/deck/styles-palettes.css
 *   --theme <file>    the same blocks for the Neon Work theme (also chosen by its Style Settings palette)
 * src/deck/constants.js keeps the ids, names and patterns too (the plugin has no imports); a test checks they match.
 * Run: node tools/palettes.mjs --plugin src/deck/styles-palettes.css [--theme ../neon-work-theme/src/palettes.css] [--check]
 * No dependencies; colour maths after Björn Ottosson's OKLab (public domain). */
import fs from 'node:fs';

// ---- the palettes ------------------------------------------------------------------------------------------------
// n: neutral hue / chroma; a: accent; go: done and ready; info, warn: hues. cats: hue offsets for the categories
export const PALETTES = [
  { id: 'harbour', name: 'Harbour', note: 'deep sea blue, teal accent', n: [235, 0.018], a: [195, 0.12], go: 150, info: 245, warn: 75, pattern: 'hex' },
  { id: 'ember', name: 'Ember', note: 'charcoal, glowing orange, lime for done', n: [50, 0.01], a: [42, 0.16], go: 128, info: 225, warn: 88, pattern: 'graph' },
  { id: 'moss', name: 'Moss', note: 'soft green-grey, sage', n: [150, 0.014], a: [150, 0.09], go: 125, info: 205, warn: 82, pattern: 'contours' },
  { id: 'sandstone', name: 'Sandstone', note: 'warm paper, terracotta', n: [70, 0.022], a: [42, 0.12], go: 140, info: 240, warn: 85, pattern: 'contours' },
  { id: 'dusk', name: 'Dusk', note: 'violet night, magenta', n: [285, 0.022], a: [335, 0.15], go: 172, info: 262, warn: 78, pattern: 'waves' },
  { id: 'terminal', name: 'Terminal', note: 'near black, phosphor green, monospaced headings', n: [150, 0.008], a: [145, 0.17], go: 112, info: 190, warn: 95, pattern: 'dots', mono: true },
  { id: 'glacier', name: 'Glacier', note: 'icy white and blue', n: [230, 0.012], a: [222, 0.11], go: 180, info: 255, warn: 80, pattern: 'iso' },
  { id: 'orchard', name: 'Orchard', note: 'cream, apple red, leaf green', n: [25, 0.012], a: [18, 0.15], go: 138, info: 232, warn: 82, pattern: 'dots' },
  { id: 'neon', name: 'Neon', note: 'night city: hot pink and electric cyan', n: [270, 0.022], a: [350, 0.19], go: 200, info: 255, warn: 95, pattern: 'stripes' },
];
// the old Neon Deck themes, and the palette each moves to
export const OLD_THEMES = { marathon: 'ember', cyberpunk: 'neon', calm: 'moss', paper: 'sandstone', night: 'dusk', phosphor: 'terminal', blueprint: 'harbour', strawberry: 'orchard', blackice: 'glacier' };

// ---- OKLCH → sRGB ------------------------------------------------------------------------------------------------
function oklchToRgb(L, C, h) {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return lin.map((v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
}
const inGamut = (rgb) => rgb.every((v) => v >= -0.0005 && v <= 1.0005);
/** An in-gamut colour: chroma is reduced until it fits. */
function oklch(L, C, h) {
  let c = C;
  let rgb = oklchToRgb(L, c, h);
  while (!inGamut(rgb) && c > 0) rgb = oklchToRgb(L, (c = Math.max(0, c - 0.004)), h);
  return rgb.map((v) => Math.min(1, Math.max(0, v)));
}
const hex = (rgb) => '#' + rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (x, y) => {
  const [a, b] = [lum(x), lum(y)].sort((p, q) => q - p);
  return (a + 0.05) / (b + 0.05);
};
const fromHex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/** Move L until the colour reaches the contrast against bg (towards white on dark, black on light). */
function reach(L, C, h, bg, min, dark) {
  let l = L;
  for (let n = 0; n < 200 && contrast(oklch(l, C, h), bg) < min; n++) l += dark ? 0.005 : -0.005;
  return oklch(Math.min(0.99, Math.max(0.05, l)), C, h);
}

// ---- one palette, one mode ---------------------------------------------------------------------------------------
// "a shade darker" (1.12.0): every starting lightness, in both modes, goes down by SHADE (OKLCH, 0–1); the contrast
// rules still apply, so reach() lifts or lowers a colour again where darkening would break them
export const SHADE = 0.02;
const S = (L) => Math.max(0.05, L - SHADE);

export function build(p, dark) {
  const [nh, nc] = p.n;
  const [ah, ac] = p.a;
  const N = (L, c = nc) => oklch(S(L), c, nh);
  const t = {};
  Object.defineProperty(t, 'dark', { value: dark }); // for themeExtras (not a colour)
  if (dark) {
    Object.assign(t, { bg: N(0.17), bg2: N(0.15), surface: N(0.205), surface2: N(0.235), line: N(0.29), 'line-strong': N(0.36), text: N(0.94, nc * 0.5) });
  } else {
    // "softer" (1.9.1): half the neutral tint, a touch less light (the light backgrounds were too bright and coloured)
    const k = 0.5;
    Object.assign(t, { bg: N(0.95, nc * k), bg2: N(0.92, nc * k), surface: N(0.9875, nc * 0.5 * k), surface2: N(0.96, nc * k), line: N(0.87, nc * 0.6), 'line-strong': N(0.785, nc * 0.6), text: N(0.22) });
  }
  const bg = t.bg;
  t.muted = reach(S(dark ? 0.7 : 0.47), nc * 1.2, nh, bg, 4.6, dark);
  t.faint = reach(S(dark ? 0.54 : 0.64), nc * 1.2, nh, bg, 2.6, dark);
  // accent: strong enough to see on the background (3:1 for shapes), and a darker / lighter link for text (4.5:1)
  t.accent = reach(S(dark ? 0.74 : 0.56), ac, ah, bg, 3.2, dark);
  t.link = reach(S(dark ? 0.8 : 0.48), ac * 0.9, ah, bg, 4.8, dark);
  t.go = reach(S(dark ? 0.82 : 0.58), Math.max(0.12, ac * 0.85), p.go, bg, 3.2, dark);
  t.info = reach(S(dark ? 0.76 : 0.5), 0.09, p.info, bg, 3.2, dark);
  t.warn = reach(S(dark ? 0.8 : 0.52), 0.13, p.warn, bg, 3.2, dark);
  // danger (1.12.0): a red for errors and alarms, readable as text (the theme uses it for Obsidian's errors and the red checkboxes)
  t.danger = reach(S(dark ? 0.72 : 0.5), 0.17, 25, bg, 4.6, dark);
  // text on accent / go: the background on dark, white on light; the fill moves until it reads at 4.5:1
  const onC = dark ? bg : [1, 1, 1];
  t.accent = reach(S(dark ? 0.74 : 0.56), ac, ah, onC, 4.6, !dark ? false : true);
  t.go = reach(S(dark ? 0.82 : 0.58), Math.max(0.12, ac * 0.85), p.go, onC, 4.6, dark);
  t['on-accent'] = onC;
  t['on-go'] = onC;
  t.pattern = t.accent;
  // categories: projects is the accent; three neighbours told apart by hue and lightness; quiet neutrals; over = brighter accent
  const cat = (dh, dl, c = ac * 0.8) => oklch(S((dark ? 0.74 : 0.56) + dl), c, (ah + dh + 360) % 360);
  t['cat-projects'] = t.accent;
  t['cat-school'] = cat(35, dark ? 0.06 : -0.02);
  t['cat-admin'] = cat(-40, dark ? -0.06 : 0.04);
  t['cat-operations'] = cat(75, 0, ac * 0.6);
  t['cat-other'] = N(dark ? 0.5 : 0.68);
  t['cat-untracked'] = oklch(S(dark ? 0.42 : 0.78), 0.025, ah);
  t['cat-break'] = oklch(S(dark ? 0.6 : 0.85), 0.04, (ah + 180) % 360);
  t['cat-over'] = oklch(S(dark ? 0.82 : 0.46), Math.min(0.3, ac * 1.35), ah);
  return t;
}

// ---- Obsidian's named colours (theme only; 18 Dec 2026) -----------------------------------------------------------
// --color-red … --color-pink, which Obsidian's highlight colours, callouts, tags and the graph use. Each has its own hue,
// so "orange" is orange and "purple" purple whatever the palette (they used to point at the palette's roles: orange and
// yellow were both its warning colour, purple its accent, which is green in Moss). The lightness moves until the colour
// stands out on the background (NAMED_MIN, like faint text: these are mostly tints and marks, and a yellow at 3:1 on a
// light page is mustard); chroma as the warning colour's. Red is the palette's danger red, already readable as text.
export const NAMED = [['red', null], ['orange', 55], ['yellow', 92], ['green', 148], ['cyan', 205], ['blue', 255], ['purple', 305], ['pink', 350]];
export const NAMED_MIN = 2.6;
export function named(t, dark) {
  const out = {};
  for (const [k, h] of NAMED) out[k] = h == null ? t.danger : reach(S(dark ? 0.8 : 0.66), 0.15, h, t.bg, NAMED_MIN, dark);
  return out;
}

const ORDER = ['bg', 'bg2', 'surface', 'surface2', 'line', 'line-strong', 'text', 'muted', 'faint', 'accent', 'on-accent', 'go', 'on-go', 'link', 'info', 'warn', 'pattern', 'cat-projects', 'cat-school', 'cat-admin', 'cat-operations', 'cat-other', 'cat-untracked', 'cat-break', 'cat-over', 'danger'];

/** The contrast rules: [token, against, minimum]. */
export const RULES = [['text', 'bg', 12], ['muted', 'bg', 4.5], ['faint', 'bg', 2.5], ['accent', 'bg', 3], ['link', 'bg', 4.5], ['go', 'bg', 3], ['info', 'bg', 3], ['warn', 'bg', 3], ['danger', 'bg', 4.5], ['on-accent', 'accent', 4.5], ['on-go', 'go', 4.5], ['text', 'surface', 12]];

export function check() {
  const bad = [];
  for (const p of PALETTES)
    for (const dark of [true, false]) {
      const t = build(p, dark);
      for (const [a, b, min] of RULES) {
        const c = contrast(t[a], t[b]);
        if (c < min) bad.push(`${p.id} ${dark ? 'dark' : 'light'}: ${a} on ${b} is ${c.toFixed(2)} (needs ${min})`);
      }
      for (const [k, v] of Object.entries(named(t, dark))) {
        const c = contrast(v, t.bg);
        if (c < NAMED_MIN) bad.push(`${p.id} ${dark ? 'dark' : 'light'}: --color-${k} on bg is ${c.toFixed(2)} (needs ${NAMED_MIN})`);
      }
    }
  return bad;
}

/** A colour as Obsidian's hue, saturation and lightness numbers (its --accent-h / -s / -l). */
function hsl(rgb) {
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return [Math.round(((h * 60) + 360) % 360), Math.round(s * 100), Math.round(l * 100)];
}
const rgbList = (rgb) => rgb.map((v) => Math.round(v * 255)).join(', ');

/**
 * Theme-only lines (the plugin leaves Obsidian's own accent alone): the accent as Obsidian's --accent-h/-s/-l, from which
 * it works out its other accent shades, the status colours as "r, g, b", and Obsidian's named colours (NAMED) as
 * --nwt-c-<name> and --nwt-c-<name>-rgb, for its --color-<name> and --color-<name>-rgb.
 */
export function themeExtras(t) {
  const [h, s, l] = hsl(t.accent);
  const rgb = ['accent', 'danger', 'warn', 'go', 'info'].map((k) => `--nwt-${k}-rgb: ${rgbList(t[k])};`);
  // Obsidian's named colours, each as #rrggbb and "r, g, b" (its callouts and highlights use the -rgb form)
  const n = Object.entries(named(t, t.dark)).map(([k, v]) => `--nwt-c-${k}: ${hex(v)}; --nwt-c-${k}-rgb: ${rgbList(v)};`);
  const lines = [];
  for (let i = 0; i < n.length; i += 2) lines.push(`  ${n.slice(i, i + 2).join(' ')}`);
  return [`  --accent-h: ${h}; --accent-s: ${s}%; --accent-l: ${l}%;`, `  ${rgb.join(' ')}`, ...lines];
}

/** The CSS blocks. sel(id, mode) gives the selector for a palette; extras(t) adds lines to each block (the theme's). */
export function css(sel, extras) {
  const out = [];
  for (const p of PALETTES) {
    out.push(`/* ${p.name}: ${p.note} */`);
    if (p.mono) out.push(`${sel(p.id, '')} {\n  --nd-font-display: "JetBrains Mono", var(--font-monospace), monospace;\n}`);
    for (const dark of [true, false]) {
      const t = build(p, dark);
      const vars = ORDER.map((k) => `--nd-${k}: ${hex(t[k])};`);
      const lines = [];
      for (let i = 0; i < vars.length; i += 5) lines.push('  ' + vars.slice(i, i + 5).join(' '));
      const shade = hex(build(p, true).bg).slice(1);
      const rgb = fromHex('#' + shade).map((v) => Math.round(v * 255)).join(', ');
      if (extras) lines.push(...extras(t));
      lines.push(dark ? `  --nd-shadow: 0 10px 30px -12px rgba(0, 0, 0, 0.8); --nd-hi: inset 0 1px 0 rgba(255, 255, 255, 0.06);` : `  --nd-shadow: 0 8px 22px -16px rgba(${rgb}, 0.35); --nd-hi: inset 0 1px 0 rgba(255, 255, 255, 0.75);`);
      out.push(`${sel(p.id, dark ? '.theme-dark' : '.theme-light')} {\n${lines.join('\n')}\n}`);
    }
  }
  return out.join('\n');
}

// ---- command line ------------------------------------------------------------------------------------------------
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const args = process.argv.slice(2);
  const bad = check();
  if (bad.length) {
    console.error(bad.join('\n'));
    process.exit(1);
  }
  if (args.includes('--check')) process.exit(0);
  const head = (who) => `/* Neon Work palettes, ${who}. Made by tools/palettes.mjs (in the Neon Work plugin repo): edit the seeds there, not this file. */\n`;
  const plugin = args[args.indexOf('--plugin') + 1];
  if (args.includes('--plugin')) fs.writeFileSync(plugin, head('for the plugin') + css((id, mode) => `body.nd-theme-${id}${mode}`) + '\n');
  if (args.includes('--theme')) {
    // the theme: the plugin's palette (body.nd-theme-<id>), unless Style Settings picks one (body.nwt-palette-<id>)
    // and the first palette when neither chooses (no plugin, Style Settings on "Follow")
    // (:not(#nwt) lifts a palette chosen in Style Settings above the plugin's own, which loads after the theme)
    const sel = (id, mode) => `body.nwt-palette-${id}${mode}:not(#nwt), body.nd-theme-${id}${mode}:not([class*="nwt-palette-"])` + (id === PALETTES[0].id ? `, body${mode}:not([class*="nd-theme-"]):not([class*="nwt-palette-"])` : '');
    fs.writeFileSync(args[args.indexOf('--theme') + 1], head('for the Neon Work theme') + css(sel, themeExtras) + '\n');
  }
  if (args.includes('--table')) for (const p of PALETTES) for (const dark of [true, false]) { const t = build(p, dark); console.log(p.id.padEnd(10), dark ? 'dark ' : 'light', ORDER.map((k) => `${k}=${hex(t[k])}`).join(' ')); }
}
