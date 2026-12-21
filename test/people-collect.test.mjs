// 1.16: People — every source joined into each person's status (pure).
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const P = load('neon-people', ['peopleBuild', 'NP_DEFAULTS']);
const T = '2026-12-20';
const person = (name, fm = {}, text = '') => ({ path: `People/@${name}.md`, basename: `@${name}`, fm: { tags: ['person'], ...fm }, text });
const settings = (over = {}) => ({ ...P.NP_DEFAULTS, every: '2w', ...over });

test('each source counts, the latest wins, and the order is overdue, never, soon, ok, off', () => {
  const people = [
    person('Sam Taylor', { title: '@Sam Taylor', customer: 'Contoso', jobtitle: 'CTO' }, '## 2026-12-01 Tue 121\n- x\n'),
    person('Priya Shah', { last_contact: '2026-12-08' }),
    person('Alex Morgan'),
    person('Jordan Lee', { contact_every: 'never' }),
    person('Lena Novak', { last_contact: '2026-12-09' }),
  ];
  const notes = [
    { path: 'Time Log/2026-12-15.md', basename: '2026-12-15', fm: {}, text: '| 08:29 | [[@Priya Shah]] |', rule: 'all' },
    { path: 'Meetings/Weekly.md', basename: 'Weekly', fm: {}, text: '## 2026-12-14 Mon\n- [[@Alex Morgan]] has monitors\n', rule: 'attendees' },
  ];
  const out = P.peopleBuild({ people, notes, settings: settings(), today: T, me: '' });
  assert.deepEqual(out.map((p) => p.name), ['Sam Taylor', 'Alex Morgan', 'Lena Novak', 'Priya Shah', 'Jordan Lee']);
  const [sam, alex, lena, priya, jordan] = out;
  assert.deepEqual([sam.status.state, sam.status.days, sam.last, sam.customer], ['overdue', 5, '2026-12-01', 'Contoso']);
  assert.deepEqual(JSON.parse(JSON.stringify(sam.props)), [['jobtitle', 'CTO'], ['customer', 'Contoso']]);
  assert.equal(alex.status.state, 'never'); // a passing mention in a Meetings note doesn't count
  assert.equal(lena.status.state, 'soon');
  assert.deepEqual([priya.last, priya.lastFrom.path, priya.status.state], ['2026-12-15', 'Time Log/2026-12-15.md', 'ok']);
  assert.equal(jordan.status.state, 'off');
});

test('own headings can be switched off; "me" is never due; a person with no interval is not followed', () => {
  const sam = person('Sam Taylor', {}, '## 2026-12-18 call\n');
  assert.equal(P.peopleBuild({ people: [sam], notes: [], settings: settings({ ownHeadings: false }), today: T, me: '' })[0].status.state, 'never');
  assert.equal(P.peopleBuild({ people: [sam], notes: [], settings: settings(), today: T, me: 'Sam Taylor' })[0].status.state, 'off');
  assert.equal(P.peopleBuild({ people: [sam], notes: [], settings: settings({ every: '' }), today: T, me: '' })[0].status.state, 'off');
  assert.equal(P.peopleBuild({ people: [person('Alex Morgan', { contact_every: '1w' })], notes: [], settings: settings({ every: '' }), today: T, me: '' })[0].status.state, 'never');
});

test('links go to the person the resolver names, so two people with one name stay apart', () => {
  const a = { ...person('Sam Taylor'), path: 'Contoso/@Sam Taylor.md' };
  const b = { ...person('Sam Taylor'), path: 'Globex/@Sam Taylor.md' };
  const notes = [{ path: 'Time Log/2026-12-15.md', basename: '2026-12-15', fm: {}, text: '[[Globex/@Sam Taylor]]', rule: 'all' }];
  const resolve = (target) => (target.startsWith('Globex/') ? 'Globex/@Sam Taylor.md' : 'Contoso/@Sam Taylor.md');
  const out = P.peopleBuild({ people: [a, b], notes, settings: settings(), today: T, me: '', resolve });
  assert.equal(out.find((p) => p.path === 'Globex/@Sam Taylor.md').last, '2026-12-15');
  assert.equal(out.find((p) => p.path === 'Contoso/@Sam Taylor.md').last, null);
});

test("time off for the People tab: coming days as runs, and weekly days off", () => {
  const T2 = load('neon-tickets', ['peopleLeaveRuns']);
  const e = { name: 'Sam', dates: new Set(['2026-12-10', '2026-12-22', '2026-12-23', '2026-12-24', '2027-01-02', '2027-06-01']), weekdays: new Set([2]) };
  const r = JSON.parse(JSON.stringify(T2.peopleLeaveRuns(e, '2026-12-20', 90)));
  assert.deepEqual(r.runs, [{ from: '2026-12-22', to: '2026-12-24' }, { from: '2027-01-02', to: '2027-01-02' }]);
  assert.deepEqual(r.weekdays, [2]);
  assert.deepEqual(JSON.parse(JSON.stringify(T2.peopleLeaveRuns(null, '2026-12-20'))), { runs: [], weekdays: [] });
});

test('review: Planning\'s "me" written as a link ([[@Jordan Lee]]) is left out too', () => {
  const j = person('Jordan Lee');
  assert.equal(P.peopleBuild({ people: [j], notes: [], settings: settings(), today: T, me: '[[@Jordan Lee]]' })[0].status.state, 'off');
  assert.equal(P.peopleBuild({ people: [j], notes: [], settings: settings(), today: T, me: '[[People/@Jordan Lee|me]]' })[0].status.state, 'off');
});

test('review: a change to a note that was a person (tag removed, deleted, moved out) rebuilds', () => {
  const M = load('neon-people', ['NeonPeople']);
  const p = Object.create(M.NeonPeople.prototype);
  p.settings = { ...P.NP_DEFAULTS };
  p.app = { metadataCache: { getFileCache: () => ({ frontmatter: {} }) } };
  p.known = new Set(['People/@Sam Taylor.md']);
  assert.equal(p.relevant({ path: 'People/@Sam Taylor.md', basename: '@Sam Taylor', extension: 'md' }), true);
  assert.equal(p.relevant({ path: 'Archive/@Sam Taylor.md', basename: '@Sam Taylor', extension: 'md' }, 'People/@Sam Taylor.md'), true);
  assert.equal(p.relevant({ path: 'Other.md', basename: 'Other', extension: 'md' }), false);
});

test('review: only open tasks count under Projects', () => {
  const T2 = load('neon-tickets', ['peopleOwnTasks']);
  const t = (raw, status) => ({ raw, status, file: { path: 'p.md' }, line: 1 });
  const tasks = [t('a [owner:: [[@Sam Taylor]]]', 'todo'), t('b [owner:: [[@Sam Taylor]]]', 'done'), t('c [owner:: [[@Sam Taylor]]]', 'cancelled'), t('d [owner:: Alex]', 'todo')];
  assert.equal(T2.peopleOwnTasks(tasks, 'sam taylor').length, 1);
});

test('Kevin: empty properties are not shown', () => {
  const out = P.peopleBuild({ people: [person('Sam Taylor', { reportsto: null, jobtitle: [], location: '' , customer: 'Contoso' })], notes: [], settings: settings(), today: T, me: '' });
  assert.deepEqual(JSON.parse(JSON.stringify(out[0].props)), [['customer', 'Contoso']]);
});

test('Kevin: notes the Dashboard leaves out (templates, archive, excluded folders) are not people', () => {
  const M = load('neon-people', ['NeonPeople']);
  const p = Object.create(M.NeonPeople.prototype);
  p.settings = { ...P.NP_DEFAULTS };
  p.app = { metadataCache: { getFileCache: () => ({ frontmatter: { tags: ['person'] } }) } };
  const f = { path: 'templates/person_template.md', basename: 'person_template', extension: 'md' };
  p.excluded = () => false;
  assert.equal(p.isPerson(f), true);
  p.excluded = (file) => file.path.startsWith('templates/');
  assert.equal(p.isPerson(f), false);
});

test('Kevin: the customer by its folder name (contoso → Contoso), as the other cards show it', () => {
  const R = load('neon-people', ['peopleBuild', 'NP_DEFAULTS', 'CAT_LABEL']);
  R.CAT_LABEL.e2i = 'E2I';
  const out = R.peopleBuild({ people: [person('Sam Taylor', { customer: 'e2i' }), person('Alex Morgan', { customer: 'Unknown Ltd' })], notes: [], settings: { ...R.NP_DEFAULTS, every: '2w' }, today: T, me: '' });
  assert.equal(out.find((p) => p.name === 'Sam Taylor').customer, 'E2I');
  assert.equal(out.find((p) => p.name === 'Alex Morgan').customer, 'Unknown Ltd');
});

test('Kevin: plain attendee names match a full name, an alias or a first name only one person has', () => {
  const people = [person('Sam Taylor', { aliases: ['sammy'] }), person('Jordan Lee'), person('Alex Morgan'), person('Alex Brown')];
  const notes = [{ path: 'M/Weekly.md', basename: 'Weekly', fm: {}, text: '## 2026-12-14 Mon\nattendees: sammy, jordan, alex, Alex Brown\n', rule: 'attendees' }];
  const out = P.peopleBuild({ people, notes, settings: settings(), today: T, me: '' });
  const last = Object.fromEntries(out.map((p) => [p.name, p.last]));
  assert.equal(last['Sam Taylor'], '2026-12-14'); // alias
  assert.equal(last['Jordan Lee'], '2026-12-14'); // the only Jordan
  assert.equal(last['Alex Morgan'], null); // two Alexes: "alex" names neither
  assert.equal(last['Alex Brown'], '2026-12-14'); // full name
});

test('Kevin: being in a large meeting is shown but doesn\'t make someone in touch', () => {
  const notes = [{ path: 'M/All hands.md', basename: '2026-12-18 All hands', fm: {}, text: 'attendees: Sam Taylor, b, c, d, e', rule: 'attendees' }];
  const sam = P.peopleBuild({ people: [person('Sam Taylor', {}, '## 2026-12-01 call\n')], notes, settings: settings(), today: T, me: '' })[0];
  assert.equal(sam.last, '2026-12-01');
  assert.equal(sam.status.state, 'overdue');
  assert.deepEqual(JSON.parse(JSON.stringify(sam.met)), { date: '2026-12-18', path: 'M/All hands.md' });
});

test('option C: a contact history, newest first, at most eight, from every source', () => {
  const steve = person('Steve Cotton', { last_contact: '2026-12-12' }, '## 2026-11-19 Thu quick call\n- x\n## 121 2026-11-10 Tue\n');
  const notes = [{ path: 'M/Technical Lead Meetings.md', basename: 'Technical Lead Meetings', fm: {}, text: '## 2026-12-04 Fri\nattendees: [[@Steve Cotton]]\n## 2026-11-27 Fri\nattendees: a, b, c, d, [[@Steve Cotton]]\n', rule: 'attendees' }];
  const [s] = P.peopleBuild({ people: [steve], notes, settings: settings(), today: T, me: '' });
  const h = JSON.parse(JSON.stringify(s.history)).map((e) => `${e.date} ${e.kind} ${e.label}`);
  assert.deepEqual(h, ['2026-12-12 spoke Spoke today', '2026-12-04 spoke Technical Lead Meetings', '2026-11-27 met Technical Lead Meetings', '2026-11-19 spoke Thu quick call', '2026-11-10 spoke 121 Tue']);
  assert.equal(s.history[0].path, null);
  assert.equal(s.history[3].path, steve.path);
  const many = person('Sam Taylor', {}, Array.from({ length: 12 }, (_, i) => `## 2026-11-${String(i + 1).padStart(2, '0')} call\n`).join(''));
  assert.equal(P.peopleBuild({ people: [many], notes: [], settings: settings(), today: T, me: '' })[0].history.length, 8);
});

test('Kevin: each history entry says where it came from (a time log, a meeting, their note, Spoke today)', () => {
  const sam = person('Sam Taylor', { last_contact: '2026-12-18' }, '## 2026-12-01 call\n');
  const notes = [
    { path: 'Time Log/2026-11-19.md', basename: '2026-11-19', fm: {}, text: '| 08:29 | [[@Sam Taylor]] |', rule: 'all' },
    { path: 'Meetings/Review.md', basename: 'Review', fm: {}, text: '## 2026-12-10\nattendees: [[@Sam Taylor]]\n', rule: 'attendees' },
  ];
  const [s] = P.peopleBuild({ people: [sam], notes, settings: settings(), today: T, me: '' });
  assert.deepEqual(JSON.parse(JSON.stringify(s.history.map((h) => [h.date, h.source]))), [['2026-12-18', 'spoke'], ['2026-12-10', 'meeting'], ['2026-12-01', 'note'], ['2026-11-19', 'log']]);
});

test('Kevin (16 Dec): a time-log entry in the history is labelled Time log, not its date', () => {
  const notes = [{ path: 'Time Log/2026-12-04.md', basename: '2026-12-04', fm: {}, text: '| 08:29 | [[@Sam Taylor]] |', rule: 'all' }];
  const [s] = P.peopleBuild({ people: [person('Sam Taylor')], notes, settings: settings(), today: T, me: '' });
  assert.equal(s.history[0].label, 'Time log');
});

test('job title: from the job title property (a setting, jobtitle by default), links as names (2.0.2)', () => {
  const people = [person('Sam Taylor', { jobtitle: 'Delivery Lead' }), person('Priya Shah', { role: '[[Product Manager]]' }), person('Alex Morgan')];
  const one = (s) => Object.fromEntries(P.peopleBuild({ people, notes: [], settings: settings(s), today: T, me: '' }).map((p) => [p.name, p.title]));
  assert.equal(P.NP_DEFAULTS.titleProp, 'jobtitle');
  assert.deepEqual(one({}), { 'Sam Taylor': 'Delivery Lead', 'Priya Shah': '', 'Alex Morgan': '' });
  assert.deepEqual(one({ titleProp: 'role' }), { 'Sam Taylor': '', 'Priya Shah': 'Product Manager', 'Alex Morgan': '' });
});
