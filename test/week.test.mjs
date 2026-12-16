// 1.8: This week — the view replaces the weekly review note; Save as note writes plain names, no links.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { load } from './load.mjs';

const W = load('neon-deck', ['weekMin', 'weekPlain', 'weekDays', 'weekMarkdown', 'WEEK_BACK']);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('minutes and plain text', () => {
  assert.equal(W.weekMin(0), '0m');
  assert.equal(W.weekMin(45), '45m');
  assert.equal(W.weekMin(120), '2h');
  assert.equal(W.weekMin(750.4), '12h 30m');
  assert.equal(W.weekPlain('#task Ring [[1.Customers/Contoso/@Sam Taylor|Sam]] about [[Pilot - Live Analytics]] and [the doc](https://x.y) #urgent'), 'Ring Sam about Pilot - Live Analytics and the doc');
  assert.equal(W.weekPlain('see [[Plan#Risks]]'), 'see Plan');
});

test('finished items by day, newest first', () => {
  const t = (d, h) => new Date(2026, 10, d, h).valueOf();
  const g = plain(W.weekDays([{ t: t(30, 9), text: 'a' }, { t: t(2, 10), text: 'b' }, { t: t(30, 15), text: 'c' }]));
  assert.deepEqual(g.map((x) => [x.day, x.items.map((i) => i.text)]), [['2026-11-02', ['b']], ['2026-11-30', ['c', 'a']]].sort((p, q) => (p[0] < q[0] ? 1 : -1)));
});

test('the saved copy: no [[links]], every part present', () => {
  const md = W.weekMarkdown({
    id: '2026-W49',
    title: '30 Nov – 6 Dec 2026',
    line: '5 tasks done, mostly Contoso.',
    days: [{ label: 'Monday 30 Nov', items: [{ kind: 'task', text: 'Ring [[@Sam Taylor|Sam]] #task', src: '[[Todo]]' }, { kind: 'ticket', text: 'Pilot - Live Analytics', src: 'Contoso' }] }],
    time: { total: 750, rows: [{ label: 'Contoso', min: 600 }, { label: 'Other', min: 150 }] },
    created: [{ name: 'Meeting notes', folder: '1.Customers/Contoso/Meetings' }],
    edited: [],
    editedNote: 'Edited notes',
  });
  assert.ok(!/\[\[|\]\]/.test(md), md);
  assert.match(md, /^---\nweek: 2026-W49\n---\n# Week 49 · 30 Nov – 6 Dec 2026\n\n> 5 tasks done, mostly Contoso\.\n/);
  assert.match(md, /### Monday 30 Nov\n\n- Ring Sam \(Todo\)\n- Project: Pilot - Live Analytics \(Contoso\)\n/);
  assert.match(md, /## Time · 12h 30m\n\n- Contoso: 10h\n- Other: 2h 30m\n/);
  assert.match(md, /## New notes \(1\)\n\n- Meeting notes · 1\.Customers\/Contoso\/Meetings\n/);
  assert.match(md, /## Edited notes \(0\)\n\nNone\.\n$/);
  assert.match(W.weekMarkdown({ id: '2026-W01', title: 'x', line: 'y', days: [], time: null, created: [], edited: [] }), /## Done\n\nNothing finished\./);
});

test('the view can only go back as far as ticked tasks are kept', () => {
  const src = fs.readFileSync(new URL('../src/tasks/done.js', import.meta.url), 'utf8');
  const days = Number(/const DONE_DAYS = (\d+)/.exec(src)[1]);
  assert.ok((W.WEEK_BACK + 1) * 7 <= days, `${W.WEEK_BACK} weeks back needs ${(W.WEEK_BACK + 1) * 7} days of ticked tasks; Tasks keeps ${days}`);
});

test('a note is created when its created property says, else when its file was (2.0)', () => {
  const { weekCreated } = load('neon-deck', ['weekCreated']);
  const ctime = new Date(2026, 11, 16, 11, 0).getTime(); // rewritten today
  assert.equal(weekCreated({ created: '2026-11-09' }, ctime), new Date(2026, 10, 9).getTime());
  assert.equal(weekCreated({ created: '2026-11-09T08:30' }, ctime), new Date(2026, 10, 9, 8, 30).getTime());
  assert.equal(weekCreated({ created: '2026-11-09 08:30:15' }, ctime), new Date(2026, 10, 9, 8, 30, 15).getTime());
  assert.equal(weekCreated({ created: 'last week' }, ctime), ctime); // not a date: the file's
  assert.equal(weekCreated({ created: '2026-13-40' }, ctime), ctime);
  assert.equal(weekCreated({}, ctime), ctime);
  assert.equal(weekCreated(null, ctime), ctime);
});
