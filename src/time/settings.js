/* ---- Time: settings ------------------------------------------------------------------------------------------------
 * The items for the kernel's settings page (settingsPrefix / settingItems in src/kernel): Tracking, and Advanced (the
 * daily log note and its folder). What the old tab explained at length (how the category is found, what idle time
 * means, what counts as overtime) is in the README's Time section, which the Help for Time row opens. */

Object.assign(NeonTime.prototype, {
  settingItems() {
    // a number the page cannot take (cleared, out of range) goes back to the last value that was valid
    this.numPrev = { idleMin: this.settings.idleMin, workIdleH: this.settings.workIdleH, dayHours: this.settings.dayHours, wrapLead: this.settings.wrapLead };
    return [
      {
        type: 'group',
        heading: 'Tracking',
        items: [
          { name: 'Track time automatically', desc: 'Counts while a note is the focused tab and you type, scroll or click in it.', control: { type: 'toggle', key: 'tracking' } },
          { name: 'Idle cutoff', desc: 'Minutes without input before time stops at your last activity; the idle time is dropped.', control: { type: 'number', key: 'idleMin', min: 1, max: 120 } },
          { name: 'End an idle workday after', desc: 'Hours without input before a started workday ends by itself.', control: { type: 'number', key: 'workIdleH', min: 1, max: 12 } },
          { name: 'Workday', desc: 'Weekday target in hours; time past it counts as overtime.', control: { type: 'number', key: 'dayHours', min: 1, max: 16 } },
          { name: 'Wrap up shows', desc: 'Minutes before the target when the wrap-up prompt appears.', control: { type: 'number', key: 'wrapLead', min: 0, max: 240 } },
        ],
      },
      {
        type: 'group',
        heading: 'Advanced',
        items: [
          { name: 'Write a log note per day', desc: 'Totals, a Done today list and a table of entries; nothing is sent anywhere.', control: { type: 'toggle', key: 'writeNotes' } },
          { name: 'Log folder', desc: `Empty means ${basePath('Time Log')}, in the base folder.`, control: { type: 'folder', key: 'logFolder', placeholder: basePath('Time Log') } },
          { name: 'Write today’s log note now', desc: 'Updates today’s note straight away.', action: () => this.writeDay(moment().format('YYYY-MM-DD'), true) },
        ],
      },
    ];
  },
  /** A setting changed on the page (already stored and saved): what the old tab did on change. */
  async onSettingChanged(key, value) {
    const s = this.settings;
    const LIMITS = { idleMin: [1, 120], workIdleH: [1, 12], dayHours: [1, 16], wrapLead: [0, 240] };
    if (LIMITS[key]) {
      // Obsidian's number control sends 0 for a cleared field: where 0 is not valid it keeps the last committed value
      const [min, max] = LIMITS[key];
      const n = typeof value === 'number' ? value : value === '' || value == null ? NaN : Number(value);
      if (!Number.isFinite(n) || n < min || n > max) {
        const prev = this.numPrev && this.numPrev[key] !== undefined ? this.numPrev[key] : TIME_DEFAULTS[key];
        if (s[key] !== prev) {
          s[key] = prev;
          await this.saveSettings();
        }
        return;
      }
      if (this.numPrev) this.numPrev[key] = n;
    }
    switch (key) {
      case 'tracking':
        this.setTracking(!!value);
        break;
      case 'idleMin':
        this.readmeSoon();
        break;
      case 'dayHours':
        this.emit();
        this.readmeSoon();
        break;
      case 'logFolder': {
        const clean = typeof value === 'string' && value.trim() ? normalizePath(value.trim()) : '';
        if (s.logFolder !== clean) {
          s.logFolder = clean;
          await this.saveSettings();
        }
        break;
      }
      default:
        break;
    }
  },
});
