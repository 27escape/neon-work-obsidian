// Enter in a dialog must not reach the button that opened it. Closing a modal puts the focus back on the button that
// opened it; if the Enter key press isn't cancelled (preventDefault), the browser then presses that button too, so the
// dialog opens again (New project from the Projects card did this, after making the note).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const files = [];
const walk = (d) => {
  for (const n of fs.readdirSync(d)) {
    const p = path.join(d, n);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (n.endsWith('.js')) files.push(p);
  }
};
walk('src');

/** Each keydown listener: the text from addEventListener('keydown' to its closing parenthesis. */
function keydownHandlers(src) {
  const out = [];
  const re = /addEventListener\(\s*['"]keydown['"]/g;
  let m;
  while ((m = re.exec(src))) {
    let depth = 0;
    let i = m.index + 'addEventListener'.length;
    for (; i < src.length; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')' && --depth === 0) break;
    }
    out.push({ at: src.slice(0, m.index).split('\n').length, text: src.slice(m.index, i + 1) });
  }
  return out;
}

test('every keydown handler that acts on Enter cancels it', () => {
  const bad = [];
  for (const f of files) {
    for (const h of keydownHandlers(fs.readFileSync(f, 'utf8'))) {
      if (/['"]Enter['"]/.test(h.text) && !/preventDefault\(\)/.test(h.text)) bad.push(`${f}:${h.at}`);
    }
  }
  assert.deepEqual(bad, [], 'these handlers act on Enter without preventDefault()');
});
