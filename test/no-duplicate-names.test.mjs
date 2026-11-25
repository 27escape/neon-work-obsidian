// Every src file is joined into one main.js, so two top-level functions or constants with the same name in one
// module silently replace each other (planWorkdaysBack nearly did). Checked per module, as tools/files.json joins them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const files = JSON.parse(fs.readFileSync(new URL('../tools/files.json', import.meta.url), 'utf8'));

function lists(node, out = []) {
  if (Array.isArray(node)) {
    if (node.every((x) => typeof x === 'string')) out.push(node.filter((f) => f.endsWith('.js')));
    else node.forEach((x) => lists(x, out));
  } else if (node && typeof node === 'object') Object.values(node).forEach((x) => lists(x, out));
  return out;
}

test('no two top-level functions, classes or constants share a name within a module', () => {
  for (const list of lists(files)) {
    const seen = new Map();
    for (const f of list) {
      const src = fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
      for (const m of src.matchAll(/^(?:async\s+)?(?:function\s*\*?\s*|class\s+|const\s+|let\s+)([A-Za-z_$][\w$]*)/gm)) {
        const was = seen.get(m[1]);
        assert.ok(!was || was === f && false, `${m[1]} is defined in ${was} and ${f}`);
        seen.set(m[1], f);
      }
    }
  }
});
