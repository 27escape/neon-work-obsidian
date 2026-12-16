// 2.0: the People grid's search box has a clear (×) button that shows only when something is typed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { searchBox } = load('neon-people', ['searchBox']);

/** A small stand-in element: enough for searchBox. */
function fake(tag = 'div', o = {}) {
  const e = { tag, cls: String(o.cls || '').split(' ').filter(Boolean), attr: { ...(o.attr || {}) }, kids: [], on: {}, value: '', focused: false };
  e.createEl = (t, oo = {}) => (e.kids.push(fake(t, oo)), e.kids.at(-1));
  e.createDiv = (oo = {}) => e.createEl('div', typeof oo === 'string' ? { cls: oo } : oo);
  e.addEventListener = (k, f) => ((e.on[k] = e.on[k] || []), e.on[k].push(f));
  e.fire = (k, ev = {}) => (e.on[k] || []).forEach((f) => f(ev));
  e.toggleClass = (c, on) => ((e.cls = e.cls.filter((x) => x !== c)), on && e.cls.push(c));
  e.focus = () => (e.focused = true);
  return e;
}

test('the clear button shows only with text, and clearing empties the box and the search', () => {
  const parent = fake();
  const seen = [];
  const input = searchBox(parent, 'Find a person', (v) => seen.push(v));
  const wrap = parent.kids[0];
  const clear = wrap.kids.find((k) => k.cls.includes('search-input-clear-button'));
  assert.ok(wrap.cls.includes('search-input-container'));
  assert.ok(!wrap.cls.includes('nd-search'), "not the Dashboard's nd-search (its styles hide the icon's space)");
  assert.equal(input.attr.placeholder, 'Find a person');
  assert.ok(clear, 'has a clear button');
  assert.equal(clear.attr['aria-label'], 'Clear');
  assert.ok(clear.cls.includes('is-hidden'), 'hidden while empty');
  input.value = 'pri';
  input.fire('input');
  assert.ok(!clear.cls.includes('is-hidden'), 'shown with text');
  clear.fire('click');
  assert.equal(input.value, '');
  assert.ok(clear.cls.includes('is-hidden'));
  assert.ok(input.focused, 'focus back in the box');
  assert.deepEqual(seen, ['pri', '']);
});

test('Escape clears the box when it has text', () => {
  const parent = fake();
  const seen = [];
  const input = searchBox(parent, 'Find', (v) => seen.push(v));
  input.value = 'sam';
  input.fire('input');
  input.fire('keydown', { key: 'Escape', preventDefault() {} });
  assert.equal(input.value, '');
  assert.deepEqual(seen, ['sam', '']);
});
