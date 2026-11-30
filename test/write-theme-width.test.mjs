// The lifted writing window set its own line width, so the Neon Work theme's Minimal layout still left wide margins.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('the lifted writing window lets a theme set its width and padding', () => {
  const css = fs.readFileSync(new URL('../src/write/styles.css', import.meta.url), 'utf8');
  assert.match(css, /--file-line-width: var\(--nwt-line-width, clamp\(/);
  assert.match(css, /var\(--nwt-card-pad, 40px\)/);
  assert.match(css, /var\(--nwt-pane-pad, 26px\)/);
});
