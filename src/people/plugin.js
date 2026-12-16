/* ---- People (1.16): the module ----------------------------------------------------------------------------------
 * Loads its settings, the People tab (view.js) and its Dashboard card (card.js); rebuilds people when a person note,
 * a contact-folder note or a Holidays note changes (read.js). The only write: Spoke today (last_contact). */
class NeonPeople extends Plugin {
  async onload() {
    const raw = (await this.loadData()) || {};
    this.settings = Object.assign({}, NP_DEFAULTS, raw);
    if (!Array.isArray(this.settings.contactFolders)) this.settings.contactFolders = [];
    this.listeners = new Set();
    this.texts = new Map(); // path → { mtime, text }
    if (typeof PeopleView === 'function') {
      this.registerView(VIEW_PEOPLE, (leaf) => new PeopleView(leaf, this));
      this.registerHoverLinkSource(VIEW_PEOPLE, { display: `${appName()} people`, defaultMod: true });
    }
    this.addRibbonIcon('users', 'People', () => this.openTab());
    this.addCommand({ id: 'open-people', name: 'Open the People tab', callback: () => this.openTab() });
    const touch = (f, old) => f && this.relevant(f, old) && this.emitSoon();
    this.registerEvent(this.app.metadataCache.on('changed', (f) => touch(f)));
    this.registerEvent(this.app.vault.on('delete', (f) => (f && this.texts.delete(f.path), touch(f))));
    this.registerEvent(this.app.vault.on('rename', (f, old) => (this.texts.delete(old), touch(f, old))));
    this.registerEvent(this.app.workspace.on('neon-deck:core-ready', () => this.hookDeck()));
    this.app.workspace.onLayoutReady(() => {
      this.hookDeck();
      this.emitSoon();
    });
  }
  onunload() {
    if (this.saveSoon && this.saveSoon.cancel && this.settings) (this.saveSoon.cancel(), this.saveSettings()); // don't lose the last 0.6 s of changes
    const api = deckApi(this.app);
    if (api) {
      api.unregisterAction('people');
      api.unregisterWidget('people');
    }
  }
  async saveSettings() {
    await this.saveData(this.settings);
    this.emitSoon();
  }
  hookDeck() {
    const api = deckApi(this.app);
    if (!api) return;
    api.registerAction({ id: 'people', icon: 'users', label: 'People', order: 46, view: VIEW_PEOPLE, run: () => this.openTab() });
    if (this.hookCard) this.hookCard(api); // the Dashboard's People card (card.js)
  }
  /** The People tab, at a person when given. */
  async openTab(path) {
    await activateView(this.app, VIEW_PEOPLE, 'tab');
    const leaf = this.app.workspace.getLeavesOfType(VIEW_PEOPLE)[0];
    if (path && leaf && leaf.view && leaf.view.showPerson) leaf.view.showPerson(path);
  }
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emitSoon() {
    if (!this._emit) this._emit = debounce(() => ((this.peopleJob = null), this.listeners.forEach((fn) => fn())), 1000, true);
    this._emit();
  }
}
