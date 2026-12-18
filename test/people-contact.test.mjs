// 1.16: People — last contact from the person's own headings, contact folders and attendees (pure).
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-people', ['peopleHeadingDates', 'peopleOwnLast', 'peopleLinksIn', 'peopleNoteContacts', 'peopleNoteContactsBoth']);
const T = '2026-12-20';
const obj = (m) => Object.fromEntries(m);

test('own note: the latest dated heading up to today', () => {
  const text = '---\ntitle: x\n---\n## 2027-01-05 planned\n- x\n## 2026-11-19 Thu quick call\n- y\n# 121 2026-11-10 Tue\n## Week 51\n';
  assert.equal(P.peopleOwnLast(text, T), '2026-11-19');
  assert.equal(P.peopleOwnLast('no headings', T), null);
  assert.equal(P.peopleOwnLast('## 2026-12-20 today', T), '2026-12-20');
});

test('links: targets without alias, heading or .md; embeds left out', () => {
  assert.deepEqual([...P.peopleLinksIn('see [[People/@Sam Taylor|sam]] and [[@Priya Shah#Notes]] and ![[@Alex Morgan]] and [[@Jordan Lee.md]]')], ['People/@Sam Taylor', '@Priya Shah', '@Jordan Lee']);
});

test('every link counts: at the dated heading above, else the file name date', () => {
  const text = '# Time log\n| 08:29 | [[@Sam Taylor]] |\n## 2026-12-14 Mon\n- with [[@Priya Shah|priya]]\n## 2027-02-01 later\n- [[@Alex Morgan]]\n';
  const m = obj(P.peopleNoteContacts(text, {}, { rule: 'all', attendeesProp: 'attendees', fileName: '2026-11-16', today: T }));
  assert.equal(m['@Sam Taylor'], '2026-11-16');
  assert.equal(m['@Priya Shah'], '2026-12-14');
  assert.equal(m['@Alex Morgan'], undefined); // in the future
});

test('attendees only: the attendees property and a dated heading\'s own line', () => {
  const text = '## 2026-12-14 Mon with [[@Sam Taylor]]\n- [[@Alex Morgan]] has monitors at his house\n## 2026-12-07 Mon\n- [[@Sam Taylor]]\n';
  const m = obj(P.peopleNoteContacts(text, { attendees: ['[[@Priya Shah]]'] }, { rule: 'attendees', attendeesProp: 'attendees', fileName: '2026-11-10 AI Policy', today: T }));
  assert.equal(m['@Sam Taylor'], '2026-12-14');
  assert.equal(m['@Alex Morgan'], undefined);
  assert.equal(m['@Priya Shah'], '2026-11-10');
  const none = obj(P.peopleNoteContacts('text', { attendees: '[[@Priya Shah]]' }, { rule: 'attendees', attendeesProp: 'attendees', fileName: 'Weekly', today: T }));
  assert.equal(none['@Priya Shah'], undefined); // no date anywhere
  const dated = obj(P.peopleNoteContacts('text', { attendees: '[[@Priya Shah]]', date: '2026-12-01' }, { rule: 'attendees', attendeesProp: 'attendees', fileName: 'Weekly', today: T }));
  assert.equal(dated['@Priya Shah'], '2026-12-01');
});

test('links inside code fences are ignored; the later date wins', () => {
  const text = '## 2026-12-01\n```\n[[@Sam Taylor]]\n```\n## 2026-12-10\n[[@Priya Shah]]\n## 2026-12-03\n[[@Priya Shah]]\n';
  const m = obj(P.peopleNoteContacts(text, {}, { rule: 'all', attendeesProp: 'attendees', fileName: 'x', today: T }));
  assert.equal(m['@Sam Taylor'], undefined);
  assert.equal(m['@Priya Shah'], '2026-12-10');
});

test('review: an aliased link in a table row (Obsidian escapes the |) still counts', () => {
  assert.deepEqual([...P.peopleLinksIn('| 08:29 | [[@Sam Taylor\\|sam]] |')], ['@Sam Taylor']);
});

test('Kevin: an attendees line in a dated section counts at that date: names or links, both forms', () => {
  const text = '## 2026-12-14 Mon\nattendees: Sam Taylor, [[@Priya Shah|priya]]\n- [[@Alex Morgan]] mentioned\n## 2026-12-07 Mon\n- attendees:: jordan\n## 2026-11-30 Mon\nnotes only\n';
  for (const rule of ['attendees', 'all']) {
    const m = obj(P.peopleNoteContacts(text, {}, { rule, attendeesProp: 'attendees', fileName: 'Weekly', today: T }));
    assert.equal(m['name:sam taylor'], '2026-12-14', rule);
    assert.equal(m['@Priya Shah'], '2026-12-14', rule);
    assert.equal(m['name:jordan'], '2026-12-07', rule);
  }
  const att = obj(P.peopleNoteContacts(text, {}, { rule: 'attendees', attendeesProp: 'attendees', fileName: 'Weekly', today: T }));
  assert.equal(att['@Alex Morgan'], undefined);
});

test('Kevin: plain names in the attendees property count too', () => {
  const m = obj(P.peopleNoteContacts('', { attendees: 'kevin, [[@Sam Taylor]]' }, { rule: 'attendees', attendeesProp: 'attendees', fileName: '2026-12-01 Standup', today: T }));
  assert.equal(m['name:kevin'], '2026-12-01');
  assert.equal(m['@Sam Taylor'], '2026-12-01');
});

const both = (text, fm, over = {}) => {
  const r = P.peopleNoteContactsBoth(text, fm, { rule: 'attendees', attendeesProp: 'attendees', fileName: 'Weekly', today: T, groupSize: 4, ...over });
  return { spoke: obj(r.spoke), met: obj(r.met) };
};

test('Kevin: up to 4 attendees is speaking to them; more is being in a meeting', () => {
  const r = both('## 2026-12-14 Mon\nattendees: a, b, c, d\n## 2026-12-07 Mon\nattendees: a, b, c, d, e\n', {});
  assert.equal(r.spoke['name:a'], '2026-12-14');
  assert.equal(r.met['name:e'], '2026-12-07');
  assert.equal(r.spoke['name:e'], undefined);
  assert.equal(r.met['name:a'], '2026-12-07');
});

test('Kevin: contact: direct | group | none overrides, for the note or for one section', () => {
  const big = '## 2026-12-14 Mon\nattendees: a, b, c, d, e\n';
  assert.equal(both(big, { contact: 'direct' }).spoke['name:e'], '2026-12-14');
  const small = '## 2026-12-14 Mon\nattendees: a, b\n';
  assert.equal(both(small, { contact: 'group' }).met['name:a'], '2026-12-14');
  assert.equal(both(small, { contact: 'group' }).spoke['name:a'], undefined);
  assert.equal(both(small, { contact: 'none' }).met['name:a'], undefined);
  const sections = '## 2026-12-14 Mon\ncontact: none\nattendees: a\n## 2026-12-07 Mon\ncontact: direct\nattendees: a, b, c, d, e, f\n';
  const s = both(sections, {});
  assert.equal(s.spoke['name:a'], '2026-12-07');
  assert.equal(s.spoke['name:f'], '2026-12-07');
});

test('Kevin: a time log (every link counts) is always speaking to them; the attendees property counts by size too', () => {
  const t = both('| 08:29 | [[@Sam Taylor]] |', {}, { rule: 'all', fileName: '2026-11-16' });
  assert.equal(t.spoke['@Sam Taylor'], '2026-11-16');
  const prop = both('', { attendees: 'a, b, c, d, e' }, { fileName: '2026-12-01 All hands' });
  assert.equal(prop.met['name:a'], '2026-12-01');
});

test('option C: every contact in a note, for the history (not only the latest)', () => {
  const r = P.peopleNoteContactsBoth('## 2026-12-04 Fri\nattendees: [[@Steve Cotton|steve]]\n## 2026-11-27 Fri\nattendees: [[@Andrew Rogers|andrew]] [[@Steve Cotton|steve]]\n## 2026-11-20\nattendees: a, b, c, d, [[@Steve Cotton]]\n', {}, { rule: 'attendees', attendeesProp: 'attendees', fileName: 'Technical Lead Meetings', today: T, groupSize: 4 });
  const steve = r.events.filter((e) => e.target === '@Steve Cotton').map((e) => `${e.date} ${e.kind}`);
  assert.deepEqual(JSON.parse(JSON.stringify(steve)), ['2026-12-04 spoke', '2026-11-27 spoke', '2026-11-20 met']);
});

test('a time log: the Time section’s own entries for time spent in a person’s note are not contact (2.0, Andrew, 18 Dec)', () => {
  const log = [
    '## Done',
    '- Worked on [[1.Customers/E2I/People/@Andrew Rogers|@Andrew Rogers]] (4m)',
    '- Worked on [[Technical Lead Meetings]] (1h 55m)',
    '- call with [[@Sam Taylor]] about the move',
    '',
    '| Time | Min | Category | Note | Source |',
    '| --- | --- | --- | --- | --- |',
    '| 08:56 | 4 | e2i | [[@Andrew Rogers]] | auto |',
    '| 10:00 | 30 | e2i | [[@Priya Shah]] | manual |',
  ].join('\n');
  const m = obj(P.peopleNoteContacts(log, {}, { rule: 'all', attendeesProp: 'attendees', fileName: '2026-12-18', today: T }));
  const keys = Object.keys(m).join(' ');
  assert.doesNotMatch(keys, /andrew/i, keys);
  assert.match(keys, /sam taylor/i, keys); // written by hand: still counts
  assert.match(keys, /priya shah/i, keys); // time added by hand: still counts
});
