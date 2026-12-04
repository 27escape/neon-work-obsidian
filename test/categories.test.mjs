// Fork: customers are the categories (folders in the customers folder, or the customer property).
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const D = load('neon-deck', ['noteCategory', 'refreshCategories', 'CATS', 'CAT_LABEL', 'NEON_CATS', 'catColor', 'TFolder', 'timeCats']);
const folder = (name, children = []) => Object.assign(new D.TFolder(), { name, children });

test('no customers folder: the upstream four stay', () => {
  D.refreshCategories({ vault: { getAbstractFileByPath: () => null } }, '1.Customers');
  assert.deepEqual([...D.CATS], ['projects', 'school', 'admin', 'operations']);
  assert.equal(D.noteCategory({ frontmatter: { admin: true } }, 'x.md'), 'admin');
});

test('customers folder: one category per customer, from the property or the folder', () => {
  const root = folder('1.Customers', [folder('Globex'), folder('Contoso'), folder('Northwind Traders')]);
  D.refreshCategories({ vault: { getAbstractFileByPath: (p) => (p === '1.Customers' ? root : null) } }, '1.Customers');
  assert.deepEqual([...D.CATS], ['contoso', 'globex', 'northwind traders']);
  assert.equal(D.CAT_LABEL['northwind traders'], 'Northwind Traders');
  assert.equal(D.noteCategory({ frontmatter: {} }, '1.Customers/Globex/Meetings/m.md'), 'globex');
  assert.equal(D.noteCategory({ frontmatter: { customer: 'Contoso' } }, '2.Resources/x.md'), 'contoso');
  assert.equal(D.noteCategory({ frontmatter: {} }, '2.Resources/x.md'), null);
  assert.equal(D.noteCategory({ frontmatter: { untracked: true } }, '1.Customers/Globex/x.md'), 'untracked');
  assert.deepEqual([...D.timeCats()], ['contoso', 'globex', 'northwind traders', 'other']);
  assert.equal(D.catColor('contoso'), 'var(--nd-cat-projects)');
  assert.equal(D.catColor('nobody'), 'var(--nd-cat-other)');
});
