/* ---- People (2.0): settings ----------------------------------------------------------------------------------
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
  /** The properties people's notes use, for the Properties to show list (model.js npKnownProps). */
  knownProps() {
    if (!this.app || !this.app.vault) return npKnownProps([], [this.settings.everyProp, this.settings.lastProp]);
    const fms = this.app.vault.getMarkdownFiles().filter((f) => this.isPerson(f)).map((f) => (this.app.metadataCache.getFileCache(f) || {}).frontmatter);
    return npKnownProps(fms, [this.settings.everyProp, this.settings.lastProp, ...peopleDateDefs(this.settings.dateProps).map((d) => d.key)]);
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
    // 2.0: properties to show, as a list of rows picked from the people's own properties, five at most, in order
    const shows = (this.showRows = this.showRows && this.showRows.text === s.showProps ? this.showRows : { text: s.showProps, rows: npShowList(s.showProps).map((key) => ({ key })) });
    const keepShow = () => (shows.text = s.showProps = shows.rows.map((r) => r.key).filter(Boolean).join(', '));
    const known = this.knownProps();
    const showRow = (r) => ({
      name: 'Property',
      render: (setting) => {
        setting.setClass('np-set-row');
        setting.addDropdown((d) => {
          for (const k of known.includes(r.key) ? known : [r.key, ...known]) d.addOption(k, npPropLabel(k) === k ? k : `${npPropLabel(k)} (${k})`);
          d.setValue(r.key).onChange((v) => ((r.key = v), keepShow(), this.saveSoon()));
        });
      },
    });
    const addShow = () => {
      if (shows.rows.length >= NP_SHOW_MAX) return void new Notice(`${NP_SHOW_MAX} properties at most: more would wrap on a normal screen.`);
      const used = new Set(shows.rows.map((r) => r.key));
      const pick = [...known, ...npShowList(NP_DEFAULTS.showProps)].find((k) => !used.has(k)) || [...Array(NP_SHOW_MAX + 1)].map((_, i) => `property${i ? i + 1 : ''}`).find((k) => !used.has(k));
      shows.rows.push({ key: pick });
      keepShow();
      return this.changedList();
    };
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
        type: 'list',
        heading: 'Properties to show',
        emptyState: `None. Add up to ${NP_SHOW_MAX} of the properties your people notes use; empty ones are left out.`,
        items: shows.rows.map(showRow),
        addItem: { name: 'Add a property', action: addShow },
        onDelete: (i) => (shows.rows.splice(i, 1), keepShow(), this.changedList()),
        onReorder: (a, b) => (shows.rows.splice(b, 0, ...shows.rows.splice(a, 1)), keepShow(), this.changedList()),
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
          { name: 'Job title property', desc: 'Shown under each name on the People tab and beside it on a person’s page.', control: { type: 'text', key: 'titleProp', placeholder: 'jobtitle' } },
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
