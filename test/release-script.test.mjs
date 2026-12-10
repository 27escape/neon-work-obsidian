// Tooling (1.14.1): the release script never publishes a release that lacks main.js, manifest.json or styles.css.
// 1.14.0 was once published empty: the workflow failed while attaching the files, and the script published the draft
// as soon as it appeared.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../tools/release.sh', import.meta.url), 'utf8');

test('the release script checks the release has its files before publishing, and retry clears an incomplete one', () => {
  assert.match(src, /RELEASE_FILES=\(main\.js manifest\.json styles\.css\)/);
  assert.match(src, /release_state\(\) \{[\s\S]*?--json isDraft,assets[\s\S]*?incomplete/, 'the state looks at the files');
  const publish = src.slice(src.indexOf('publish_release() {'), src.indexOf('# ---- retry'));
  assert.match(publish, /state=\$\(release_state "\$VERSION"\)/, 'it waits on the same check');
  assert.match(publish, /draft\) ask "Publish the draft/, 'only a complete draft is published');
  assert.match(publish, /incomplete\) echo "   the release is there but without all/);
  const retry = src.slice(src.indexOf('# ---- retry'));
  assert.match(retry, /incomplete\)[\s\S]*?gh release delete "\$VERSION" --yes/, 'retry deletes an incomplete release, then runs the workflow again');
});
