// The release script ran the tests into a fixed /tmp file; where that file wasn't writable it stopped with no message.
// Its logs must be fresh files from mktemp, never a fixed name in the temp folder however it is written.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../tools/release.sh', import.meta.url), 'utf8');

test('release.sh writes no fixed /tmp file names', () => {
  assert.equal(/\/tmp\/[\w.-]+/.test(src.replace(/\$\{TMPDIR:-\/tmp\}/g, '')), false);
  // the same thing spelt through a variable: $TMP/name, ${TMPDIR:-/tmp}/name without mktemp
  assert.equal(/\$\{?TMP(DIR)?\b[^}]*\}?\/[\w$.-]+\.txt/.test(src), false);
  for (const m of src.matchAll(/\$\{TMPDIR:-\/tmp\}\/[^"\s]+/g)) assert.match(src.slice(Math.max(0, m.index - 12), m.index), /mktemp "$/, m[0]);
});

test('release.sh: patch / minor / major, current and retry are there', () => {
  for (const w of ['patch | minor | major)', '"$MODE" = current', '"$MODE" = retry', 'SAMPLE_CFG=', 'tmpfile tests']) assert.ok(src.includes(w), w);
});
