/* ---- Projects (1.16): settings ----------------------------------------------------------------------------------
 * The items for the kernel's settings page (settingsPrefix / settingItems in src/kernel): Projects, Planning, Dashboard and
 * reminders, then Advanced (groups, project folders and template, status values). What the old tab explained at length is in
 * the README's Projects section, which the Help for Projects row opens. */

Object.assign(NeonProjects.prototype, {
  settingItems() {
    const s = this.settings;
    this.remindPrev = s.remindDays; // an empty or non-numeric entry goes back to this
    const ctl = (name, desc, type, key, placeholder, more) => ({ name, desc, control: Object.assign({ type, key, placeholder }, more) });
    const activity = (k) => ({
      name: `Recently done: ${PROJECT_KIND_LABEL[k].toLowerCase()}`,
      desc: k === 'done' ? 'Closed in the last 14 days, by their completed or cancelled date, they show in Recently done.' : 'Projects in this group also show in the dashboard’s Recently done card.',
      render: (setting) =>
        setting.addToggle((t) =>
          t.setValue(s.activityStatuses.includes(k)).onChange((v) => {
            s.activityStatuses = v ? [...new Set([...s.activityStatuses, k])] : s.activityStatuses.filter((x) => x !== k);
            this.saveSettings();
          }),
        ),
    });
    return [
      {
        type: 'group',
        heading: 'Projects',
        items: [
          ctl('Project tag', 'Notes with this tag in their tags property are projects, wherever they are.', 'text', 'projectTag', 'project'),
          ctl('Timeline on the Projects tab', 'A Gantt chart above the list, one section per group.', 'toggle', 'showTimeline'),
        ],
      },
      {
        type: 'group',
        heading: 'Planning',
        items: [
          ctl('Save Planning reports', 'Where Report saves a plan’s report note and chart: one reports folder, or next to each project.', 'dropdown', 'planReportsWhere', undefined, { options: { folder: 'In the reports folder', project: 'Next to the project' } }),
          ctl('Planning reports folder', `The reports folder; empty is ${basePath('Reports')}, in the base folder.`, 'folder', 'planReportsFolder', basePath('Reports')),
          ctl('Reports folder next to a project', 'The name of the folder made beside the project note, when reports go next to it.', 'text', 'planReportsSubfolder', 'Reports'),
          ctl('Copy into reports', 'Comma-separated project properties that reports keep as they are, such as cssclasses.', 'text', 'planReportProps', 'cssclasses'),
          ctl('Holidays notes', 'The name of the notes Planning reads working days, holidays and time off from.', 'text', 'planHolidayName', 'Holidays'),
          ctl('You', 'Optional: you as in a task’s owners, so your own time off is striped in the task editor’s calendar.', 'text', 'planMe', '[[@Your Name]]'),
          ctl('Underline plan problems in project notes', 'Unknown or repeated ids and dependency loops get a wavy underline; nothing is written.', 'toggle', 'planMarks'),
          ctl('Shade planning fields in project notes', 'A light grey background on a task’s planning fields; nothing is written.', 'toggle', 'planFieldShade'),
        ],
      },
      {
        type: 'group',
        heading: 'Dashboard and reminders',
        items: [
          ...['done', 'waiting', 'in-progress'].map(activity),
          ctl('Reminders', 'A notice inside Obsidian, once a day per project, when it is overdue, due soon or past its remind date.', 'toggle', 'reminders'),
          ctl('Remind this many days before due', 'How early a project counts as due soon.', 'number', 'remindDays', undefined, { min: 0, max: 30 }),
        ],
      },
      {
        type: 'group',
        heading: 'Advanced',
        items: [
          ctl('Group name', 'What groups are called: Customer by default, Area for a PARA vault, or Client, Team…', 'text', 'groupLabel', 'Customer'),
          ctl('Group properties', 'The properties that name a note’s group, tried in order; without one, its folder decides.', 'text', 'groupProperty', 'customer'),
          ctl('Groups folder', 'Each folder inside it is a group, and a note in one, at any depth, belongs to it.', 'folder', 'customersFolder', '1.Customers'),
          ctl('Not groups', 'Comma-separated folders inside the groups folder that are not groups, such as Dailynotes.', 'text', 'groupSkip', 'Dailynotes, Tasks'),
          ctl('Project folders', 'Optional: each folder directly inside this one is a project too (PARA: 1.Projects).', 'folder', 'projectFolders', 'e.g. 1.Projects'),
          ctl('Projects folder name', 'New projects for a group go in <groups folder>/<group>/<this folder>/.', 'text', 'projectsFolderName', 'Projects'),
          ctl('Project folder', `Where new projects without a group go; empty is ${basePath('Projects')}.`, 'folder', 'projectFolder', basePath('Projects')),
          ctl('Project template', 'The note new projects start from; empty gives title, tags, dates and status.', 'file', 'projectTemplate', 'templates/project_template.md'),
          ctl('Status: not started', 'Comma-separated, in the order offered; the first is used for new projects.', 'text', 'statusNotStarted', 'init, created'),
          ctl('Status: active', 'Comma-separated values that count as active.', 'text', 'statusActive', 'inprogress, ongoing'),
          ctl('Status: on hold', 'Comma-separated values that count as on hold.', 'text', 'statusOnHold', 'paused, blocked'),
          ctl('Status: closed', 'Comma-separated; choosing one writes today’s date in the completed property.', 'text', 'statusClosed', 'completed, cancelled'),
          ctl('Cancelled status', 'Closing with this value writes a cancelled date property instead of completed.', 'text', 'statusCancelled', 'cancelled'),
        ],
      },
    ];
  },
  /** A setting changed on the page (already stored and saved): what the old tab did on change. */
  async onSettingChanged(key, value) {
    const s = this.settings;
    const text = (v) => (typeof v === 'string' ? v.trim() : '');
    const folder = (v) => (text(v) ? normalizePath(text(v)) : '');
    // set a cleaned value and save again only when cleaning changed it
    const fix = async (clean) => {
      const was = s[key];
      s[key] = clean(was);
      if (s[key] !== was) await this.saveSettings();
    };
    const proj = () => (this.applyProjectSettings(), this.emitSoon());
    switch (key) {
      case 'projectTag':
        await fix((v) => text(v).replace(/^#/, ''));
        return proj();
      case 'groupLabel':
        await fix((v) => text(v) || 'Customer');
        return proj();
      case 'groupProperty':
        await fix((v) => text(v) || 'customer');
        return proj();
      case 'customersFolder':
        await fix((v) => normalizePath(text(v) || '1.Customers'));
        return proj();
      case 'projectFolders':
        await fix(folder);
        return proj();
      case 'groupSkip':
      case 'statusNotStarted':
      case 'statusActive':
      case 'statusOnHold':
      case 'statusClosed':
        return proj();
      case 'statusCancelled':
        await fix(text);
        return proj();
      case 'projectsFolderName':
        return fix((v) => text(v) || 'Projects');
      case 'projectFolder':
      case 'planReportsFolder':
        return fix(folder);
      case 'projectTemplate':
      case 'planReportProps':
        return fix(text);
      case 'planReportsWhere':
        return fix((v) => (v === 'project' ? 'project' : 'folder'));
      case 'planReportsSubfolder':
        return fix(planReportSubName);
      case 'planHolidayName': // Planning's working days: open plans are redrawn
        await fix((v) => text(v) || 'Holidays');
        proj();
        return this.app.workspace.getLeavesOfType(VIEW_PLAN).forEach((l) => l.view && l.view.refresh && l.view.refresh());
      case 'planMe':
        await fix(text);
        return proj();
      case 'planMarks':
        return this.planMarksRefresh && this.planMarksRefresh();
      case 'planFieldShade':
        return this.planFieldsRefresh && this.planFieldsRefresh();
      case 'showTimeline':
        return this.emitSoon();
      case 'remindDays': {
        const ok = typeof value === 'number' && Number.isFinite(value);
        const fixed = ok ? Math.min(30, Math.max(0, Math.round(value))) : this.remindPrev ?? PROJECTS_DEFAULTS.remindDays;
        this.remindPrev = fixed;
        if (fixed !== value) ((s.remindDays = fixed), await this.saveSettings());
      }
    }
  },
});
