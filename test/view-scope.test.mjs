// Bug in 1.6.0 and before: the note graph kept its note scope ('vault', 'note', 'folder:…') in this.scope, which is
// Obsidian's keyboard scope for a view or modal. A string there stopped every hotkey (Ctrl+, did nothing) while the
// graph was active. Only a real Scope may go in this.scope.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function files(dir) {
  const out = [];
  for (const e of fs.readdirSync(new URL(dir, import.meta.url), { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...files(`${dir}${e.name}/`));
    else if (e.name.endsWith('.js')) out.push([`${dir}${e.name}`, fs.readFileSync(new URL(`${dir}${e.name}`, import.meta.url), 'utf8')]);
  }
  return out;
}

test('nothing but a Scope is put in this.scope', () => {
  const bad = [];
  for (const [name, src] of files('../src/'))
    src.split('\n').forEach((line, i) => {
      if (/\bthis\.scope\s*=[^=]/.test(line) && !/=\s*new Scope\(/.test(line)) bad.push(`${name.slice(3)}:${i + 1}: ${line.trim()}`);
    });
  assert.deepEqual(bad, []);
});
