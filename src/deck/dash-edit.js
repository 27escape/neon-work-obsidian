/* ---- fork 1.6: Edit layout on the dashboard -------------------------------------------------------------------------
 * Edit layout (a button in the dashboard's header) puts a panel over each card: drag it onto another card, or use Swap,
 * to swap their places; Hide takes it off the dashboard (a neighbour grows into its place). A bar above the cards lists
 * the hidden ones (click to show), with Reset and Done. The layout is saved in the Dashboard's settings (dashLayout,
 * dashHidden) and used by every dashboard; the one-column layouts on narrow panes and phones follow its reading order. */

Object.assign(DashboardView.prototype, {
  /** The cards on the grid: { area: element }. */
  dashCards() {
    const out = {};
    for (const el of this.grid.children) if (el.dataset && el.dataset.area) out[el.dataset.area] = el;
    return out;
  },
  /** Draw the grid from the saved layout (dash-layout.js), hiding hidden cards and ordering the narrow layouts. */
  applyLayout() {
    const s = this.plugin.settings;
    const cards = this.dashCards();
    const present = new Set(Object.keys(cards));
    const hidden = Array.isArray(s.dashHidden) ? s.dashHidden : [];
    const { areas, cols, order } = dashAreas(present, s.dashLayout || DASH_LAYOUT, hidden);
    // as variables (styles-dashboard.css), so the narrow layouts can replace them
    this.grid.style.setProperty('--nd-areas', areas);
    this.grid.style.setProperty('--nd-cols', `repeat(${cols}, minmax(0, 1fr))`);
    for (const [area, el] of Object.entries(cards)) {
      el.toggleClass('nd-card-hidden', !order.includes(area));
      el.style.order = String(order.indexOf(area) + 1);
    }
    if (this.editing) this.decorateEdit();
  },
  cardLabel(area) {
    const el = this.dashCards()[area];
    const t = el && el.querySelector('.nd-card-title');
    return (t && t.textContent.trim()) || DASH_CARDS[area] || area;
  },
  async saveLayout(layout, hidden) {
    const s = this.plugin.settings;
    s.dashLayout = layout && JSON.stringify(layout) !== JSON.stringify(DASH_LAYOUT) ? layout : null;
    s.dashHidden = hidden;
    await this.plugin.saveSettings();
    this.applyLayout();
    if (this.editing) this.renderEditBar();
  },
  currentLayout() {
    const l = this.plugin.settings.dashLayout;
    return (dashUpgrade(l) || DASH_LAYOUT).map((r) => r.slice()); // 1.8: a saved layout gets the Research card
  },
  swapCards(a, b) {
    if (a === b) return;
    this.saveLayout(dashSwap(this.currentLayout(), a, b), this.plugin.settings.dashHidden || []);
  },
  setHidden(area, hide) {
    const now = new Set(this.plugin.settings.dashHidden || []);
    if (hide) now.add(area);
    else now.delete(area);
    this.saveLayout(this.currentLayout(), [...now]);
  },
  toggleEdit(on = !this.editing) {
    this.editing = on;
    this.grid.toggleClass('is-editing', on);
    if (on) {
      this.renderEditBar();
      this.decorateEdit();
    } else {
      if (this.editBar) this.editBar.remove();
      this.editBar = null;
      for (const el of this.grid.querySelectorAll('.nd-edit-panel')) el.remove();
    }
  },
  renderEditBar() {
    if (!this.editBar) {
      this.editBar = createDiv('nd-edit-bar');
      this.grid.before(this.editBar);
    }
    const bar = this.editBar;
    bar.empty();
    bar.createSpan({ cls: 'nd-edit-hint', text: 'Drag a card onto another to swap them, or use Swap. Hide takes a card off; a neighbour fills its place.' });
    const hidden = (this.plugin.settings.dashHidden || []).filter((a) => this.dashCards()[a]);
    if (hidden.length) {
      const box = bar.createDiv('nd-edit-hidden');
      box.createSpan({ cls: 'nd-edit-label', text: 'Hidden:' });
      for (const a of hidden) button(box, { icon: 'plus', text: this.cardLabel(a), cls: 'nd-edit-chip', title: `Show ${this.cardLabel(a)} again`, onClick: () => this.setHidden(a, false) });
    }
    const end = bar.createDiv('nd-edit-end');
    button(end, { icon: 'rotate-ccw', text: 'Reset', title: 'Back to the standard layout, every card shown', onClick: () => this.saveLayout(null, []) });
    button(end, { icon: 'check', text: 'Done', cls: 'mod-cta', onClick: () => this.toggleEdit(false) });
  },
  /** A panel over each shown card: its name, Swap (a menu) and Hide; the panel is what you drag. */
  decorateEdit() {
    for (const el of this.grid.querySelectorAll('.nd-edit-panel')) el.remove();
    const cards = this.dashCards();
    const shown = Object.keys(cards).filter((a) => !cards[a].hasClass('nd-card-hidden'));
    for (const area of shown) {
      const panel = cards[area].createDiv({ cls: 'nd-edit-panel', attr: { draggable: 'true' } });
      panel.createDiv({ cls: 'nd-edit-name', text: this.cardLabel(area) });
      const row = panel.createDiv('nd-edit-buttons');
      button(row, {
        icon: 'arrow-left-right',
        text: 'Swap',
        onClick: (e) => {
          const m = new Menu();
          for (const other of shown) if (other !== area) m.addItem((i) => i.setTitle(`With ${this.cardLabel(other)}`).onClick(() => this.swapCards(area, other)));
          m.showAtMouseEvent(e);
        },
      });
      if (shown.length > 1) button(row, { icon: 'eye-off', text: 'Hide', onClick: () => this.setHidden(area, true) });
      panel.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', `nd-card:${area}`);
        e.dataTransfer.effectAllowed = 'move';
        panel.addClass('is-dragging');
      });
      panel.addEventListener('dragend', () => panel.removeClass('is-dragging'));
      panel.addEventListener('dragover', (e) => {
        e.preventDefault();
        panel.addClass('is-target');
      });
      panel.addEventListener('dragleave', () => panel.removeClass('is-target'));
      panel.addEventListener('drop', (e) => {
        e.preventDefault();
        panel.removeClass('is-target');
        const from = (e.dataTransfer.getData('text/plain') || '').replace(/^nd-card:/, '');
        if (from && from !== area && cards[from]) this.swapCards(from, area);
      });
    }
  },
});
