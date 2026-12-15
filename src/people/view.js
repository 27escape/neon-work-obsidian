/* ---- People (1.16): the People tab --------------------------------------------------------------------------------
 * Everyone on the left (search; grouped by customer, else Others; a status dot each, most due first), the chosen
 * person on the right (detail.js). On a phone: the list, then the person on a page of its own with a back button. */
class PeopleView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.current = null; // the shown person's path
    this.query = '';
  }
  getViewType() {
    return VIEW_PEOPLE;
  }
  getDisplayText() {
    return 'People';
  }
  getIcon() {
    return 'users';
  }
  async onOpen() {
    addHelpAction(this, 'people');
    const root = this.contentEl;
    root.empty();
    root.addClass('nd-root', 'np-view');
    this.listEl = root.createDiv('np-list');
    const search = this.listEl.createEl('input', { cls: 'np-search', attr: { type: 'search', placeholder: 'Find a person' } });
    search.addEventListener('input', () => ((this.query = search.value.trim().toLowerCase()), this.renderList()));
    this.rowsEl = this.listEl.createDiv('np-rows');
    this.personEl = root.createDiv('np-person');
    this.register(this.plugin.onChange(() => this.render()));
    this.render();
  }
  async onClose() {
    this.contentEl.empty();
  }
  showPerson(path) {
    this.current = path;
    this.contentEl.toggleClass('is-person', !!path);
    this.render();
  }
  async render() {
    this.people = await this.plugin.people();
    this.renderList();
    await this.renderPerson();
  }
  renderList() {
    const el = this.rowsEl;
    if (!el) return;
    el.empty();
    const people = (this.people || []).filter((p) => !this.query || p.name.toLowerCase().includes(this.query) || p.customer.toLowerCase().includes(this.query));
    if (!(this.people || []).length) return void emptyState(el, `No people yet: tag a note ${this.plugin.settings.personTag || 'person'}`);
    const groups = new Map();
    for (const p of people) {
      const g = p.customer ? npPlain(p.customer) : 'Others';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(p);
    }
    for (const g of [...groups.keys()].sort((a, b) => (a === 'Others') - (b === 'Others') || a.localeCompare(b))) {
      el.createDiv({ cls: 'np-group', text: g });
      for (const p of groups.get(g)) {
        const r = el.createDiv('np-list-row');
        r.toggleClass('is-on', p.path === this.current);
        r.createSpan({ cls: `np-dot is-${p.status.state}` });
        r.createSpan({ cls: 'np-list-name', text: p.name });
        tip(r, NP_STATE_TEXT[p.status.state]);
        clickable(r).addEventListener('click', () => this.showPerson(p.path));
      }
    }
  }
  async renderPerson() {
    const el = this.personEl;
    if (!el) return;
    const person = (this.people || []).find((p) => p.path === this.current);
    if (!person) {
      el.empty();
      this.contentEl.removeClass('is-person');
      return void emptyState(el, (this.people || []).length ? 'Pick someone on the left' : '');
    }
    const token = (this.token = (this.token || 0) + 1);
    const holder = createDiv();
    if (NEON_MOBILE.phone) button(el.empty() || el, { icon: 'chevron-left', text: 'Everyone', cls: 'nd-action np-back', onClick: () => this.showPerson(null) });
    await peopleRenderPerson(this.plugin, holder, person, () => token === this.token);
    if (token !== this.token) return;
    if (!NEON_MOBILE.phone) el.empty();
    el.appendChild(holder);
  }
}
