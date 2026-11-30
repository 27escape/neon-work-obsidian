/* ---- Pattern tiles (fork 1.6) -------------------------------------------------------------------------------------
 * The still background patterns as SVG tiles, drawn once per pattern and repeated by CSS (pattern.js): Hex mesh,
 * Contours (map lines), Dot grid, Graph paper, Isometric grid, Pinstripe and Gentle waves. Shapes that enclose an area
 * (hex cells, graph squares, isometric triangles) have a few shaded at random, the same ones every time (a fixed
 * seed), and repeating cleanly across the tile's edges. Lines are black on a transparent tile: CSS uses the tile as a
 * mask over the palette's pattern colour. All pure (tested). */

const PATTERNS = ['hex', 'contours', 'dots', 'graph', 'iso', 'stripes', 'waves', 'none'];
const PATTERN_LABEL = { hex: 'Hex mesh', contours: 'Contours', dots: 'Dot grid', graph: 'Graph paper', iso: 'Isometric grid', stripes: 'Pinstripe', waves: 'Gentle waves', none: 'None' };
// the patterns before 1.6 (from Neon Deck): Topo became Contours, Hex stayed; the rest follow the palette again
const OLD_PATTERNS = { topo: 'contours', hex: 'hex' };
const PATTERN_SHADE = 0.06; // the share of cells shaded
const PATTERN_SHADE_OPACITY = 0.35; // a shaded cell, against a line (1)

/** A small seeded random number generator (mulberry32): the same numbers for the same seed (pure). */
function patternRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Which cells of a cols × rows grid are shaded: a Set of "i,j" keys (pure). */
function patternShaded(cols, rows, seed, share = PATTERN_SHADE) {
  const rnd = patternRandom(seed);
  const out = new Set();
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (rnd() < share) out.add(`${i},${j}`);
  return out;
}
const pn = (v) => +v.toFixed(1);
const pmod = (n, m) => ((n % m) + m) % m;
const psvg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${pn(w)}" height="${pn(h)}" viewBox="0 0 ${pn(w)} ${pn(h)}">${body}</svg>`;
const pfill = (d) => (d ? `<path d="${d}" fill="black" fill-opacity="${PATTERN_SHADE_OPACITY}"/>` : '');
const pstroke = (d, w = 1) => `<path d="${d}" fill="none" stroke="black" stroke-width="${w}"/>`;
const ppoly = (pts) => 'M' + pts.map(([x, y]) => `${pn(x)} ${pn(y)}`).join('L') + 'Z';

/** Hex mesh: pointy-top hexagons, side r. Cells one column or row past the edges are drawn too, so the tile joins. */
function patternHex(seed, r = 26, cols = 16, rows = 14) {
  const w = Math.sqrt(3) * r;
  const W = cols * w;
  const H = rows * 1.5 * r; // rows is even, so odd rows' offset lines up across the tile's top and bottom
  const shaded = patternShaded(cols, rows, seed);
  let lines = '';
  let fills = '';
  for (let j = -1; j <= rows; j++)
    for (let i = -1; i <= cols; i++) {
      const cx = i * w + (pmod(j, 2) ? w / 2 : 0);
      const cy = j * 1.5 * r;
      const pts = [0, 1, 2, 3, 4, 5].map((k) => [cx + r * Math.cos(((60 * k - 30) * Math.PI) / 180), cy + r * Math.sin(((60 * k - 30) * Math.PI) / 180)]);
      lines += ppoly(pts);
      if (shaded.has(`${pmod(i, cols)},${pmod(j, rows)}`)) fills += ppoly(pts);
    }
  return { w: W, h: H, svg: psvg(W, H, pfill(fills) + pstroke(lines)) };
}

/** Graph paper: 24px squares, a stronger line every fifth; 20 × 20 squares to a tile. */
function patternGraph(seed, s = 24, n = 20) {
  const W = s * n;
  const shaded = patternShaded(n, n, seed);
  let fills = '';
  for (const k of shaded) {
    const [i, j] = k.split(',').map(Number);
    fills += `M${i * s} ${j * s}h${s}v${s}h-${s}Z`;
  }
  let minor = '';
  let major = '';
  for (let k = 0; k < n; k++) {
    const d = `M0 ${k * s + 0.5}H${W}M${k * s + 0.5} 0V${W}`;
    if (k % 5 === 0) major += d;
    else minor += d;
  }
  return { w: W, h: W, svg: psvg(W, W, pfill(fills) + `<path d="${minor}" stroke="black" stroke-opacity="0.5" stroke-width="1"/>` + pstroke(major, 1.2)) };
}

/** Isometric grid: equilateral triangles, side s; n across and 2m rows to a tile (rows alternate by half a side). */
function patternIso(seed, s = 32, n = 16, m = 6) {
  const h = (s * Math.sqrt(3)) / 2;
  const rows = 2 * m;
  const W = n * s;
  const H = rows * h;
  const run = H / Math.sqrt(3); // how far a slanted line moves across, top to bottom of the tile
  const shaded = patternShaded(2 * n, rows, seed);
  let fills = '';
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < 2 * n; i++) {
      if (!shaded.has(`${i},${j}`)) continue;
      const x = (i >> 1) * s + (j % 2 ? s / 2 : 0); // a vertex on the row's top edge
      const y = j * h;
      const tri = i % 2 ? [[x, y], [x + s, y], [x + s / 2, y + h]] : [[x, y], [x + s / 2, y + h], [x - s / 2, y + h]];
      for (const dx of [-W, 0, W]) fills += ppoly(tri.map(([px, py]) => [px + dx, py]));
    }
  let lines = '';
  for (let j = 0; j <= rows; j++) lines += `M0 ${pn(j * h)}H${pn(W)}`;
  for (let k = -Math.ceil(run / s) - 1; k <= n + Math.ceil(run / s) + 1; k++) lines += `M${pn(k * s)} 0L${pn(k * s + run)} ${pn(H)}M${pn(k * s)} 0L${pn(k * s - run)} ${pn(H)}`;
  return { w: W, h: H, svg: psvg(W, H, pfill(fills) + pstroke(lines, 0.8)) };
}

/** Contours: map-like lines round the hills and hollows of a smooth field that repeats across the tile's edges. */
function patternContours(seed, size = 640, step = 8, levels = 14) {
  const rnd = patternRandom(seed);
  const waves = [];
  for (let k = 0; k < 14; k++) {
    let a = Math.round((rnd() * 2 - 1) * 4);
    let b = Math.round((rnd() * 2 - 1) * 4);
    if (!a && !b) a = 1;
    waves.push([a, b, (rnd() * 2 - 1) / (Math.abs(a) + Math.abs(b)), rnd() * Math.PI * 2]);
  }
  const n = size / step;
  const field = (i, j) => waves.reduce((v, [a, b, amp, ph]) => v + amp * Math.sin(((a * i + b * j) * 2 * Math.PI) / n + ph), 0);
  const z = [];
  let lo = Infinity;
  let hi = -Infinity;
  for (let j = 0; j <= n; j++) {
    z.push([]);
    for (let i = 0; i <= n; i++) {
      const v = field(i, j);
      z[j].push(v);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  }
  let d = '';
  const P = (x, y) => `${pn(x * step)} ${pn(y * step)}`;
  for (let l = 1; l <= levels; l++) {
    const c = lo + ((hi - lo) * l) / (levels + 1);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        // marching squares: where the level crosses each edge of the square (corners a b / d c)
        const a = z[j][i];
        const b = z[j][i + 1];
        const cc = z[j + 1][i + 1];
        const dd = z[j + 1][i];
        const t = (p, q) => (c - p) / (q - p);
        const pts = [];
        if (a < c !== b < c) pts.push([i + t(a, b), j]);
        if (b < c !== cc < c) pts.push([i + 1, j + t(b, cc)]);
        if (dd < c !== cc < c) pts.push([i + t(dd, cc), j + 1]);
        if (a < c !== dd < c) pts.push([i, j + t(a, dd)]);
        if (pts.length >= 2) d += `M${P(...pts[0])}L${P(...pts[1])}`;
        if (pts.length === 4) d += `M${P(...pts[2])}L${P(...pts[3])}`;
      }
  }
  return { w: size, h: size, svg: psvg(size, size, `<path d="${d}" fill="none" stroke="black" stroke-width="0.8" stroke-linecap="round"/>`) };
}

const patternDots = () => ({ w: 22, h: 22, svg: psvg(22, 22, '<circle cx="11" cy="11" r="1.2" fill="black"/>') });
const patternStripes = () => ({ w: 14, h: 14, svg: psvg(14, 14, pstroke('M-1 15L15 -1M-8 8L8 -8M6 22L22 6', 0.8)) });
const patternWaves = () => ({ w: 160, h: 28, svg: psvg(160, 28, pstroke('M0 14C40 2 40 2 80 14S120 26 160 14')) });

const PATTERN_MAKERS = { hex: patternHex, contours: patternContours, dots: patternDots, graph: patternGraph, iso: patternIso, stripes: patternStripes, waves: patternWaves };
const PATTERN_TILES = new Map();
/** A pattern's tile, { w, h, url } (a data: URL), made once; null for None or an unknown pattern. */
function patternTile(name, seed = 7) {
  const make = PATTERN_MAKERS[name];
  if (!make) return null;
  const key = `${name}:${seed}`;
  if (!PATTERN_TILES.has(key)) {
    const t = make(seed);
    PATTERN_TILES.set(key, { w: t.w, h: t.h, url: `data:image/svg+xml,${encodeURIComponent(t.svg)}` });
  }
  return PATTERN_TILES.get(key);
}
