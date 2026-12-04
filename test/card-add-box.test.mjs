// Bug in 1.11.0-beta: the Add boxes at the bottom of the Inbox and Todo cards were cut off. The Todo card scrolled as
// a whole, so in a short row its box sat below the card's edge; the Inbox hint wrapped onto a second line in a
// one-line box. The Todo card is a column (its list scrolls, the box stays); the Inbox hint fits one line.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');

test('the Todo card is a column with its list scrolling', () => {
  const src = read('tasks/widget-global.js');
  const body = src.slice(src.indexOf('mountGlobal(card) {'), src.indexOf("body.createDiv('nt-add')"));
  assert.match(body, /body\.addClass\('is-list'\)/);
  assert.match(read('tasks/styles.css'), /\.nd-card-body\.is-list \{[^}]*flex-direction: column/);
  assert.match(read('tasks/styles.css'), /\.nd-card-body > \.nt-list \{[^}]*min-height: 0;[^}]*overflow: auto/);
});

test('the Add boxes’ hints are short enough for one line in a narrow card', () => {
  for (const [file, re] of [['deck/inbox.js', /placeholder: '([^']*Inbox[^']*)'/], ['tasks/widget-global.js', /placeholder: '([^']*Todo[^']*)'/]]) {
    const m = re.exec(read(file));
    assert.ok(m, file);
    assert.ok(m[1].length <= 24, `${file}: “${m[1]}” is ${m[1].length} characters`);
  }
});

test('1.12.0: the Inbox card opens the note it adds, in front, cursor at the end', () => {
  const src = read('deck/inbox.js');
  const add = src.slice(src.indexOf("input.addEventListener('keydown'"), src.indexOf("catch (err)", src.indexOf("input.addEventListener('keydown'")));
  assert.match(add, /createInboxNote\('', v\)[\s\S]*openNewNote\(this\.app, f, \{ end: true \}\)/);
  const open = read('shared/shared-notes.js');
  assert.match(open, /async function openNewNote\(app, file, \{ end = false \} = \{\}\)/);
  assert.match(open, /setActiveLeaf\(leaf, \{ focus: true \}\)/);
});
