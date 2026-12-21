// People on the declarative settings page: the items, their keys, the wording, and the list actions.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { load } from './load.mjs';

const P = load('neon-people', ['NeonPeople', 'NP_DEFAULTS', 'npDateDefsText']);
const plain = (x) => JSON.parse(JSON.stringify(x));
const K = vm.runInNewContext(fs.readFileSync(new URL('../src/kernel/settings-defs.js', import.meta.url), 'utf8') + '\n;({ settingsKeys, settingsLint })', {});

function person(over = {}) {
  const p = Object.create(P.NeonPeople.prototype);
  p.settings = Object.assign({}, plain(P.NP_DEFAULTS), over);
  p.saved = 0;
  p.emitted = 0;
  p.saveSettings = async () => void p.saved++;
  p.emitSoon = () => void p.emitted++;
  return p;
}
const all = (items) => items.flatMap((i) => [i, ...(i.items ? all(i.items) : [])]);
const find = (p, heading) => all(p.settingItems()).find((i) => i.heading === heading);

test('the items hold every setting the old tab had, all real keys, and lint clean', () => {
  const p = person();
  const keys = K.settingsKeys(p.settingItems());
  for (const k of ['personTag', 'folders', 'every', 'ownHeadings', 'groupSize', 'notice', 'everyProp', 'lastProp', 'attendeesProp', 'titleProp']) assert.ok(keys.includes(k), k); // 2.0: showProps is a list of rows
  for (const k of keys) assert.ok(k in P.NP_DEFAULTS, `${k} is a setting`);
  assert.deepEqual(plain(K.settingsLint(p.settingItems())), []);
  const lists = all(p.settingItems()).filter((i) => i.type === 'list').map((i) => i.heading);
  assert.deepEqual(plain(lists), ['Contact folders', 'Properties to show', 'Date properties']);
  assert.equal(p.settingItems().at(-1).heading, 'Advanced');
});

test('lint stays clean with contact folders and dates present', () => {
  const p = person({ contactFolders: [{ path: '2.Meetings', rule: 'attendees' }], dateProps: 'birthday: yearly, leaving: once' });
  assert.deepEqual(plain(K.settingsLint(p.settingItems())), []);
  assert.equal(find(p, 'Contact folders').items.length, 1);
  assert.equal(find(p, 'Date properties').items.length, 2);
});

test('contact folders: add, delete, redraw and save', async () => {
  const p = person();
  let redrawn = 0;
  p.redraw = () => void redrawn++;
  find(p, 'Contact folders').addItem.action();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(plain(p.settings.contactFolders), [{ path: '', rule: 'all' }]);
  p.settings.contactFolders.push({ path: 'b', rule: 'all' });
  find(p, 'Contact folders').onDelete(0);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(plain(p.settings.contactFolders), [{ path: 'b', rule: 'all' }]);
  assert.equal(redrawn, 2);
  assert.equal(p.saved, 2);
});

test('date properties: add and delete write the text setting', async () => {
  const p = person({ dateProps: 'birthday: yearly, started: yearly' });
  p.redraw = () => {};
  find(p, 'Date properties').onDelete(0);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(p.settings.dateProps, 'started: yearly');
  find(p, 'Date properties').addItem.action();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(p.settings.dateProps, 'started: yearly, date: yearly');
});

test('a change rescans, and a bad number is repaired', async () => {
  const p = person();
  p.onSettingChanged('every', '2w');
  assert.equal(p.emitted, 1);
  p.settings.groupSize = -3;
  await p.onSettingChanged('groupSize', -3);
  assert.equal(p.settings.groupSize, 1);
  p.settings.notice = -3;
  await p.onSettingChanged('notice', -3);
  assert.equal(p.settings.notice, 0);
});

// a fake Setting that records what the row's controls do
function renderRow(item) {
  const h = {};
  const chain = { setPlaceholder: () => chain, setValue: () => chain, addOption: () => chain, onChange: (f) => ((h.change = f), chain) };
  const setting = { setClass() {}, addText: (f) => (f(chain), (h.text = h.change)), addDropdown: (f) => (f(chain), (h.drop = h.change)) };
  item.render(setting);
  return h;
}

test('date properties: clearing a name and typing a new one keeps the other rows intact', async () => {
  const p = person({ dateProps: 'birthday: yearly, started: yearly' });
  const rows = find(p, 'Date properties').items.map(renderRow);
  await rows[0].text(''); // select all and type: the first keystroke empties the name
  await rows[0].text('x');
  await rows[0].text('xy');
  assert.equal(p.settings.dateProps, 'xy: yearly, started: yearly');
  await rows[0].drop('once'); // the dropdown after a cleared name
  await rows[0].text('');
  await rows[0].drop('yearly');
  await rows[0].text('z');
  assert.equal(p.settings.dateProps, 'z: yearly, started: yearly');
  await rows[1].text('');
  await rows[1].text('later');
  assert.equal(p.settings.dateProps, 'z: yearly, later: yearly');
});

test('properties to show: picked from the people’s own properties, most used first, five at most (2.0)', () => {
  const { npKnownProps, npShowList, NP_SHOW_MAX } = load('neon-people', ['npKnownProps', 'npShowList', 'NP_SHOW_MAX']);
  assert.equal(NP_SHOW_MAX, 5);
  const fms = [
    { tags: ['person'], jobtitle: 'Lead', location: 'Leeds', contact_every: '2w', aliases: ['S'] },
    { tags: ['person'], jobtitle: 'PM', team: 'Ops', position: 'x' },
    { tags: ['person'], jobtitle: 'Dev', location: 'York', cssclasses: ['a'] },
    null,
  ];
  // tags, aliases, cssclasses and the plugin's own properties are not offered; customer always is
  assert.deepEqual(plain(npKnownProps(fms, ['contact_every', 'last_contact'])), ['jobtitle', 'location', 'position', 'team', 'customer']);
  assert.deepEqual(plain(npShowList('jobtitle, reportsto , , customer')), ['jobtitle', 'reportsto', 'customer']);
  assert.deepEqual(plain(npShowList('a, b, c, d, e, f, g')), ['a', 'b', 'c', 'd', 'e']); // five at most
});

test('properties to show: add, change, reorder and delete keep the setting as text', async () => {
  const p = person();
  p.settings.showProps = 'jobtitle, location';
  const list = find(p, 'Properties to show');
  assert.equal(list.items.length, 2);
  list.onReorder(1, 0);
  assert.equal(p.settings.showProps, 'location, jobtitle');
  list.onDelete(0);
  assert.equal(p.settings.showProps, 'jobtitle');
  for (let i = 0; i < 6; i++) await find(p, 'Properties to show').addItem.action();
  assert.equal(plain(p.settings.showProps.split(', ')).length, 5); // no sixth
});
