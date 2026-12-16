// Projects (with Planning) on the declarative settings page: keys, wording, and the side effects of each change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { load } from './load.mjs';

const T = load('neon-tickets', ['NeonProjects', 'PROJECTS_DEFAULTS', 'NEON_PLAN']);
const plain = (x) => JSON.parse(JSON.stringify(x));
const K = vm.runInNewContext(fs.readFileSync(new URL('../src/kernel/settings-defs.js', import.meta.url), 'utf8') + '\n;({ settingsKeys, settingsLint })', {});
// every key the old tab set (from its s.<key> = assignments and the controls bound to s.<key>), activityStatuses aside
const OLD_KEYS = [
  'projectTag', 'groupLabel', 'groupProperty', 'customersFolder', 'groupSkip', 'projectFolders', 'projectsFolderName', 'projectFolder', 'projectTemplate',
  'planReportsWhere', 'planReportsFolder', 'planReportsSubfolder', 'planReportProps', 'planHolidayName', 'planMe', 'planMarks', 'planFieldShade',
  'statusNotStarted', 'statusActive', 'statusOnHold', 'statusClosed', 'statusCancelled', 'showTimeline', 'reminders', 'remindDays',
];

function proj(over = {}) {
  const p = Object.create(T.NeonProjects.prototype);
  p.settings = Object.assign({}, plain(T.PROJECTS_DEFAULTS), over);
  p.saved = 0;
  p.applied = 0;
  p.emitted = 0;
  p.marks = 0;
  p.fields = 0;
  p.refreshed = 0;
  p.saveSettings = async () => void p.saved++;
  p.applyProjectSettings = () => void p.applied++;
  p.emitSoon = () => void p.emitted++;
  p.planMarksRefresh = () => void p.marks++;
  p.planFieldsRefresh = () => void p.fields++;
  p.app = { workspace: { getLeavesOfType: () => [{ view: { refresh: () => p.refreshed++ } }] } };
  return p;
}
const all = (items) => items.flatMap((i) => [i, ...(i.items ? all(i.items) : [])]);

test('the items hold every key the old tab set, all real settings, lint clean', () => {
  const p = proj();
  const items = p.settingItems();
  const keys = K.settingsKeys(items);
  for (const k of OLD_KEYS) assert.ok(keys.includes(k), k);
  for (const k of keys) assert.ok(k in T.PROJECTS_DEFAULTS, `${k} is a setting`);
  assert.deepEqual(plain(K.settingsLint(items)), []);
  assert.equal(items[items.length - 1].heading, 'Advanced');
  assert.equal(items.filter((i) => i.heading === 'Advanced').length, 1);
  assert.ok(items.some((i) => i.heading === 'Planning'));
});

test('the Recently done toggles edit activityStatuses', () => {
  const p = proj();
  const rows = all(p.settingItems()).filter((i) => /^Recently done/.test(i.name || ''));
  assert.equal(rows.length, 3);
  let change;
  const chain = { setValue: () => chain, onChange: (f) => ((change = f), chain) };
  rows[2].render({ addToggle: (f) => f(chain) }); // in-progress
  change(true);
  assert.deepEqual(plain(p.settings.activityStatuses), ['done', 'waiting', 'in-progress']);
  rows[0].render({ addToggle: (f) => f(chain) });
  change(false);
  assert.deepEqual(plain(p.settings.activityStatuses), ['waiting', 'in-progress']);
});

test('project and group settings are cleaned, applied and emitted', async () => {
  const p = proj();
  p.settings.projectTag = ' #proj ';
  await p.onSettingChanged('projectTag', ' #proj ');
  assert.equal(p.settings.projectTag, 'proj');
  assert.equal(p.applied, 1);
  assert.equal(p.emitted, 1);
  p.settings.groupLabel = '  ';
  await p.onSettingChanged('groupLabel', '  ');
  assert.equal(p.settings.groupLabel, 'Customer');
  p.settings.groupProperty = '';
  await p.onSettingChanged('groupProperty', '');
  assert.equal(p.settings.groupProperty, 'customer');
  p.settings.customersFolder = ' 2.Areas/ ';
  await p.onSettingChanged('customersFolder', ' 2.Areas/ ');
  assert.equal(p.settings.customersFolder, '2.Areas');
  p.settings.projectFolders = '  ';
  await p.onSettingChanged('projectFolders', '  ');
  assert.equal(p.settings.projectFolders, '');
  await p.onSettingChanged('groupSkip', 'A, B');
  await p.onSettingChanged('statusActive', 'x');
  await p.onSettingChanged('statusNotStarted', 'x');
  await p.onSettingChanged('statusOnHold', 'x');
  await p.onSettingChanged('statusClosed', 'x');
  p.settings.statusCancelled = ' gone ';
  await p.onSettingChanged('statusCancelled', ' gone ');
  assert.equal(p.settings.statusCancelled, 'gone');
  assert.equal(p.applied, 11);
});

test('new-project locations and template only save, cleaned', async () => {
  const p = proj();
  p.settings.projectsFolderName = ' ';
  await p.onSettingChanged('projectsFolderName', ' ');
  assert.equal(p.settings.projectsFolderName, 'Projects');
  p.settings.projectFolder = ' P/ ';
  await p.onSettingChanged('projectFolder', ' P/ ');
  assert.equal(p.settings.projectFolder, 'P');
  p.settings.projectTemplate = ' t.md ';
  await p.onSettingChanged('projectTemplate', ' t.md ');
  assert.equal(p.settings.projectTemplate, 't.md');
  assert.equal(p.applied, 0);
});

test('Planning: report settings are cleaned', async () => {
  const p = proj();
  p.settings.planReportsWhere = 'weird';
  await p.onSettingChanged('planReportsWhere', 'weird');
  assert.equal(p.settings.planReportsWhere, 'folder');
  p.settings.planReportsWhere = 'project';
  await p.onSettingChanged('planReportsWhere', 'project');
  assert.equal(p.settings.planReportsWhere, 'project');
  p.settings.planReportsSubfolder = 'a/b';
  await p.onSettingChanged('planReportsSubfolder', 'a/b');
  assert.equal(p.settings.planReportsSubfolder, 'a b');
  p.settings.planReportProps = ' cssclasses ';
  await p.onSettingChanged('planReportProps', ' cssclasses ');
  assert.equal(p.settings.planReportProps, 'cssclasses');
  p.settings.planReportsFolder = ' R ';
  await p.onSettingChanged('planReportsFolder', ' R ');
  assert.equal(p.settings.planReportsFolder, 'R');
});

test('Planning: holidays name redraws open plans, you applies, plan marks and shading refresh', async () => {
  const p = proj();
  p.settings.planHolidayName = '';
  await p.onSettingChanged('planHolidayName', '');
  assert.equal(p.settings.planHolidayName, 'Holidays');
  assert.equal(p.applied, 1);
  assert.equal(p.refreshed, 1);
  p.settings.planMe = ' [[@Me]] ';
  await p.onSettingChanged('planMe', ' [[@Me]] ');
  assert.equal(p.settings.planMe, '[[@Me]]');
  assert.equal(p.applied, 2);
  await p.onSettingChanged('planMarks', false);
  assert.equal(p.marks, 1);
  await p.onSettingChanged('planFieldShade', false);
  assert.equal(p.fields, 1);
});

test('timeline emits, reminders save, remind days keeps the previous value on a bad entry', async () => {
  const p = proj({ remindDays: 3 });
  p.settingItems();
  await p.onSettingChanged('showTimeline', false);
  assert.equal(p.emitted, 1);
  await p.onSettingChanged('reminders', false);
  for (const bad of [null, '', 'x', NaN, undefined]) {
    p.settings.remindDays = bad;
    await p.onSettingChanged('remindDays', bad);
    assert.equal(p.settings.remindDays, 3, String(bad));
  }
  p.settings.remindDays = 99;
  await p.onSettingChanged('remindDays', 99);
  assert.equal(p.settings.remindDays, 30);
  p.settings.remindDays = -2;
  await p.onSettingChanged('remindDays', -2);
  assert.equal(p.settings.remindDays, 0);
});
