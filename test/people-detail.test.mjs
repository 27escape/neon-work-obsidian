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

test('option C: the Status tile and the interval in words', () => {
  const P2 = load('neon-people', ['npStatusTile', 'npEveryText']);
  assert.deepEqual(JSON.parse(JSON.stringify(P2.npStatusTile({ state: 'overdue', days: 4 }))), ['Overdue', '4 days']);
  assert.deepEqual(JSON.parse(JSON.stringify(P2.npStatusTile({ state: 'soon', days: 0 }))), ['Due soon', 'today']);
  assert.deepEqual(JSON.parse(JSON.stringify(P2.npStatusTile({ state: 'off', days: 0 }))), ['Not followed', 'no contact interval set']);
  assert.equal(P2.npEveryText(7), 'every 1 week');
  assert.equal(P2.npEveryText(14), 'every 2 weeks');
  assert.equal(P2.npEveryText(10), 'every 10 days');
});

test('Kevin: an excerpt of a contact — the dated section, its first ten lines, stopping at the next dated heading', () => {
  const P3 = load('neon-people', ['peopleExcerpt']);
  const text = '---\nx: 1\n---\n## 2026-12-04 Fri\n\nattendees: [[@Steve Cotton|steve]]\n\n- one\n- two\n### 2026-11-27 Fri\n- older\n';
  assert.deepEqual(JSON.parse(JSON.stringify(P3.peopleExcerpt(text, '2026-12-04', { max: 10 }))), { heading: '2026-12-04 Fri', lines: ['attendees: steve', '- one', '- two'], more: false });
  const long = '## 2026-11-27 Fri\n' + Array.from({ length: 14 }, (_, i) => `- line ${i}`).join('\n') + '\n### notes\n- still in it\n## 2026-11-20\n- next';
  const ex = P3.peopleExcerpt(long, '2026-11-27', { max: 10 });
  assert.equal(ex.lines.length, 10);
  assert.equal(ex.more, true);
  // no dated section (a time log): the lines that mention them
  const log = '# Time log\n| 08:29 | [[@Steve Cotton]] |\n| 09:00 | [[Other]] |\n';
  const t = P3.peopleExcerpt(log, '2026-11-16', { max: 10, mentions: (l) => l.includes('@Steve Cotton') });
  assert.deepEqual(JSON.parse(JSON.stringify(t)), { heading: null, lines: ['| 08:29 | Steve Cotton |'], more: false });
});

test('Kevin: Last time leaves out time logs and Spoke today; two different notes', () => {
  const P4 = load('neon-people', ['npLastTwo']);
  const h = [
    { date: '2026-12-18', path: null, source: 'spoke' },
    { date: '2026-12-16', path: 'Time Log/2026-12-16.md', source: 'log' },
    { date: '2026-12-10', path: 'M/Review.md', source: 'meeting' },
    { date: '2026-12-03', path: 'M/Review.md', source: 'meeting' },
    { date: '2026-12-01', path: 'People/@Sam.md', source: 'note' },
  ];
  assert.deepEqual(JSON.parse(JSON.stringify(P4.npLastTwo(h).map((x) => x.date))), ['2026-12-10', '2026-12-01']);
});

test('Kevin (16 Dec): a person box in the grid shows the status and the last contact', () => {
  const P5 = load('neon-people', ['peopleBoxText']);
  const plain = (x) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(plain(P5.peopleBoxText({ status: { state: 'overdue', days: 5 }, last: '2026-12-04' })), { status: 'Overdue · 5 days', last: 'Last spoke 4 Dec' });
  assert.deepEqual(plain(P5.peopleBoxText({ status: { state: 'never', days: 0 }, last: null })), { status: 'Never contacted', last: 'No contact found' });
  assert.deepEqual(plain(P5.peopleBoxText({ status: { state: 'ok', days: 9 }, last: '2026-12-10' })), { status: 'In touch · due in 9 days', last: 'Last spoke 10 Dec' });
});

test('property names read as words on a person’s page (2.0)', () => {
  const { npPropLabel } = load('neon-people', ['npPropLabel']);
  assert.equal(npPropLabel('jobtitle'), 'Job title');
  assert.equal(npPropLabel('reportsto'), 'Reports to');
  assert.equal(npPropLabel('reports_to'), 'Reports to');
  assert.equal(npPropLabel('job-title'), 'Job title');
  assert.equal(npPropLabel('startDate'), 'Start date');
  assert.equal(npPropLabel('location'), 'Location');
  assert.equal(npPropLabel('phone number'), 'Phone number');
  assert.equal(npPropLabel(''), '');
});

test('a list property shows its first three values and how many more (2.0)', () => {
  const { npPropValue } = load('neon-people', ['npPropValue']);
  assert.deepEqual(JSON.parse(JSON.stringify(npPropValue(['[[@Sam Taylor]]', 'Priya Shah']))), { text: 'Sam Taylor, Priya Shah', more: 0, all: 'Sam Taylor, Priya Shah' });
  assert.deepEqual(JSON.parse(JSON.stringify(npPropValue(['a', 'b', 'c', 'd', 'e']))), { text: 'a, b, c', more: 2, all: 'a, b, c, d, e' });
  assert.deepEqual(JSON.parse(JSON.stringify(npPropValue('[[Leeds|Leeds office]]'))), { text: 'Leeds office', more: 0, all: 'Leeds office' });
  assert.equal(npPropValue(null).text, '');
  assert.equal(npPropValue([]).text, '');
});
