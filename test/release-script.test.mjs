// The release script ran the tests into a fixed /tmp file; where that file wasn't writable it stopped with no message.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('release.sh writes no fixed /tmp file names', () => {
  const src = fs.readFileSync(new URL('../tools/release.sh', import.meta.url), 'utf8');
  assert.equal(/\/tmp\/[\w.-]+/.test(src.replace(/\$\{TMPDIR:-\/tmp\}/g, '')), false);
});
