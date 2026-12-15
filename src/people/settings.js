/* ---- People (1.16): settings ---- */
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
    containerEl.createEl('p', { cls: 'setting-item-description', text: 'Works well with the At People plugin (@Name notes and [[@Name]] links), but doesn’t need it: any note with the person tag is a person.' });
    const text = (name, desc, key, ph) => new Setting(containerEl).setName(name).setDesc(desc).addText((t) => t.setPlaceholder(ph || '').setValue(String(s[key] ?? '')).onChange((v) => ((s[key] = v.trim()), save())));
    new Setting(containerEl).setName('Who is a person').setHeading();
    text('Person tag', 'Notes with this tag in their tags property are people.', 'personTag', 'person');
    text('Folders', 'Only look for people in these folders (comma separated). Empty: the whole vault.', 'folders', '1.Customers');
    new Setting(containerEl).setName('What to show').setHeading();
    text('Properties', 'Properties shown on a person, comma separated.', 'showProps', 'jobtitle, reportsto, customer, location');
    text('Date properties', 'Dates written YYYY-MM-DD, each yearly (birthdays, start dates: shows the years since) or once (a leaving date). Example: birthday: yearly, leaving: once', 'dateProps', 'birthday: yearly, started: yearly');
    new Setting(containerEl)
      .setName('Notice for dates')
      .setDesc('Days ahead that a date shows as coming up.')
      .addText((t) => t.setValue(String(s.notice)).onChange((v) => ((s.notice = Math.max(0, parseInt(v, 10) || 14)), save())));
    new Setting(containerEl).setName('Keeping in touch').setHeading();
    text('Contact every', 'How often to be in touch with everyone: 1w, 2w, 4w, 10d, 3m. Empty: only people with their own interval.', 'every', '2w');
    text('Interval property', 'A person’s own interval (2w), or never to stop following them.', 'everyProp', 'contact_every');
    text('Last contact property', 'Written by Spoke today (the only thing this section writes).', 'lastProp', 'last_contact');
    new Setting(containerEl)
      .setName('Dated headings in a person’s note')
      .setDesc('A heading with a date in a person’s own note (## 2026-11-19 quick call) counts as speaking to them.')
      .addToggle((t) => t.setValue(!!s.ownHeadings).onChange((v) => ((s.ownHeadings = v), save())));
    new Setting(containerEl)
      .setName('Contact folders')
      .setDesc('Dated notes in these folders count as contact. Every link counts: each link to a person, at the dated heading above it (or the date in the file name), as in a time log. Attendees only: people in the attendees property, or linked in a dated heading itself, as in meeting notes; passing mentions don’t count.');
    s.contactFolders.forEach((c, i) => {
      new Setting(containerEl)
        .addText((t) => suggestPaths(p.app, t.setPlaceholder('Folder').setValue(c.path || '').onChange((v) => ((c.path = normalizePath(v.trim())), save())), 'folder'))
        .addDropdown((d) => d.addOption('all', 'Every link counts').addOption('attendees', 'Attendees only').setValue(c.rule === 'attendees' ? 'attendees' : 'all').onChange((v) => ((c.rule = v), save())))
        .addExtraButton((b) => b.setIcon('trash-2').setTooltip('Remove').onClick(() => (s.contactFolders.splice(i, 1), save(), this.display())));
    });
    new Setting(containerEl).addButton((b) => b.setButtonText('Add a contact folder').onClick(() => (s.contactFolders.push({ path: '', rule: 'all' }), this.display())));
    text('Attendees property', 'The property that lists who was at a meeting.', 'attendeesProp', 'attendees');
  }
}
