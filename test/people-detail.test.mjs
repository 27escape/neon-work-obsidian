// 1.16: People — "Last time" on a person's page (pure).
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-people', ['peopleLastTime', 'NP_STATE_TEXT', 'npDateDefsText']);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('last time: the latest dated heading up to today, and up to four lines under it', () => {
  const text = '---\ntags: [person]\n---\n## 2027-01-05 planned\n- later\n## 2026-11-19 Thu quick call\n\n- one\n- two\n- three\n- four\n- five\n## 2026-11-10 Tue\n- older\n';
  assert.deepEqual(plain(P.peopleLastTime(text, '2026-12-20')), { heading: '2026-11-19 Thu quick call', lines: ['- one', '- two', '- three', '- four'] });
  assert.deepEqual(plain(P.peopleLastTime('## 2026-12-01 call\n## 2026-11-01 x\n- y', '2026-12-20')), { heading: '2026-12-01 call', lines: [] });
  assert.equal(P.peopleLastTime('no headings', '2026-12-20'), null);
});

test('Kevin: links in Last time show as their text', () => {
  const r = P.peopleLastTime('## 2026-11-11 Wed\n- started as did [[@Alan Morris|alan]] on [[SYMCA]]\n', '2026-12-20');
  assert.deepEqual(JSON.parse(JSON.stringify(r.lines)), ['- started as did alan on SYMCA']);
});

test('Kevin: links in the Last time heading show as their text too', () => {
  assert.equal(P.peopleLastTime('## 2026-12-10 Thu [[AI Consulting Skills - Workshop]]\n- x\n', '2026-12-20').heading, '2026-12-10 Thu AI Consulting Skills - Workshop');
});

test('Kevin: a person with no interval reads "no contact interval set"', () => {
  assert.equal(P.NP_STATE_TEXT.off, 'no contact interval set');
});

test('date properties as rows: written back as the setting text', () => {
  assert.equal(P.npDateDefsText([{ key: 'birthday', yearly: true }, { key: ' leaving ', yearly: false }, { key: '', yearly: true }]), 'birthday: yearly, leaving: once');
});
