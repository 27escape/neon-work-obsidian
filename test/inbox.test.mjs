// Fork: inbox capture names and bodies; Templater basics in templates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const I = load('neon-deck', ['inboxName', 'inboxHeadline', 'inboxTitle', 'inboxLabel', 'inboxBody', 'inboxProps', 'applyTemplate']);
const now = { format: (f) => (f === 'YYYYMMDD_HHmmss' ? '20261113_101503' : '2026-11-13') };

test('inbox note name: the time it was captured; the text goes in the note', () => {
  assert.equal(I.inboxName(now), '20261113_101503');
  assert.equal(I.inboxHeadline('\n  # Look at [[Live Analytics|live analytics]] costs\nmore detail'), 'Look at live analytics costs');
  assert.equal(I.inboxHeadline('- [ ] ring [Steve](https://x.y)\n'), 'ring Steve');
  assert.equal(I.inboxHeadline('   '), '');
});

test('Inbox card label: title property, else the first line after the properties, else the file name', () => {
  const note = '---\ntags:\n  - inbox\nstatus: waiting\n---\n\n# Ideas for the pilot\nmore\n';
  assert.equal(I.inboxLabel(note, 'Given title', '20261113_101503'), 'Given title');
  assert.equal(I.inboxLabel(note, null, '20261113_101503'), 'Ideas for the pilot');
  assert.equal(I.inboxLabel('---\nstatus: waiting\n---\n', '', '20261113_101503'), '20261113_101503');
  assert.equal(I.inboxLabel('Just a line', undefined, 'x'), 'Just a line');
  // bug: the Linter's YAML title rule set title to the file name, and the card then showed 20261119_123434
  assert.equal(I.inboxLabel(note, '20261113_101503', '20261113_101503'), 'Ideas for the pilot');
});

test('inbox note title: the first line, at most 40 characters', () => {
  assert.equal(I.inboxTitle('Short idea\nmore'), 'Short idea');
  const t = I.inboxTitle('in the customer portal example, if the threat has been mitigated surely status should be closed?');
  assert.equal(t, 'in the customer portal example, if the…');
  assert.ok(t.length <= 40);
  assert.equal(I.inboxTitle('x'.repeat(60)), 'x'.repeat(39) + '…'); // no space: cut at 39 + …
  assert.equal(I.inboxTitle('   '), '');
});

test('inbox body and Templater basics', () => {
  // the tag and status are added afterwards by inboxProps (so a template gets them too)
  assert.equal(I.inboxBody('Idea', ' text ', '2026-11-13'), '---\ntitle: "Idea"\ncreated: 2026-11-13\n---\n\ntext\n');
  const m = { format: () => '2026-01-01' };
  assert.equal(I.applyTemplate('# <% tp.file.title %> · <% tp.date.now("YYYY-WW") %> · {{title}}', m, 'Idea'), '# Idea · 2026-01-01 · Idea');
});

test('every inbox note gets the inbox tag and status, keeping its other tags', () => {
  const plain = (x) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(plain(I.inboxProps({}, 'inbox', 'waiting')), { tags: ['inbox'], status: 'waiting' });
  assert.deepEqual(plain(I.inboxProps({ tags: ['idea'], status: 'created' }, '#inbox', 'waiting')), { tags: ['idea', 'inbox'], status: 'waiting' });
  assert.deepEqual(plain(I.inboxProps({ tags: 'idea, Inbox' }, 'inbox', 'waiting')), { tags: ['idea', 'Inbox'], status: 'waiting' });
  assert.deepEqual(plain(I.inboxProps({ tags: ['x'] }, '', '')), { tags: ['x'] });
});

test('inbox card: notes without a status, or with one not in the done list, are still open', () => {
  const J = load('neon-deck', ['inboxOpen', 'inboxList']);
  const done = J.inboxList('completed, Cancelled, stopped');
  assert.equal(J.inboxOpen(undefined, done), true);
  assert.equal(J.inboxOpen('waiting', done), true);
  assert.equal(J.inboxOpen('cancelled', done), false);
  assert.equal(J.inboxOpen(['Completed'], done), false);
  assert.equal(J.inboxOpen('', done), true);
});

test('dashboard rows: whichever cards are missing, each row is filled exactly, nothing overlaps', () => {
  const G = load('neon-deck', ['dashPlan', 'DASH_ROWS', 'DASH_CARDS']);
  const all = Object.keys(G.DASH_CARDS);
  const combos = [all, all.filter((x) => x !== 'time'), all.filter((x) => x !== 'inbox'), all.filter((x) => !['inbox', 'tasks'].includes(x)), all.filter((x) => !['claude', 'time', 'tickets'].includes(x))];
  for (const present of combos) {
    const p = G.dashPlan(G.DASH_ROWS, { present: new Set(present) });
    const byRow = new Map();
    for (const id of present) {
      const c = p.cards[id];
      assert.ok(c, `${id} placed`);
      if (!byRow.has(c.row)) byRow.set(c.row, []);
      byRow.get(c.row).push(c);
    }
    for (const [row, cs] of byRow) {
      cs.sort((a, b) => a.start - b.start);
      let at = 1;
      for (const c of cs) {
        assert.equal(c.start, at, `row ${row}: a gap or overlap`);
        at += c.units;
      }
      assert.equal(at, 13, `row ${row} is not filled`);
    }
  }
});
