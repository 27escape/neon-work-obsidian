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

// 1.14.0 was once published empty: the workflow failed while attaching the files, and the script published the draft
// as soon as it appeared. It now publishes only a release with all three files, and retry clears an incomplete one.
test('the release script checks the release has its files before publishing, and retry clears an incomplete one', () => {
  assert.match(src, /RELEASE_FILES=\(main\.js manifest\.json styles\.css\)/);
  assert.match(src, /release_state\(\) \{[\s\S]*?--json isDraft,assets[\s\S]*?incomplete/, 'the state looks at the files');
  const publish = src.slice(src.indexOf('publish_release() {'), src.indexOf('# ---- retry'));
  assert.match(publish, /state=\$\(release_state "\$VERSION"\)/, 'it waits on the same check');
  assert.match(publish, /draft\)\s*ask "Publish the draft/, 'only a complete draft is published');
  assert.match(publish, /incomplete\) echo "   the release is there but without all/);
  const retry = src.slice(src.indexOf('# ---- retry'));
  assert.match(retry, /incomplete\)[\s\S]*?gh release delete "\$VERSION" --yes/, 'retry deletes an incomplete release, then runs the workflow again');
});

test('a failing step says which one; after publishing, the release on GitHub is checked, whatever GitHub answered', () => {
  assert.match(src, /run\(\) \{[\s\S]*?"\$@" \|\| fail "this step failed/);
  const publish = src.slice(src.indexOf('publish_release() {'), src.indexOf('# ---- retry'));
  assert.match(publish, /gh release edit "\$VERSION" --draft=false --latest \|\| echo/);
  assert.match(publish, /now=\$\(release_state "\$VERSION"\)[\s\S]*?\[ "\$now" = published \] \|\| fail/);
});
