// The still background patterns (pattern-tiles.js): SVG tiles that repeat cleanly, some cells shaded at random.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-deck', ['PATTERNS', 'PATTERN_LABEL', 'patternTile', 'patternShaded', 'patternRandom', 'patternHex', 'patternGraph', 'patternIso', 'patternContours', 'patternHatch', 'patternPencil', 'patternStripes', 'patternWaves']);

test('every pattern but None has a tile; None and unknown names have none', () => {
  for (const p of P.PATTERNS) {
    assert.ok(P.PATTERN_LABEL[p], p);
    const t = P.patternTile(p);
    if (p === 'none') assert.equal(t, null);
    else {
      assert.ok(t.w > 0 && t.h > 0, p);
      assert.match(t.url, /^data:image\/svg\+xml,%3Csvg/, p);
      assert.ok(t.url.length < 150000, `${p} is ${t.url.length} characters`);
    }
  }
  assert.equal(P.patternTile('prism'), null);
});

test('shaded cells: about the share asked for, the same ones every time', () => {
  const a = P.patternShaded(40, 40, 7);
  assert.deepEqual([...a], [...P.patternShaded(40, 40, 7)]);
  assert.notDeepEqual([...a], [...P.patternShaded(40, 40, 8)]);
  assert.ok(a.size > 40 && a.size < 160, String(a.size)); // 6% of 1600 is 96
});

test('enclosing patterns shade some cells; the tiles repeat on whole cells', () => {
  for (const f of ['patternHex', 'patternGraph', 'patternIso']) {
    const t = P[f](7);
    assert.match(t.svg, /stroke-opacity="0\.8" stroke-width="0\.9"/, f); // the pencil hatching
  }
  const hex = P.patternHex(7, 26, 16, 14);
  assert.equal(Math.round(hex.w * 10) / 10, Math.round(16 * Math.sqrt(3) * 26 * 10) / 10);
  assert.equal(hex.h, 14 * 1.5 * 26);
  assert.equal(P.patternGraph(7, 24, 20).w, 480);
  const c = P.patternContours(7);
  assert.match(c.svg, /<path d="M/);
  assert.doesNotMatch(c.svg, /NaN/);
});

test('pencil hatching stays inside its cell (give or take a stroke’s loose end) and differs cell to cell', () => {
  const sq = [[0, 0], [24, 0], [24, 24], [0, 24]];
  const d = P.patternHatch(sq, P.patternRandom(1));
  const nums = d.match(/-?[\d.]+/g).map(Number);
  assert.ok(nums.length > 20);
  assert.ok(nums.every((v) => v > -3 && v < 27), d);
  assert.notEqual(d, P.patternHatch(sq, P.patternRandom(2)));
});

test('hand-drawn lines meet the straight line at their ends; Pinstripe and Gentle waves have a few', () => {
  const d = P.patternPencil([0, 100], [100, 0], P.patternRandom(3));
  assert.match(d, /^M0 100L/);
  assert.match(d, /L100 0M0 100L/); // traced twice, both times from end to end
  assert.match(P.patternStripes(7).svg, /stroke-width="1\.1"/);
  assert.match(P.patternWaves(7).svg, /stroke-width="1\.1"/);
});
