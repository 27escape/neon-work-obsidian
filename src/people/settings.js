/* ---- People (1.16): settings ----------------------------------------------------------------------------------
 * Four groups (src/kernel/settings-groups.js): Who is a person and Keeping in touch (Basic), What to show (Customize),
 * Property names (Advanced). Lists are rows (contact folders, date properties) rather than comma-separated text. */

/** Date property rows back to the setting's text: "birthday: yearly, leaving: once" (pure). */
const npDateDefsText = (rows) =>
  rows
    .map((r) => ({ key: String(r.key || '').trim(), yearly: !!r.yearly }))
    .filter((r) => r.key)
    .map((r) => `${r.key}: ${r.yearly ? 'yearly' : 'once'}`)
    .join(', ');

class NeonPeopleSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    const p = this.plugin;
    const s = p.settings;
    const save = debounce(() => p.saveSettings(), 600, true);
    containerEl.empty();
    containerEl.addClass('nd-settings');
    const text = (name, desc, key, ph, el = containerEl) => new Setting(el).setName(name).setDesc(desc).addText((t) => t.setPlaceholder(ph || '').setValue(String(s[key] ?? '')).onChange((v) => ((s[key] = v.trim()), save())));

    new Setting(containerEl).setName('Who is a person').setHeading();
    text('Person tag', 'Notes with this tag in their tags property are people, named by their file name. Works well with the At People plugin (@Name notes and [[@Name]] links), but doesn’t need it.', 'personTag', 'person');
    text('Folders', 'Only look for people in these folders, comma separated. Empty: the whole vault. Folders the dashboard leaves out (templates, archive) never count.', 'folders', '1.Customers');

    new Setting(containerEl).setName('Keeping in touch').setHeading();
    text('Contact every', 'How often to be in touch with everyone: 1w, 2w, 4w, 10d or 3m. Empty: only people with their own interval are followed.', 'every', '2w');
    new Setting(containerEl)
      .setName('Dated headings in a person’s note')
      .setDesc('A heading with a date in a person’s own note (## 2026-11-19 quick call) counts as speaking to them.')
      .addToggle((t) => t.setValue(!!s.ownHeadings).onChange((v) => ((s.ownHeadings = v), save())));
    new Setting(containerEl)
      .setName('Contact folders')
      .setDesc('Dated notes in these folders count as contact. Every link counts: each link to a person, at the dated heading above it or the date in the file name (a time log). Attendees only: people in the attendees property, or linked in a dated heading itself (meeting notes); passing mentions don’t count.');
    s.contactFolders.forEach((c, i) => {
      new Setting(containerEl)
        .setClass('np-set-row')
        .addText((t) => suggestPaths(p.app, t.setPlaceholder('Folder').setValue(c.path || '').onChange((v) => ((c.path = normalizePath(v.trim())), save())), 'folder'))
        .addDropdown((d) => d.addOption('all', 'Every link counts').addOption('attendees', 'Attendees only').setValue(c.rule === 'attendees' ? 'attendees' : 'all').onChange((v) => ((c.rule = v), save())))
        .addExtraButton((b) => b.setIcon('trash-2').setTooltip('Remove').onClick(() => (s.contactFolders.splice(i, 1), save(), this.display())));
    });
    new Setting(containerEl).setClass('np-set-row').addButton((b) => b.setButtonText('Add a contact folder').onClick(() => (s.contactFolders.push({ path: '', rule: 'all' }), this.display())));

    new Setting(containerEl)
      .setName('Largest conversation')
      .setDesc('A meeting with up to this many attendees counts as speaking to them; a larger one shows on their page as “in a meeting” but doesn’t count. contact: direct, group or none on a meeting note, or as a line in a dated section, overrides it.')
      .addText((t) => t.setValue(String(s.groupSize)).onChange((v) => ((s.groupSize = Math.max(1, parseInt(v, 10) || 4)), save())));

    new Setting(containerEl).setName('What to show').setHeading();
    new Setting(containerEl)
      .setName('Properties')
      .setDesc('Properties shown on a person, comma separated; empty ones are left out.')
      .setClass('np-set-wide')
      .addTextArea((t) => t.setPlaceholder('jobtitle, reportsto, customer, location').setValue(s.showProps || '').onChange((v) => ((s.showProps = v.trim()), save())));
    new Setting(containerEl).setName('Date properties').setDesc('Dates written YYYY-MM-DD. Yearly: birthdays and start dates, with the years since. Once: a leaving date.');
    const rows = peopleDateDefs(s.dateProps);
    const keep = () => ((s.dateProps = npDateDefsText(rows)), save());
    rows.forEach((r, i) => {
      new Setting(containerEl)
        .setClass('np-set-row')
        .addText((t) => t.setPlaceholder('Property').setValue(r.key).onChange((v) => ((r.key = v.trim()), keep())))
        .addDropdown((d) => d.addOption('yearly', 'Yearly').addOption('once', 'Once').setValue(r.yearly ? 'yearly' : 'once').onChange((v) => ((r.yearly = v === 'yearly'), keep())))
        .addExtraButton((b) => b.setIcon('trash-2').setTooltip('Remove').onClick(() => (rows.splice(i, 1), keep(), this.display())));
    });
    new Setting(containerEl).setClass('np-set-row').addButton((b) =>
      b.setButtonText('Add a date property').onClick(() => {
        rows.push({ key: 'date', yearly: true });
        keep();
        this.display();
      }),
    );
    new Setting(containerEl)
      .setName('Notice for dates')
      .setDesc('Days ahead that a date shows as coming up.')
      .addText((t) => t.setValue(String(s.notice)).onChange((v) => ((s.notice = Math.max(0, parseInt(v, 10) || 14)), save())));

    new Setting(containerEl).setName('Property names').setHeading();
    text('Interval property', 'A person’s own interval (2w), or never to stop following them.', 'everyProp', 'contact_every');
    text('Last contact property', 'Written by Spoke today, the only thing People writes.', 'lastProp', 'last_contact');
    text('Attendees property', 'Who was at a meeting, for contact folders set to Attendees only.', 'attendeesProp', 'attendees');
  }
}
