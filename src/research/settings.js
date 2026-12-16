/* ---- Research: settings --------------------------------------------------------------------------------------------
 * The items for the kernel's settings page (settingsPrefix / settingItems in src/kernel): Sections (a list), New notes,
 * Other, Advanced (the status property and its done values). A star in a section's folder pattern stands for any one
 * folder; removing a section never touches its notes. */

Object.assign(NeonResearch.prototype, {
  /** Redraw the settings page after a list changed (the kernel's tab). */
  redraw() {
    if (neonMother && typeof neonMother.redrawSettings === 'function') neonMother.redrawSettings();
  },
  /** Choose or create a folder for a new section, then call `after`. */
  openSectionPicker(after) {
    const modal = new SectionPickModal(this);
    modal.after = after;
    modal.open();
    return modal;
  },
  /** Re-read the notes once the user stops typing a folder path. */
  rescanSoon() {
    if (!this._rescan)
      this._rescan = debounce(async () => {
        const s = this.settings;
        s.root = s.roots.length ? s.roots[0].path : '';
        await this.saveSettings();
        this.emitSoon();
        this.updateLinkHint();
      }, 600, true);
    this._rescan();
  },
  settingItems() {
    const s = this.settings;
    // the row objects stay put between redraws: an edit changes the stored section, never an index into a rebuilt array
    const sectionRow = (r) => ({
      name: 'Section',
      render: (setting) => {
        setting.setClass('nr-set-row');
        setting.addText((t) => t.setPlaceholder('Name').setValue(r.name).onChange((v) => ((r.name = v.trim() || r.path.split('/').pop()), this.saveSoon(), this.emitSoon())));
        setting.addText((t) =>
          suggestPaths(this.app, t.setPlaceholder('Folder, or a pattern like 1.Customers/*/Research').setValue(r.path).onChange((v) => ((r.path = normalizePath(v.trim() || r.path)), this.rescanSoon())), 'folder'),
        );
      },
    });
    return [
      {
        type: 'list',
        heading: 'Sections',
        emptyState: 'No sections yet. Add one to see your research in the Research tab.',
        items: s.roots.map(sectionRow),
        addItem: { name: 'Add a section', action: () => this.openSectionPicker(() => this.redraw()) },
        onDelete: async (i) => {
          s.roots.splice(i, 1);
          if (s.activeRoot >= s.roots.length) s.activeRoot = 0;
          s.root = s.roots.length ? s.roots[0].path : '';
          await this.saveSettings();
          this.emitSoon();
          this.updateLinkHint();
          this.redraw();
        },
      },
      {
        type: 'group',
        heading: 'New notes',
        items: [
          { name: 'Template note', desc: 'A note new research notes start from; {{title}}, {{date}} and {{time}} are filled in.', control: { type: 'file', key: 'noteTemplate', placeholder: 'templates/research_template.md', filter: (f) => f.extension === 'md' } },
          { name: 'Status for new notes', desc: 'Used when there is no template; empty means no status property.', control: { type: 'text', key: 'newStatus', placeholder: 'init' } },
          { name: 'Tags for new notes', desc: 'Comma separated; used when there is no template.', control: { type: 'text', key: 'newNoteTags', placeholder: 'research' } },
        ],
      },
      {
        type: 'group',
        heading: 'Other',
        items: [
          { name: 'Count research as work time', desc: 'Off: new research notes get “untracked: true”, so time tracking skips them.', control: { type: 'toggle', key: 'countAsWork' } },
          { name: 'Link suggestions', desc: 'The status bar offers to link words that match other research note titles.', control: { type: 'toggle', key: 'linkSuggest' } },
        ],
      },
      {
        type: 'group',
        heading: 'Advanced',
        items: [
          { name: 'Status property', desc: 'The note property that holds a research note’s status; only read, never written.', control: { type: 'text', key: 'statusProperty', placeholder: 'status' } },
          { name: 'Done statuses', desc: 'Comma-separated values that count as researched; any other value is still to research.', control: { type: 'text', key: 'doneStatuses', placeholder: 'completed, done, evergreen' } },
        ],
      },
    ];
  },
  /** A setting changed on the page (already stored and saved): what the old tab did on change. */
  async onSettingChanged(key, value) {
    const s = this.settings;
    const text = (v) => (typeof v === 'string' ? v.trim() : '');
    const fix = async (clean) => {
      const was = s[key];
      s[key] = clean(was);
      if (s[key] !== was) await this.saveSettings();
    };
    switch (key) {
      case 'statusProperty':
        await fix((v) => text(v) || 'status');
        this.emitSoon();
        break;
      case 'doneStatuses':
        this.emitSoon();
        break;
      case 'noteTemplate':
      case 'newStatus':
        await fix(text);
        break;
      case 'linkSuggest':
        this.updateLinkHint();
        break;
      default:
        break;
    }
  },
});
