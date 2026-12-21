/* ---- People (2.0): the People tab --------------------------------------------------------------------------------
 * Two steps on every device (Kevin, 16 Dec): a grid of people (search; grouped by customer, else Others; each box with
 * the name, status and last contact, coloured by status, most due first), then one person's page (detail.js) with
 * ‹ Everyone to go back. */
class PeopleView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.current = null; // the shown person's path, or null for the grid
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
    this.gridEl = root.createDiv('np-grid-page');
    searchBox(this.gridEl, 'Find a person', (v) => ((this.query = v.trim().toLowerCase()), this.renderGrid())).addClass('np-search');
    this.boxesEl = this.gridEl.createDiv('np-groups');
    this.personEl = root.createDiv('np-person');
    this.register(this.plugin.onChange(() => this.render()));
    this.render();
  }
  async onClose() {
    this.contentEl.empty();
  }
  /** For "Copy a link to this tab": the person shown, if any (kernel links.js, 2.0). */
  linkState() {
    return this.current ? { person: this.current } : {};
  }
  /** A person's page, or the grid (path null). */
  showPerson(path) {
    this.current = path || null;
    this.render();
  }
  async render() {
    this.people = await this.plugin.people();
    const person = this.current && this.people.find((p) => p.path === this.current);
    if (this.current && !person) this.current = null; // gone (deleted, no longer a person)
    this.contentEl.toggleClass('is-person', !!this.current);
    if (this.current) await this.renderPerson(person);
    else this.renderGrid();
  }
  renderGrid() {
    const el = this.boxesEl;
    if (!el) return;
    el.empty();
    const all = this.people || [];
    if (!all.length) return void emptyState(el, `No people yet: tag a note ${this.plugin.settings.personTag || 'person'}`);
    const q = this.query;
    const people = all.filter((p) => !q || p.name.toLowerCase().includes(q) || p.customer.toLowerCase().includes(q));
    if (!people.length) return void emptyState(el, 'No one matches');
    const groups = new Map();
    for (const p of people) {
      const g = p.customer ? npPlain(p.customer) : 'Others';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(p);
    }
    for (const g of [...groups.keys()].sort((a, b) => (a === 'Others') - (b === 'Others') || a.localeCompare(b))) {
      el.createDiv({ cls: 'np-group', text: g });
      const grid = el.createDiv('np-grid');
      for (const p of groups.get(g)) {
        const t = peopleBoxText(p);
        const box = grid.createDiv(`np-pbox is-${p.status.state}`);
        const head = box.createDiv('np-pbox-head');
        head.createSpan({ cls: `np-dot is-${p.status.state}` });
        head.createSpan({ cls: 'np-pbox-name', text: p.name });
        if (p.title) box.createDiv({ cls: 'np-pbox-title', text: p.title }); // 2.0.2
        box.createDiv({ cls: 'np-pbox-status', text: t.status });
        box.createDiv({ cls: 'np-pbox-last', text: t.last });
        clickable(box, { label: `${p.name}: ${t.status}` }).addEventListener('click', () => this.showPerson(p.path));
      }
    }
  }
  async renderPerson(person) {
    const el = this.personEl;
    const token = (this.token = (this.token || 0) + 1);
    const holder = createDiv();
    button(holder, { icon: 'chevron-left', text: 'Everyone', cls: 'nd-action np-back', onClick: () => this.showPerson(null) });
    const page = holder.createDiv();
    await peopleRenderPerson(this.plugin, page, person, () => token === this.token);
    if (token !== this.token) return;
    el.empty();
    el.appendChild(holder);
    el.scrollTop = 0;
  }
}
