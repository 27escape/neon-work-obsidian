// 1.16: People — "Last time" on a person's page (pure).
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-people', ['peopleLastTime']);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('last time: the latest dated heading up to today, and up to four lines under it', () => {
  const text = '---\ntags: [person]\n---\n## 2027-01-05 planned\n- later\n## 2026-11-19 Thu quick call\n\n- one\n- two\n- three\n- four\n- five\n## 2026-11-10 Tue\n- older\n';
  assert.deepEqual(plain(P.peopleLastTime(text, '2026-12-20')), { heading: '2026-11-19 Thu quick call', lines: ['- one', '- two', '- three', '- four'] });
  assert.deepEqual(plain(P.peopleLastTime('## 2026-12-01 call\n## 2026-11-01 x\n- y', '2026-12-20')), { heading: '2026-12-01 call', lines: [] });
  assert.equal(P.peopleLastTime('no headings', '2026-12-20'), null);
});
