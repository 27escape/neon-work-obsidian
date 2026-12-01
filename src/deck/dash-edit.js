/* ---- Edit layout on the dashboard (1.6; rows since 1.8) ------------------------------------------------------------
 * The layout is rows (dash-layout.js). Edit layout (a button in the dashboard's header) puts a panel over each card:
 * drag it onto another card to swap them, or use Swap; Move puts it in another row or a new one; − and + make it a
 * column narrower or wider; Hide takes it off. Under each row, a bar: drag it to set the row's height (double-click:
 * back to a share of the window), 2 / 3 / 4 columns, a new row below, and Remove for an empty row; an empty row is a
 * place to drop a card. A bar above the cards lists the hidden ones (click to show), with Reset and Done. Saved in the
 * Dashboard's settings (dashRows, dashHidden) and used by every dashboard; narrow panes and phones show one column in
 * the same reading order. */

Object.assign(DashboardView.prototype, {
  /** The cards on the grid: { id: element }. */
  dashCards() {
    const out = {};
    for (const el of this.grid.children) if (el.dataset && el.dataset.area) out[el.dataset.area] = el;
    return out;
  },
  /** The saved rows; a layout saved before 1.8 (dashLayout, a grid) is read as rows. */
  currentRows() {
    const s = this.plugin.settings;
    if (s.dashRows) return dashRowsClean(s.dashRows);
    return (s.dashLayout && dashFromGrid(s.dashLayout)) || dashRowsClean(null);
  },
  /** Draw the grid from the rows: each card's place on the 12 columns, each row's height, the narrow order. */
  applyLayout() {
    const s = this.plugin.settings;
    const cards = this.dashCards();
    const rows = this.currentRows();
    const hidden = Array.isArray(s.dashHidden) ? s.dashHidden : [];
    const gap = parseFloat(getComputedStyle(this.grid).rowGap) || 14;
    const plan = dashPlan(rows, { present: new Set(Object.keys(cards)), hidden, avail: this.gridH || 900, gap, editing: !!this.editing });
    this.rows = rows;
    this.plan = plan;
    this.grid.style.setProperty('--nd-rows', plan.tracks.map((t) => `${t}px`).join(' ') || 'none');
    for (const [id, el] of Object.entries(cards)) {
      const at = plan.cards[id];
      el.toggleClass('nd-card-hidden', !at);
      if (!at) continue;
      el.style.setProperty('--nd-row', String(at.row));
      el.style.setProperty('--nd-cs', String(at.start));
      el.style.setProperty('--nd-span', String(at.units));
      el.style.order = String(plan.order.indexOf(id) + 1);
    }
    if (this.editing) this.decorateEdit();
  },
  cardLabel(id) {
    const el = this.dashCards()[id];
    const t = el && el.querySelector('.nd-card-title');
    return (t && t.textContent.trim()) || DASH_CARDS[id] || id;
  },
  async saveRows(rows, hidden = this.plugin.settings.dashHidden || []) {
    if (!rows) return;
    const s = this.plugin.settings;
    s.dashRows = JSON.stringify(rows) === JSON.stringify(dashRowsClean(null)) ? null : rows;
    s.dashLayout = null; // the 1.6–1.7 grid, now read as rows
    s.dashHidden = hidden;
    await this.plugin.saveSettings();
    this.applyLayout();
    if (this.editing) this.renderEditBar();
  },
  change(fn, why) {
    const next = fn(this.currentRows());
    if (next) this.saveRows(next);
    else if (why) new Notice(why);
  },
  setHidden(id, hide) {
    const now = new Set(this.plugin.settings.dashHidden || []);
    if (hide) now.add(id);
    else now.delete(id);
    this.saveRows(this.currentRows(), [...now]);
  },
  toggleEdit(on = !this.editing) {
    this.editing = on;
    this.grid.toggleClass('is-editing', on);
    if (on) this.renderEditBar();
    else {
      if (this.editBar) this.editBar.remove();
      this.editBar = null;
      this.clearEdit();
    }
    this.applyLayout();
  },
  clearEdit() {
    for (const el of this.grid.querySelectorAll('.nd-edit-panel, .nd-row-bar, .nd-row-empty')) el.remove();
  },
  renderEditBar() {
    if (!this.editBar) {
      this.editBar = createDiv('nd-edit-bar');
      this.grid.before(this.editBar);
    }
    const bar = this.editBar;
    bar.empty();
    bar.createSpan({ cls: 'nd-edit-hint', text: 'Drag a card onto another to swap them. Drag the bar under a row to change its height; pick 2, 3 or 4 columns there.' });
    const hidden = (this.plugin.settings.dashHidden || []).filter((a) => this.dashCards()[a]);
    if (hidden.length) {
      const box = bar.createDiv('nd-edit-hidden');
      box.createSpan({ cls: 'nd-edit-label', text: 'Hidden:' });
      for (const a of hidden) button(box, { icon: 'plus', text: this.cardLabel(a), cls: 'nd-edit-chip', title: `Show ${this.cardLabel(a)} again`, onClick: () => this.setHidden(a, false) });
    }
    const end = bar.createDiv('nd-edit-end');
    button(end, { icon: 'rotate-ccw', text: 'Reset', title: 'Back to the standard layout, every card shown', onClick: () => this.saveRows(dashRowsClean(null), []) });
    button(end, { icon: 'check', text: 'Done', cls: 'mod-cta', onClick: () => this.toggleEdit(false) });
  },
  /** The panel over each card, the bar under each row, and a drop place in each empty row. */
  decorateEdit() {
    this.clearEdit();
    const cards = this.dashCards();
    const plan = this.plan;
    const rows = this.rows;
    const shown = plan.order;
    const where = (id) => dashFind(rows, id);
    const dropTo = (el, onDrop) => {
      el.addEventListener('dragover', (e) => (e.preventDefault(), el.addClass('is-target')));
      el.addEventListener('dragleave', () => el.removeClass('is-target'));
      el.addEventListener('drop', (e) => {
        e.preventDefault();
        el.removeClass('is-target');
        const from = (e.dataTransfer.getData('text/plain') || '').replace(/^nd-card:/, '');
        if (from && cards[from]) onDrop(from);
      });
    };
    for (const id of shown) {
      const p = where(id);
      const row = rows[p.r];
      const panel = cards[id].createDiv({ cls: 'nd-edit-panel', attr: { draggable: 'true' } });
      panel.createDiv({ cls: 'nd-edit-name', text: this.cardLabel(id) });
      const at = plan.cards[id];
      panel.createDiv({ cls: 'nd-edit-size', text: `${Math.round(at.units / (DASH_UNITS / Math.max(row.cols, 1)))} of ${row.cols} columns` });
      const btns = panel.createDiv('nd-edit-buttons');
      const narrower = button(btns, { icon: 'minus', cls: 'nd-icon-btn', title: 'A column narrower', onClick: () => this.change((r) => dashWiden(r, id, -1)) });
      narrower.disabled = row.cards[p.c].span <= 1;
      const wider = button(btns, { icon: 'plus', cls: 'nd-icon-btn', title: 'A column wider', onClick: () => this.change((r) => dashWiden(r, id, 1), 'No room in this row: make another card narrower, or give the row more columns') });
      wider.disabled = !dashWiden(rows, id, 1);
      button(btns, {
        icon: 'arrow-left-right',
        text: 'Swap',
        onClick: (e) => {
          const m = new Menu();
          for (const other of shown) if (other !== id) m.addItem((i) => i.setTitle(`With ${this.cardLabel(other)}`).onClick(() => this.change((r) => dashSwapCards(r, id, other))));
          m.showAtMouseEvent(e);
        },
      });
      button(btns, {
        icon: 'move-vertical',
        text: 'Move',
        onClick: (e) => {
          const m = new Menu();
          rows.forEach((r, i) => {
            if (i === p.r) return;
            const names = r.cards.map((c) => this.cardLabel(c.id)).join(', ') || 'empty';
            m.addItem((it) => it.setTitle(`Row ${i + 1} (${names})`).setDisabled(r.cards.length >= 4).onClick(() => this.change((x) => dashMoveCard(x, id, i), 'That row is full: four cards is the most')));
          });
          m.addItem((it) => it.setTitle('A new row at the bottom').setIcon('plus').onClick(() => this.change((x) => dashMoveCard(x, id, x.length))));
          m.showAtMouseEvent(e);
        },
      });
      if (shown.length > 1) button(btns, { icon: 'eye-off', text: 'Hide', onClick: () => this.setHidden(id, true) });
      panel.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', `nd-card:${id}`);
        e.dataTransfer.effectAllowed = 'move';
        panel.addClass('is-dragging');
      });
      panel.addEventListener('dragend', () => panel.removeClass('is-dragging'));
      dropTo(panel, (from) => from !== id && this.change((r) => dashSwapCards(r, from, id)));
    }
    plan.rows.forEach((pr, k) => this.rowBar(pr, k, dropTo));
  },
  /** The bar under a row: its height (drag), columns, a new row, remove. pr: { index, track }; k: its grid row. */
  rowBar(pr, k, dropTo) {
    const r = pr.index;
    const row = this.rows[r];
    if (!row.cards.some((c) => this.plan.cards[c.id])) {
      const empty = this.grid.createDiv({ cls: 'nd-row-empty', text: row.cards.length ? 'Every card in this row is hidden: drop a card here, or show one' : 'Empty row: drag a card here' });
      empty.style.setProperty('--nd-row', String(k + 1));
      dropTo(empty, (from) => this.change((x) => dashMoveCard(x, from, r), 'That row is full: four cards is the most'));
    }
    const bar = this.grid.createDiv('nd-row-bar');
    bar.style.setProperty('--nd-row', String(k + 1));
    const grip = bar.createDiv({ cls: 'nd-row-grip', attr: { 'aria-label': 'Drag to change the row’s height' } });
    icon(grip, 'grip-horizontal');
    const size = grip.createSpan({ cls: 'nd-row-size', text: row.h ? `${pr.track}px` : 'auto' });
    tip(grip, 'Drag to change this row’s height. Double-click: back to a share of the window.');
    grip.addEventListener('dblclick', () => this.change((x) => dashSetHeight(x, r, null)));
    grip.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      const y0 = e.clientY;
      const tracks = this.plan.tracks.slice();
      const h0 = tracks[k];
      let h = h0;
      const move = (ev) => {
        h = Math.max(DASH_MIN_ROW, Math.round(h0 + ev.clientY - y0));
        tracks[k] = h;
        this.grid.style.setProperty('--nd-rows', tracks.map((t) => `${t}px`).join(' '));
        size.setText(`${h}px`);
      };
      const up = () => {
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', up);
        grip.removeEventListener('pointercancel', up);
        if (h !== h0) this.change((x) => dashSetHeight(x, r, h));
      };
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', up);
      grip.addEventListener('pointercancel', up);
    });
    const cols = bar.createDiv('nd-row-cols');
    cols.createSpan({ cls: 'nd-row-label', text: `Row ${r + 1} · columns` });
    // only the cards shown count (bug in 1.8.0-beta.4: hidden ones kept a row from going down to 2 columns)
    const shownHere = row.cards.filter((c) => this.plan.cards[c.id]).length;
    for (const n of [2, 3, 4]) {
      const b = button(cols, { text: String(n), cls: 'nd-row-col' + (row.cols === n ? ' is-on' : ''), title: n < shownHere ? `${shownHere} cards are shown in this row: hide or move one first` : `${n} columns`, onClick: () => this.change((x) => dashSetCols(x, r, n)) });
      b.disabled = n < shownHere;
    }
    button(bar, { icon: 'plus', text: 'Row below', cls: 'nd-row-btn', onClick: () => this.change((x) => dashAddRow(x, r + 1)) });
    if (!row.cards.length) button(bar, { icon: 'trash-2', text: 'Remove row', cls: 'nd-row-btn', onClick: () => this.change((x) => dashRemoveRow(x, r)) });
  },
});
