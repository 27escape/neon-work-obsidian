/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

class NeonSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    const p = this.plugin;
    const s = p.settings;
    containerEl.empty();
    containerEl.addClass('nd-settings');
    const save = () => p.saveSettings();
    const num = (setting, key, min, max) => numSetting(setting, s, key, min, max, save);

    new Setting(containerEl).setName('Look').setHeading();
    // 1.11: the look can differ by device type, or for this device only (device.js)
    const look = p.look();
    const pick = p.lookPick();
    const kind = p.deviceKind();
    const where = new Setting(containerEl)
      .setName('Applies to')
      .setDesc(
        pick.from === 'device'
          ? 'This device only: the theme and pattern below are kept on this device and not synced.'
          : kind === 'desktop'
            ? 'All desktops, and tablets and phones that have no look of their own. Choose “This device only” to keep a look just here.'
            : pick.from === 'kind'
              ? `All ${DEVICE_PLURAL[kind]} (synced with the vault). Choose “This device only” to keep a look just here.`
              : `This ${kind} shows the desktop's look until you change it here; then all ${DEVICE_PLURAL[kind]} get their own.`,
      )
      .addDropdown((d) =>
        d
          .addOptions({ kind: `All ${DEVICE_PLURAL[kind]}`, device: 'This device only' })
          .setValue(pick.from === 'device' ? 'device' : 'kind')
          .onChange(async (v) => {
            await p.setLookDeviceOnly(v === 'device');
            this.display();
          }),
      );
    if (kind !== 'desktop' && pick.from === 'kind') where.addButton((b) => b.setButtonText('Use the desktop look').onClick(async () => (await p.useDesktopLook(), this.display())));
    new Setting(containerEl)
      .setName('Theme')
      .setDesc('Every theme has a light and a dark version. Light or dark is Obsidian’s Settings → Appearance → Base colour scheme: “Adapt to system” lets each device follow its own system, so a phone can be dark while the desktop is light.')
      .addDropdown((d) => d.addOptions(THEME_LABEL).setValue(look.theme).onChange(async (v) => (await p.setLook({ theme: v }), this.display())));
    new Setting(containerEl)
      .setName('Pattern')
      .setDesc('The faint background behind the dashboard and the card explorer (it stays still). “Theme default” follows the theme.')
      .addDropdown((d) => d.addOptions({ auto: 'Theme default', ...PATTERN_LABEL }).setValue(look.pattern).onChange(async (v) => (await p.setLook({ pattern: v }), this.display())));
    new Setting(containerEl)
      .setName('Your name')
      .setDesc('Used in the dashboard greeting.')
      .addText((t) => t.setValue(s.name).onChange((v) => ((s.name = v.trim()), save())));
    new Setting(containerEl)
      .setName('Buttons on phones and tablets')
      .setDesc('The buttons along the top of the dashboard: icons only (press and hold one for its name), or short labels (New / note, This / week, Edit). The desktop always shows icons and names.')
      .addDropdown((d) => d.addOptions({ icons: 'Icons only', short: 'Short labels' }).setValue(s.mobileButtons === 'short' ? 'short' : 'icons').onChange(async (v) => ((s.mobileButtons = v), await save(), p.app.workspace.trigger('neon-deck:slots-changed'))));
    new Setting(containerEl).setName('Open dashboard on startup').addToggle((t) => t.setValue(s.openDashboardOnStartup).onChange((v) => ((s.openDashboardOnStartup = v), save())));

    new Setting(containerEl).setName('Locations').setHeading();
    containerEl.createEl('p', { cls: 'setting-item-description', text: `Used only when you use that feature; nothing is created or moved in advance. Empty: the name shown, inside the base folder (${NEON_BASE.folder || 'the vault root'}; set it in Overview).` });
    const loc = (name, desc, key, def, kind) =>
      new Setting(containerEl)
        .setName(name)
        .setDesc(desc)
        .addText((t) => suggestPaths(p.app, t.setPlaceholder(basePath(def)).setValue(s[key]).onChange((v) => ((s[key] = v.trim() ? normalizePath(v.trim()) : ''), (p._ex = null), save())), kind));
    loc('Saved weeks folder', 'Where This week’s “Save as note” keeps its copies.', 'reviewFolder', 'Reviews', 'folder');
    loc('Pin board note', 'One pin per line. Made the first time you pin something.', 'pinBoardPath', 'Pin board.md', 'file');
    loc('Pinned files folder', 'Where files dropped onto the pin board from outside Obsidian are saved.', 'pinnedFolder', 'Pinned', 'folder');
    loc('Bridge note folder', 'Where the graph saves bridge notes.', 'bridgeFolder', 'Bridges', 'folder');
    new Setting(containerEl).setName('Inbox').setHeading();
    new Setting(containerEl)
      .setName('Inbox folder')
      .setDesc(`Inbox notes go here: from New note’s Inbox button, and from Quick capture (“Inbox note”, named after the first line). Empty: ${basePath('Inbox')}.`)
      .addText((t) => suggestPaths(p.app, t.setPlaceholder(basePath('Inbox')).setValue(s.inboxFolder).onChange((v) => ((s.inboxFolder = v.trim() ? normalizePath(v.trim()) : ''), save())), 'folder'));
    new Setting(containerEl)
      .setName('Inbox card')
      .setDesc('Inbox notes not dealt with yet, newest first, with an “Add to Inbox” box. A note is dealt with when its status is one of these (comma-separated).')
      .addToggle((t) => t.setValue(s.inboxCard !== false).onChange(async (v) => ((s.inboxCard = v), await save(), p.registerInboxCard())))
      .addText((t) => t.setPlaceholder('completed, cancelled, stopped').setValue(s.inboxDone).onChange((v) => ((s.inboxDone = v), save())));
    new Setting(containerEl)
      .setName('Inbox tag and status')
      .setDesc('Every inbox note gets this tag and this status property, also when it starts from the template.')
      .addText((t) => t.setPlaceholder('inbox').setValue(s.inboxTag).onChange((v) => ((s.inboxTag = v.trim().replace(/^#/, '')), save())))
      .addText((t) => t.setPlaceholder('waiting').setValue(s.inboxStatus).onChange((v) => ((s.inboxStatus = v.trim()), save())));
    new Setting(containerEl)
      .setName('Inbox template')
      .setDesc('Optional template for inbox notes; the captured text goes below it.')
      .addText((t) => suggestPaths(p.app, t.setPlaceholder('e.g. templates/inbox_template.md').setValue(s.inboxTemplate).onChange((v) => ((s.inboxTemplate = v.trim()), save())), 'file'));
    new Setting(containerEl).setName('Left out').setHeading();
    new Setting(containerEl)
      .setName('Excluded folders')
      .setDesc('Comma-separated, e.g. an archive folder. Left out of stats, Recently touched, the Activity calendar, the graph, tasks and projects.')
      .addText((t) => t.setPlaceholder('4.Archive').setValue(s.excludeFolders).onChange((v) => ((s.excludeFolders = v), (p._ex = null), save())));
    new Setting(containerEl)
      .setName('Leave out folders starting with _')
      .setDesc('Folders such as _claude (tools, scripts, caches) count as excluded folders too. The card explorer and search still show them.')
      .addToggle((t) => t.setValue(s.excludeUnderscore !== false).onChange((v) => ((s.excludeUnderscore = v), (p._ex = null), save())));
    new Setting(containerEl)
      .setName('Ignored tags')
      .setDesc('Comma-separated. Notes with one of these tags in their properties are ignored by stats, tasks, projects and research, e.g. folder index notes (vault_index).')
      .addText((t) => t.setPlaceholder('vault_index').setValue(s.excludeTags).onChange((v) => ((s.excludeTags = v), setIgnoredTags(v), (p._ex = null), save())));
    new Setting(containerEl)
      .setName('Ignore the templates folder')
      .setDesc(`The folders set in the core Templates plugin and Templater${p.tplFolders.length ? ` (${p.tplFolders.join(', ')})` : ''}, so template tasks and properties never count.`)
      .addToggle((t) => t.setValue(s.excludeTemplates).onChange((v) => ((s.excludeTemplates = v), (p._ex = null), save())));

    new Setting(containerEl)
      .setName('Ignore archive folders')
      .setDesc('Top-level folders with “archive” in their name (e.g. 4.Archive).')
      .addToggle((t) => t.setValue(s.excludeArchive).onChange((v) => ((s.excludeArchive = v), (p._ex = null), save())));

    new Setting(containerEl).setName('Areas card').setHeading();
    new Setting(containerEl)
      .setName('Show the Areas card')
      .setDesc('One row per group (areas, or customers): active projects, open tasks, notes edited this month and when you last touched it; the quietest first. Takes the Claude card’s place.')
      .addToggle((t) => t.setValue(s.areasCard).onChange(async (v) => ((s.areasCard = v), await save(), p.registerClaudeCard())));
    new Setting(containerEl).setName('Claude card').setHeading();
    new Setting(containerEl)
      .setName('Show the Claude card')
      .setDesc('Notes waiting for Claude and notes Claude changed, by a property. Read only.')
      .addToggle((t) => t.setValue(s.claudeCard).onChange(async (v) => ((s.claudeCard = v), await save(), p.registerClaudeCard())));
    const cl = (name, key, ph) => new Setting(containerEl).setName(name).addText((t) => t.setPlaceholder(ph).setValue(s[key]).onChange((v) => ((s[key] = v.trim() || ph), save(), p.registerClaudeCard())));
    cl('Property', 'claudeProperty', 'claude');
    cl('Waiting for Claude (values)', 'claudeWaiting', 'process, refine');
    cl('To review (values)', 'claudeReview', 'updated');

    new Setting(containerEl).setName('Daily notes').setHeading();
    const coreDaily = corePluginOn(p.app, 'daily-notes');
    containerEl.createEl('p', {
      cls: 'setting-item-description',
      text: coreDaily
        ? `Obsidian’s core Daily notes plugin is on, so its settings are used (folder “${dailyOpts(p.app).folder || '/'}”, format “${dailyOpts(p.app).format}”). The settings below apply only when it is off.`
        : 'Obsidian’s core Daily notes plugin is off, so these settings are used. A format may include folders, e.g. YYYY/YYYY-ww for weekly notes.',
    });
    // fork: filled in from the core Daily notes plugin the first time (see loadSettings)
    const daily = (name, key, ph, kind) =>
      new Setting(containerEl).setName(name).addText((t) => {
        t.setPlaceholder(ph).setValue(s[key]).onChange((v) => ((s[key] = v.trim()), p.applyDailyFallback(), save()));
        return kind ? suggestPaths(p.app, t, kind) : t;
      });
    daily('Folder', 'dailyFolder', 'e.g. Daily', 'folder');
    daily('File name format', 'dailyFormat', 'YYYY-MM-DD');
    daily('Template', 'dailyTemplate', 'e.g. templates/daily.md', 'file');

    new Setting(containerEl).setName('Card explorer').setHeading();
    new Setting(containerEl).setName('Show cards in the left sidebar').addToggle((t) => t.setValue(s.cardsInSidebar).onChange((v) => ((s.cardsInSidebar = v), save())));
    new Setting(containerEl)
      .setName('Replace the file explorer')
      .setDesc('Closes the tree-view file explorer on startup. Get it back with “Files: Show file explorer”.')
      .addToggle((t) => t.setValue(s.replaceFileExplorer).onChange((v) => ((s.replaceFileExplorer = v), save())));

    new Setting(containerEl).setName('Graph').setHeading();
    num(new Setting(containerEl).setName('Max notes').setDesc('The graph shows up to twice this many notes.'), 'graphMaxNodes', 20, 400);
    new Setting(containerEl)
      .setName('Weave: leave out these folders')
      .setDesc('Comma-separated. Notes in them (and below them) are left out of the Weave, such as logs that name your notes on purpose. Skip folder on a pair adds its folder here.')
      .addText((t) => t.setPlaceholder('2.Resources/Logs').setValue(s.weaveSkip || '').onChange((v) => ((s.weaveSkip = v), save())));
  }
}

