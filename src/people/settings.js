/* ---- People (1.16): settings ----------------------------------------------------------------------------------
 * The items for the kernel's settings page (settingsPrefix / settingItems in src/kernel): Who is a person, Keeping in
 * touch, What to show, Advanced. Contact folders and date properties are lists of rows. */

/** Date property rows back to the setting's text: "birthday: yearly, leaving: once" (pure). */
const npDateDefsText = (rows) =>
  rows
    .map((r) => ({ key: String(r.key || '').trim(), yearly: !!r.yearly }))
    .filter((r) => r.key)
    .map((r) => `${r.key}: ${r.yearly ? 'yearly' : 'once'}`)
    .join(', ');

Object.assign(NeonPeople.prototype, {
  /** Redraw the settings page after a list changed (the kernel's tab). */
  redraw() {
    if (neonMother && typeof neonMother.redrawSettings === 'function') neonMother.redrawSettings();
  },
  /** Save, then redraw: the list actions. */
  async changedList() {
    await this.saveSettings();
    this.redraw();
  },
  settingItems() {
    const s = this.settings;
    if (!this.saveSoon) this.saveSoon = debounce(() => this.saveSettings(), 600, true);
    // row objects stay put between redraws, so a name cleared while typing keeps its place (as the old tab's did)
    const rows = peopleDateDefs(s.dateProps);
    const keep = () => (s.dateProps = npDateDefsText(rows));
    const editDate = (r, patch) => (Object.assign(r, patch), keep(), this.saveSoon());
    const setDates = () => (keep(), this.changedList());
    const folderRow = (c) => ({
      name: 'Contact folder',
      render: (setting) => {
        setting.setClass('np-set-row');
        setting.addText((t) => suggestPaths(this.app, t.setPlaceholder('Folder').setValue(c.path || '').onChange((v) => ((c.path = normalizePath(v.trim())), this.saveSoon())), 'folder'));
        setting.addDropdown((d) => d.addOption('all', 'Every link counts').addOption('attendees', 'Attendees only').setValue(c.rule === 'attendees' ? 'attendees' : 'all').onChange((v) => ((c.rule = v), this.saveSoon())));
      },
    });
    const dateRow = (r) => ({
      name: 'Date property',
      render: (setting) => {
        setting.setClass('np-set-row');
        setting.addText((t) => t.setPlaceholder('Property').setValue(r.key).onChange((v) => editDate(r, { key: v.trim() })));
        setting.addDropdown((d) => d.addOption('yearly', 'Yearly').addOption('once', 'Once').setValue(r.yearly ? 'yearly' : 'once').onChange((v) => editDate(r, { yearly: v === 'yearly' })));
      },
    });
    return [
      {
        type: 'group',
        heading: 'Who is a person',
        items: [
          { name: 'Person tag', desc: 'Notes with this tag in their tags property are people.', control: { type: 'text', key: 'personTag', placeholder: 'person' } },
          { name: 'Folders', desc: 'Only look in these folders, comma separated; empty is the whole vault.', control: { type: 'text', key: 'folders', placeholder: '1.Customers' } },
        ],
      },
      {
        type: 'group',
        heading: 'Keeping in touch',
        items: [
          { name: 'Contact every', desc: 'How often to be in touch: 1w, 2w, 4w, 10d or 3m; empty follows only people with their own.', control: { type: 'text', key: 'every', placeholder: '2w' } },
          { name: 'Dated headings in a person’s note', desc: 'A dated heading in their own note counts as speaking to them.', control: { type: 'toggle', key: 'ownHeadings' } },
          { name: 'Largest conversation', desc: 'A meeting with up to this many attendees counts as speaking to them.', control: { type: 'number', key: 'groupSize', min: 1 } },
        ],
      },
      {
        type: 'list',
        heading: 'Contact folders',
        emptyState: 'No contact folders. Dated notes in a folder you add count as contact.',
        items: s.contactFolders.map(folderRow),
        addItem: { name: 'Add a contact folder', action: () => (s.contactFolders.push({ path: '', rule: 'all' }), this.changedList()) },
        onDelete: (i) => (s.contactFolders.splice(i, 1), this.changedList()),
      },
      {
        type: 'group',
        heading: 'What to show',
        items: [{ name: 'Properties', desc: 'Properties shown on a person, comma separated; empty ones are left out.', control: { type: 'text', key: 'showProps', placeholder: 'jobtitle, reportsto, customer, location' } }],
      },
      {
        type: 'list',
        heading: 'Date properties',
        emptyState: 'No date properties. Dates are written YYYY-MM-DD.',
        items: rows.map(dateRow),
        addItem: { name: 'Add a date property', action: () => (rows.push({ key: 'date', yearly: true }), setDates()) },
        onDelete: (i) => (rows.splice(i, 1), setDates()),
      },
      {
        type: 'group',
        heading: 'Dates',
        items: [{ name: 'Notice for dates', desc: 'Days ahead that a date shows as coming up.', control: { type: 'number', key: 'notice', min: 0 } }],
      },
      {
        type: 'group',
        heading: 'Advanced',
        items: [
          { name: 'Interval property', desc: 'A person’s own interval (2w), or never to stop following them.', control: { type: 'text', key: 'everyProp', placeholder: 'contact_every' } },
          { name: 'Last contact property', desc: 'Written by Spoke today, the only thing People writes.', control: { type: 'text', key: 'lastProp', placeholder: 'last_contact' } },
          { name: 'Attendees property', desc: 'Who was at a meeting, for folders set to Attendees only.', control: { type: 'text', key: 'attendeesProp', placeholder: 'attendees' } },
        ],
      },
    ];
  },
  /** A setting changed on the page (already stored and saved): repair what the old tab repaired, then rescan. */
  async onSettingChanged(key, value) {
    const s = this.settings;
    if (typeof value === 'string' && value !== value.trim()) {
      s[key] = value.trim();
      await this.saveSettings();
    }
    if (key === 'groupSize') {
      const n = Math.max(1, parseInt(value, 10) || 4);
      if (n !== value) ((s.groupSize = n), await this.saveSettings());
    }
    if (key === 'notice') {
      const n = Math.max(0, Number.isNaN(parseInt(value, 10)) ? 14 : parseInt(value, 10));
      if (n !== value) ((s.notice = n), await this.saveSettings());
    }
    this.emitSoon();
  },
});
