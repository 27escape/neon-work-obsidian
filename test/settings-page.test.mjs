// fork 1.6: the settings page's groups and levels, its search, and Detect settings from my vault.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
class Stub {}
const obsidian = new Proxy({}, { get: () => Stub });
const K = vm.runInNewContext(src('src/kernel/settings-groups.js') + '\n' + src('src/kernel/detect.js') + '\n;({ SETTINGS_GROUPS, SETTINGS_LEVELS, settingsGroupInfo, settingsMatch, detectConventions, detectTop })', { Modal: Stub, TFolder: Stub, getAllTags: () => [], require: () => obsidian });
const plain = (x) => JSON.parse(JSON.stringify(x));

test('every heading in every module’s settings has a group, on a real level', () => {
  const files = { 'neon-deck': 'deck', 'neon-tasks': 'tasks', 'neon-tickets': 'tickets', 'neon-research': 'research', 'neon-time': 'time', 'neon-write': 'write', 'neon-people': 'people' };
  const levels = K.SETTINGS_LEVELS.map(([k]) => k);
  for (const [id, dir] of Object.entries(files)) {
    const code = src(`src/${dir}/settings.js`);
    for (const m of code.matchAll(/setName\('([^']+)'\)\.setHeading\(\)/g)) assert.ok(K.SETTINGS_GROUPS[`${id}:${m[1]}`], `${id}:${m[1]} is not in SETTINGS_GROUPS`);
    // settings before the first heading make a group of their own
    const firstHeading = code.indexOf('.setHeading()');
    const firstSetting = code.search(/new Setting\(containerEl\)\s*\n?\s*\.setName\(/);
    if (firstSetting >= 0 && (firstHeading < 0 || firstSetting < firstHeading - 60)) assert.ok(K.SETTINGS_GROUPS[`${id}:`], `${id}: (before the first heading) is not in SETTINGS_GROUPS`);
  }
  for (const [k, [lv]] of Object.entries(K.SETTINGS_GROUPS)) assert.ok(levels.includes(lv), k);
  assert.equal(K.settingsGroupInfo('nobody:Nothing')[0], 'more'); // unknown: Customize
});

test('search: every word, any order, any case', () => {
  assert.equal(K.settingsMatch('Planning reports folder Where Report saves', 'report folder'), true);
  assert.equal(K.settingsMatch('Planning reports folder', 'FOLDER planning'), true);
  assert.equal(K.settingsMatch('Planning reports folder', 'holiday'), false);
  assert.equal(K.settingsMatch('anything', ''), true);
});

test('detect: a customer vault', () => {
  const snap = {
    folders: ['1.Customers', '1.Customers/Contoso', '1.Customers/Contoso/Projects', '1.Customers/Globex', '1.Customers/Globex/Projects', '2.Resources', '2.Resources/templates', '2.Resources/Inbox', '4.Archive'],
    notes: [
      { path: 'a.md', tags: ['project'], fm: { status: 'inprogress', customer: 'contoso' } },
      { path: 'b.md', tags: ['project'], fm: { status: 'init', customer: 'globex' } },
      { path: '2.Resources/templates/project_template.md', tags: [], fm: {} },
      { path: '2.Resources/templates/inbox_template.md', tags: [], fm: {} },
    ],
    taskTags: { task: 40, decision: 3 },
    taskLines: 50,
    templateFolder: '',
  };
  const cur = { tickets: { customersFolder: '1.Customers', groupLabel: 'Customer', projectTag: 'project', groupProperty: 'customer' }, tasks: { taskTag: '#task' }, deck: {}, kernel: { baseFolder: '' } };
  const rows = plain(K.detectConventions(snap, cur));
  const by = Object.fromEntries(rows.map((r) => [r.id, r]));
  assert.equal(by['tickets:customersFolder'].value, '1.Customers');
  assert.equal(by['tickets:customersFolder'].same, true); // already set
  assert.equal(by['tickets:groupLabel'].value, 'Customer');
  assert.equal(by['tasks:taskTag'].value, '#task');
  assert.equal(by['tickets:projectTemplate'].value, '2.Resources/templates/project_template.md');
  assert.equal(by['deck:inboxTemplate'].value, '2.Resources/templates/inbox_template.md');
  assert.equal(by['deck:inboxFolder'].value, '2.Resources/Inbox');
  assert.equal(by['deck:inboxFolder'].same, false); // no base folder yet: an empty setting means Inbox at the root
  assert.equal(by['kernel:baseFolder'].value, '2.Resources');
  assert.equal(by['kernel:baseFolder'].same, false);
  assert.equal(by['deck:excludeFolders'].value, '4.Archive');
  assert.equal(by['tickets:projectFolders'], undefined);
});

test('detect: a PARA vault (Areas, 1.Projects, #todo tasks)', () => {
  const snap = {
    folders: ['1.Projects', '1.Projects/Website', '2.Areas', '2.Areas/Health', '3.Resources'],
    notes: [{ path: 'x.md', tags: ['projects'], fm: { status: 'active', area: '[[Health]]' } }],
    taskTags: { todo: 12, task: 1 },
    taskLines: 20,
  };
  const by = Object.fromEntries(plain(K.detectConventions(snap, { tickets: {}, tasks: {}, deck: {}, kernel: {} })).map((r) => [r.id, r]));
  assert.equal(by['tickets:customersFolder'].value, '2.Areas');
  assert.equal(by['tickets:groupLabel'].value, 'Area');
  assert.equal(by['tickets:groupProperty'].value, 'area');
  assert.equal(by['tickets:projectTag'].value, 'projects');
  assert.equal(by['tickets:projectFolders'].value, '1.Projects');
  assert.equal(by['tasks:taskTag'].value, '#todo'); // #task is on too few task lines
  assert.equal(by['kernel:baseFolder'].value, '3.Resources');
});

test('detect: an empty location that already means what was found counts as set', () => {
  const rows = plain(K.detectConventions({ folders: ['2.Resources', '2.Resources/Inbox'], notes: [] }, { tickets: {}, tasks: {}, deck: { inboxFolder: '' }, kernel: { baseFolder: '2.Resources' } }));
  assert.equal(rows.find((r) => r.id === 'deck:inboxFolder').same, true);
  // project_template wins over another note with project in its name
  const t = plain(K.detectConventions({ folders: ['T'], notes: [{ path: 'T/project_plan.md' }, { path: 'T/project_template.md' }], templateFolder: 'T' }, { tickets: {}, tasks: {}, deck: {}, kernel: {} }));
  assert.equal(t.find((r) => r.id === 'tickets:projectTemplate').value, 'T/project_template.md');
});

// Kevin: the version line showed twice at the foot of the settings page, with "made with Claude"
test('the settings page has one version line, and no "made with Claude" anywhere', () => {
  for (const f of ['deck', 'research', 'tasks', 'time', 'write', 'tickets']) assert.doesNotMatch(src(`src/${f}/settings.js`), /madeWith|versionLine/, f);
  assert.equal((src('src/kernel/settings-page.js').match(/versionLine\(/g) || []).length, 1);
  const all = ['src/shared/shared-notes.js', 'src/deck/dashboard.js', 'src/kernel/settings-page.js'].map(src).join('\n');
  assert.doesNotMatch(all, /[Mm]ade with Claude/);
});
