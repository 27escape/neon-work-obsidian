// Review R6.5: one properties-block pattern, one "time ago", one date adder, shared by every module.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const S = load('neon-deck', ['frontMatterEnd', 'stripFrontmatter', 'FRONT_MATTER_RE', 'shortAgo', 'planNextDay', 'ymdAdd']);

test('the properties block: where the text after it starts', () => {
  assert.equal(S.frontMatterEnd('---\na: 1\n---\nBody'), 13);
  assert.equal(S.frontMatterEnd('---\r\na: 1\r\n---  \r\nBody'), 18);
  assert.equal(S.frontMatterEnd('---\na: 1\n---'), 12, 'nothing after it');
  assert.equal(S.frontMatterEnd('Body\n---\na\n---\n'), 0, 'only at the top');
  assert.equal(S.frontMatterEnd('---\na: 1\n----\nBody'), 0, 'four dashes do not close it');
  assert.equal(S.stripFrontmatter('---\ntitle: x\n---\n\n# Hi'), '\n# Hi');
  assert.equal('---\na\n---\nb'.replace(S.FRONT_MATTER_RE, (m) => m.replace(/[^\n]/g, ' ')).length, 11, 'masking keeps the length');
});

test('time ago: one wording everywhere', () => {
  const now = Date.now();
  assert.equal(S.shortAgo(now - 10 * 1000), 'now');
  assert.equal(S.shortAgo(now - 5 * 60000), '5m');
  assert.equal(S.shortAgo(now - 5 * 60000, { ago: true }), '5m ago');
  assert.equal(S.shortAgo(now - 3 * 3600000), '3h');
  assert.equal(S.shortAgo(now - 2 * 86400000, { ago: true }), '2d ago');
});

test('one date adder', () => {
  assert.equal(S.planNextDay('2026-12-31'), '2027-01-01');
  assert.equal(S.planNextDay('2026-03-29', -1), '2026-03-28');
  assert.equal(S.ymdAdd('2026-01-31', 0, 1), '2026-03-03');
});
