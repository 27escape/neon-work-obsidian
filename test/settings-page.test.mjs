// Detect settings from my vault.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
class Stub {}
const obsidian = new Proxy({}, { get: () => Stub });
const K = vm.runInNewContext(src('src/kernel/detect.js') + '\n;({ detectConventions, detectTop })', { Modal: Stub, TFolder: Stub, getAllTags: () => [], require: () => obsidian });
const plain = (x) => JSON.parse(JSON.stringify(x));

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
