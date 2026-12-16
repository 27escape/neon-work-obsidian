/* ---- Dashboard (1.16): settings ------------------------------------------------------------------------------------
 * The items for the kernel's settings page (settingsPrefix / settingItems in src/kernel): Look, Inbox, Left out, Areas
 * card, Claude card, Card explorer, Advanced (locations, daily notes, graph). The palette and pattern (themeItems) are
 * stored in the Dashboard's settings, per device kind (device.js), and get their own page with the Theme section.
 * What the old tab explained at length is in the README's Dashboard section, which the Help for Dashboard row opens. */

Object.assign(NeonDeck.prototype, {
  /** Redraw the settings page (the kernel's tab). */
  redraw() {
    if (neonMother && typeof neonMother.redrawSettings === 'function') neonMother.redrawSettings();
  },
  settingItems() {
    const kinds = [
      { type: 'group', heading: 'Look', items: [
        { name: 'Your name', desc: 'Used in the dashboard greeting.', control: { type: 'text', key: 'name' } },
        { name: 'Buttons on phones and tablets', desc: 'The dashboard’s top buttons: icons only, or short labels.', control: { type: 'dropdown', key: 'mobileButtons', options: { icons: 'Icons only', short: 'Short labels' } } },
        { name: 'Open dashboard on startup', control: { type: 'toggle', key: 'openDashboardOnStartup' } },
      ] },
      { type: 'group', heading: 'Inbox', items: [
        { name: 'Inbox folder', desc: `Where inbox notes go; empty is ${basePath('Inbox')}.`, control: { type: 'folder', key: 'inboxFolder', placeholder: basePath('Inbox') } },
        { name: 'Inbox card', desc: 'Inbox notes not dealt with yet, newest first, with an “Add to Inbox” box.', control: { type: 'toggle', key: 'inboxCard' } },
        { name: 'Inbox notes that are dealt with', desc: 'Statuses that count as dealt with, comma separated.', control: { type: 'text', key: 'inboxDone', placeholder: 'completed, cancelled, stopped' } },
        { name: 'Inbox tag', desc: 'Every inbox note gets this tag, also when it starts from the template.', control: { type: 'text', key: 'inboxTag', placeholder: 'inbox' } },
        { name: 'Inbox status', desc: 'Every inbox note gets this status property.', control: { type: 'text', key: 'inboxStatus', placeholder: 'waiting' } },
        { name: 'Inbox template', desc: 'Optional template for inbox notes; the captured text goes below it.', control: { type: 'file', key: 'inboxTemplate', placeholder: 'e.g. templates/inbox_template.md' } },
      ] },
      { type: 'group', heading: 'Left out', items: [
        { name: 'Excluded folders', desc: 'Comma separated, such as an archive folder; left out of stats, lists, the graph, tasks and projects.', control: { type: 'text', key: 'excludeFolders', placeholder: '4.Archive' } },
        { name: 'Leave out folders starting with _', desc: 'Folders such as _claude count as excluded folders too.', control: { type: 'toggle', key: 'excludeUnderscore' } },
        { name: 'Ignored tags', desc: 'Comma separated; notes with one of these tags are ignored, such as vault_index.', control: { type: 'text', key: 'excludeTags', placeholder: 'vault_index' } },
        { name: 'Ignore the templates folder', desc: 'The folders set in the core Templates plugin and Templater, so template tasks never count.', control: { type: 'toggle', key: 'excludeTemplates' } },
        { name: 'Ignore archive folders', desc: 'Top-level folders with “archive” in their name, such as 4.Archive.', control: { type: 'toggle', key: 'excludeArchive' } },
      ] },
      { type: 'group', heading: 'Areas card', items: [{ name: 'Show the Areas card', desc: 'One row per group, the quietest first; it takes the Claude card’s place.', control: { type: 'toggle', key: 'areasCard' } }] },
      { type: 'group', heading: 'Claude card', items: [
        { name: 'Show the Claude card', desc: 'Notes waiting for Claude and notes Claude changed, by a property; read only.', control: { type: 'toggle', key: 'claudeCard' } },
        { name: 'Claude property', desc: 'The property the card reads.', control: { type: 'text', key: 'claudeProperty', placeholder: 'claude' } },
        { name: 'Waiting for Claude (values)', desc: 'Property values that mean a note is waiting, comma separated.', control: { type: 'text', key: 'claudeWaiting', placeholder: 'process, refine' } },
        { name: 'To review (values)', desc: 'Property values that mean Claude changed a note, comma separated.', control: { type: 'text', key: 'claudeReview', placeholder: 'updated' } },
      ] },
      { type: 'group', heading: 'Card explorer', items: [
        { name: 'Show cards in the left sidebar', control: { type: 'toggle', key: 'cardsInSidebar' } },
        { name: 'Replace the file explorer', desc: 'Closes the tree-view file explorer on startup; “Files: Show file explorer” brings it back.', control: { type: 'toggle', key: 'replaceFileExplorer' } },
      ] },
      { type: 'group', heading: 'Advanced', items: [
        { name: 'Saved weeks folder', desc: 'Where This week’s “Save as note” keeps its copies.', control: { type: 'folder', key: 'reviewFolder', placeholder: basePath('Reviews') } },
        { name: 'Pin board note', desc: 'One pin per line; made the first time you pin something.', control: { type: 'file', key: 'pinBoardPath', placeholder: basePath('Pin board.md') } },
        { name: 'Pinned files folder', desc: 'Where files dropped onto the pin board from outside Obsidian are saved.', control: { type: 'folder', key: 'pinnedFolder', placeholder: basePath('Pinned') } },
        { name: 'Bridge note folder', desc: 'Where the graph saves bridge notes.', control: { type: 'folder', key: 'bridgeFolder', placeholder: basePath('Bridges') } },
        { name: 'Daily notes folder', desc: 'Used while Obsidian’s core Daily notes plugin is off.', control: { type: 'folder', key: 'dailyFolder', placeholder: 'e.g. Daily' } },
        { name: 'Daily note file name format', desc: 'Used while the core plugin is off; it may include folders, such as YYYY/YYYY-ww.', control: { type: 'text', key: 'dailyFormat', placeholder: 'YYYY-MM-DD' } },
        { name: 'Daily note template', desc: 'Used while the core Daily notes plugin is off.', control: { type: 'file', key: 'dailyTemplate', placeholder: 'e.g. templates/daily.md' } },
        { name: 'Graph: max notes', desc: 'The graph shows up to twice this many notes (20 to 400).', control: { type: 'number', key: 'graphMaxNodes', min: 20, max: 400 } },
        { name: 'Weave: leave out these folders', desc: 'Comma separated; notes in them are left out of the Weave.', control: { type: 'text', key: 'weaveSkip', placeholder: '2.Resources/Logs' } },
      ] },
    ];
    this.graphPrev = this.settings.graphMaxNodes; // an empty or non-numeric entry goes back to this
    // TEMPORARY (Task 6 to Task 7): until the Theme page exists, the palette and pattern stay reachable here
    return [...kinds, { type: 'group', heading: 'Theme', items: this.themeItems() }];
  },
  /** Applies to, Palette, Pattern: the Theme page takes these (keys local to neon-deck). Stored per device kind. */
  themeItems() {
    const kind = this.deviceKind();
    const pick = this.lookPick();
    const plural = DEVICE_PLURAL[kind];
    const desc =
      pick.from === 'device'
        ? 'This device only: the palette and pattern are kept here, not synced.'
        : kind === 'desktop'
          ? 'All desktops, plus tablets and phones with no look of their own.'
          : pick.from === 'kind'
            ? `All ${plural}, synced with the vault.`
            : `This ${kind} shows the desktop’s look until you change it here.`;
    return [
      { name: 'Applies to', desc, control: { type: 'dropdown', key: 'lookApplies', options: { kind: `All ${plural}`, device: 'This device only' } } },
      { name: 'Use the desktop look', desc: `All ${plural} go back to the desktop’s palette and pattern.`, visible: () => kind !== 'desktop' && this.lookPick().from === 'kind', action: () => this.useDesktopLookFromPage() },
      { name: 'Palette', desc: 'Every palette has a light and a dark version; Obsidian’s colour scheme picks which.', control: { type: 'dropdown', key: 'theme', options: THEME_LABEL } },
      { name: 'Pattern', desc: 'The faint, still background behind the dashboard and the card explorer.', control: { type: 'dropdown', key: 'pattern', options: { auto: 'Theme default', ...PATTERN_LABEL } } },
    ];
  },
  /** The "Use the desktop look" button: back to the desktop's look, then redraw. */
  async useDesktopLookFromPage() {
    await this.useDesktopLook();
    this.redraw();
  },
  /** The kernel asks first: the look is per device kind, not simply settings[key] (device.js). Undefined: not mine. */
  getSettingValue(key) {
    if (key === 'theme' || key === 'pattern') return this.look()[key];
    if (key === 'lookApplies') return this.lookPick().from === 'device' ? 'device' : 'kind';
    return undefined;
  },
  /** Store a look value where it applies (this device, its kind, or the desktop) and save; true when handled. */
  async setSettingValue(key, value) {
    if (key === 'theme') {
      if (THEMES.includes(value)) await this.writeLook({ theme: value });
    } else if (key === 'pattern') {
      if (value === 'auto' || PATTERNS.includes(value)) await this.writeLook({ pattern: value });
    } else if (key === 'lookApplies') {
      this.setDevLocal('look', value === 'device' ? this.look() : null);
    } else return false;
    return true;
  },
  /** A setting changed on the page (already stored and saved): what the old tab did on change. */
  async onSettingChanged(key, value) {
    const s = this.settings;
    const fix = async (v) => {
      if (s[key] !== v) ((s[key] = v), await this.saveSettings());
    };
    const str = typeof value === 'string' ? value : '';
    const folder = () => (str.trim() ? normalizePath(str.trim()) : '');
    switch (key) {
      case 'theme':
      case 'pattern':
      case 'lookApplies':
        await this.afterLookChange(); // palette, pattern and the dashboards
        this.redraw(); // the "Applies to" text and the desktop-look button depend on it
        break;
      case 'name':
        await fix(str.trim());
        break;
      case 'mobileButtons':
        await fix(value === 'short' ? 'short' : 'icons');
        this.app.workspace.trigger('neon-deck:slots-changed');
        break;
      case 'reviewFolder':
      case 'pinnedFolder':
      case 'bridgeFolder':
      case 'pinBoardPath':
        await fix(folder());
        this._ex = null;
        break;
      case 'inboxFolder':
        await fix(folder());
        break;
      case 'inboxCard':
        this.registerInboxCard();
        break;
      case 'inboxTag':
        await fix(str.trim().replace(/^#/, ''));
        break;
      case 'inboxStatus':
      case 'inboxTemplate':
        await fix(str.trim());
        break;
      case 'excludeFolders':
      case 'excludeUnderscore':
      case 'excludeTemplates':
      case 'excludeArchive':
        this._ex = null;
        break;
      case 'excludeTags':
        setIgnoredTags(value);
        this._ex = null;
        break;
      case 'areasCard':
      case 'claudeCard':
        this.registerClaudeCard();
        break;
      case 'claudeProperty':
      case 'claudeWaiting':
      case 'claudeReview':
        await fix(str.trim() || DEFAULT_SETTINGS[key]);
        this.registerClaudeCard();
        break;
      case 'dailyFolder':
      case 'dailyFormat':
      case 'dailyTemplate':
        await fix(str.trim());
        this.applyDailyFallback();
        break;
      case 'graphMaxNodes': {
        // Obsidian's number control sends 0 for a cleared field: 0, empty, NaN and null keep the last committed value
        const n = typeof value === 'number' ? value : value === '' || value == null ? NaN : Number(value);
        const prev = this.graphPrev ?? DEFAULT_SETTINGS.graphMaxNodes;
        if (!Number.isFinite(n) || n <= 0) await fix(prev);
        else {
          const fixed = Math.min(400, Math.max(20, Math.round(n)));
          if (fixed === Math.round(n)) this.graphPrev = fixed; // only a valid entry is committed; a clamped one is a step on the way
          await fix(fixed);
        }
        break;
      }
    }
  },
});
