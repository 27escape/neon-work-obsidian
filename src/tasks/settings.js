/* ---- Tasks (1.16): settings ------------------------------------------------------------------------------------
 * The items for the kernel's settings page (settingsPrefix / settingItems in src/kernel): Tasks, Todo, New notes.
 * The note kinds are a list of rows (add, delete, reorder). What the old tab explained at length is in the README's
 * Tasks section, which the Help for Tasks row opens. */

Object.assign(NeonTasks.prototype, {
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
    const types = s.noteTypes;
    // row objects are the stored ones, so a name cleared while typing keeps its place
    const typeRow = (ty) => ({
      name: 'Note kind',
      render: (setting) => {
        setting.setClass('nt-type-row');
        setting.addText((t) => t.setPlaceholder('Name').setValue(ty.name || '').onChange((v) => ((ty.name = v.trim()), this.saveSoon())));
        setting.addText((t) => t.setPlaceholder('Folder, such as {group}/Meetings').setValue(ty.folder || '').onChange((v) => ((ty.folder = v.trim()), this.saveSoon())));
        setting.addText((t) => suggestPaths(this.app, t.setPlaceholder('Template (optional)').setValue(ty.template || '').onChange((v) => ((ty.template = v.trim()), this.saveSoon())), 'file'));
        setting.addText((t) => t.setPlaceholder('Tag').setValue(ty.tag || '').onChange((v) => ((ty.tag = v.trim().replace(/^#/, '')), this.saveSoon())));
        setting.addToggle((t) => t.setTooltip('Person: named @Name, with aliases').setValue(!!ty.person).onChange((v) => ((ty.person = v), this.saveSoon())));
      },
    });
    return [
      {
        type: 'group',
        heading: 'Tasks',
        items: [
          { name: 'Task tags', desc: 'Checkbox lines with these tags are tasks, comma separated; new tasks get the first.', control: { type: 'text', key: 'taskTag', placeholder: '#task' } },
          { name: 'Tasks in projects', desc: 'Also show tasks that belong to a project on the Tasks card and tab.', control: { type: 'dropdown', key: 'projectTasks', options: { none: 'No: only in the project', all: 'Yes: with the other tasks' } } },
          { name: 'Carry over open tasks (days)', desc: 'Open tasks from earlier daily or weekly notes show under Today; 0 is the current note only.', control: { type: 'number', key: 'carryDays', min: 0, max: 90 } },
          { name: 'Stamp completion date', desc: 'Adds ✅ and the date when you tick a task on the dashboard.', control: { type: 'toggle', key: 'stampDone' } },
          { name: 'Timeline on the Tasks tab', desc: 'A Gantt chart of open tasks with a due date.', control: { type: 'toggle', key: 'showTimeline' } },
        ],
      },
      {
        type: 'group',
        heading: 'Todo',
        items: [{ name: 'Todo note', desc: 'Its open tasks fill the Todo card, and new tasks go at its head.', control: { type: 'file', key: 'quickTasksPath', placeholder: basePath('Todo.md') } }],
      },
      {
        type: 'list',
        heading: 'Note kinds',
        emptyState: 'No note kinds.',
        items: types.map(typeRow),
        addItem: { name: 'Add a note kind', action: () => (types.push({ name: '', folder: '{group}', template: '', tag: '', person: false }), this.changedList()) },
        onDelete: (i) => {
          if (types.length <= 1) return new Notice('Keep at least one note kind');
          types.splice(i, 1);
          return this.changedList();
        },
        onReorder: (from, to) => {
          const [moved] = types.splice(from, 1);
          types.splice(to, 0, moved);
          return this.changedList();
        },
      },
      {
        type: 'group',
        heading: 'New notes',
        items: [
          { name: 'Folder for notes without a group', desc: 'Where New note puts a note when no group is chosen; empty is the vault root.', control: { type: 'folder', key: 'noCustomerFolder', placeholder: 'Folder' } },
          { name: 'Ask when I create a note', desc: 'A card asks for the name, kind and category; close it to skip.', control: { type: 'toggle', key: 'askOnCreate' } },
          { name: '“No category yet” reminder', desc: 'A small bar on new notes that have no category.', control: { type: 'toggle', key: 'showNoCategoryBar' } },
        ],
      },
    ];
  },
  /** A setting changed on the page (already stored and saved): what the old tab did on change. */
  async onSettingChanged(key, value) {
    const s = this.settings;
    if (key === 'taskTag') {
      s.taskTag = taskTags(value).join(', ');
      NEON_PLAN.taskTag = s.taskTag; // project plans read the same task tags
      await this.saveSettings();
      this.emit();
    } else if (key === 'projectTasks') {
      s.projectTasks = value === 'all' ? 'all' : 'none';
      await this.saveSettings();
      this.emit();
    } else if (key === 'carryDays') {
      const n = Number(value);
      const fixed = Number.isFinite(n) ? Math.min(90, Math.max(0, Math.round(n))) : TASKS_DEFAULTS.carryDays;
      if (fixed !== value) ((s.carryDays = fixed), await this.saveSettings());
    } else if (key === 'quickTasksPath') {
      if (typeof value === 'string' && value !== value.trim()) ((s.quickTasksPath = value.trim()), await this.saveSettings());
      this.emit();
    } else if (key === 'noCustomerFolder') {
      if (typeof value === 'string' && value !== value.trim()) ((s.noCustomerFolder = value.trim()), await this.saveSettings());
    } else if (key === 'showNoCategoryBar') {
      this.updateBar();
    }
  },
});
