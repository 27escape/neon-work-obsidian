/* ---- Edit layout on the dashboard (1.6; rows since 1.8) ------------------------------------------------------------
 * The layout is rows (dash-layout.js). Edit layout (a button in the dashboard's header) puts a panel over each card:
 * drag it onto another card to swap them, or use Swap; Move puts it in another row or a new one; − and + make it a
 * column narrower or wider; Hide moves it to the hidden rows under the others (drawn faded while editing, with Show).
 * Under each row, a bar: drag it to set the row's height (double-click: back to a share of the window), 2 / 3 / 4
 * columns, a new row below, and Remove for an empty row; an empty row is a place to drop a card. A bar above the cards
 * has Reset and Done. Saved in the Dashboard's settings (dashRows, dashHidden) and used by every dashboard; narrow
 * panes and phones show one column in the same reading order. */

Object.assign(DashboardView.prototype, {
  /** The cards on the grid: { id: element }. */
  dashCards() {
    const out = {};
    for (const el of this.grid.children) if (el.dataset && el.dataset.area) out[el.dataset.area] = el;
    return out;
  },
  /** The saved rows; a layout saved before 1.8 (dashLayout, a grid) is read as rows; cards hidden before the hidden
   *  rows (dashHidden only) are moved to them. */
  currentRows() {
    const own = this.plugin.layoutPick(); // 1.11: this device's, or its type's (device.js)
    if (own.value) return dashRowsClean(own.value);
    return own.portrait ? dashRowsClean(dashNarrow(this.desktopRows())) : this.desktopRows(); // a tablet upright: rows of 2
  },
  /** A tablet: the rows the other orientation shows now (its own, else the desktop's; in portrait in rows of two). */
  otherOrientationRows() {
    const p = this.plugin;
    if (p.deviceKind() !== 'tablet') return null;
    const portrait = !p.tabletPortrait();
    const pick = p.layoutPick();
    const entry = pick.from === 'device' ? p.devLocal('layout') : (p.settings.dashByKind || {}).tablet;
    const own = entry && (portrait ? entry.portrait : entry.rows);
    if (Array.isArray(own)) return own;
    return portrait ? dashRowsClean(dashNarrow(this.desktopRows())) : this.desktopRows();
  },
  /** The desktop's rows (and a tablet's or phone's until it has its own). */
  desktopRows() {
    const s = this.plugin.settings;
    const rows = s.dashRows ? dashRowsClean(s.dashRows) : (s.dashLayout && dashFromGrid(s.dashLayout)) || dashRowsClean(null);
    return dashArrange(rows, Array.isArray(s.dashHidden) ? s.dashHidden : []);
  },
  /** Draw the grid from the rows: each card's place on the 12 columns, each row's height, the narrow order. */
  applyLayout() {
    const s = this.plugin.settings;
    const cards = this.dashCards();
    const rows = this.currentRows();
    const gap = parseFloat(getComputedStyle(this.grid).rowGap) || 14;
    const plan = dashPlan(rows, { present: new Set(Object.keys(cards)), avail: this.gridH || 900, gap, editing: !!this.editing });
    this.rows = rows;
    this.plan = plan;
    this.grid.style.setProperty('--nd-rows', plan.tracks.map((t) => `${t}px`).join(' ') || 'none');
    for (const [id, el] of Object.entries(cards)) {
      const at = plan.cards[id];
      el.toggleClass('nd-card-hidden', !at);
      el.toggleClass('nd-card-ghost', plan.ghosts.includes(id));
      if (!at) continue;
      el.style.setProperty('--nd-row', String(at.row));
      el.style.setProperty('--nd-cs', String(at.start));
      el.style.setProperty('--nd-span', String(at.units));
      el.style.order = String(plan.order.includes(id) ? plan.order.indexOf(id) + 1 : 999);
    }
    if (this.editing) this.decorateEdit();
  },
  cardLabel(id) {
    const el = this.dashCards()[id];
    const t = el && el.querySelector('.nd-card-title');
    return (t && t.textContent.trim()) || DASH_CARDS[id] || id;
  },
  async saveRows(rows) {
    if (!rows) return;
    // 1.11: where this device's layout lives: its own, its type's, or (on a desktop) the desktop's below
    await this.plugin.writeLayout(rows, async (r) => {
      const s = this.plugin.settings;
      s.dashRows = JSON.stringify(r) === JSON.stringify(dashRowsClean(null)) ? null : r;
      s.dashLayout = null; // the 1.6–1.7 grid, now read as rows
      s.dashHidden = dashHiddenIds(r); // the hidden rows' cards (kept as a list too, as before 1.8)
      await this.plugin.saveSettings();
    }, this.otherOrientationRows());
    this.applyLayout();
    if (this.editing) this.renderEditBar();
  },
  change(fn, why) {
    const next = fn(this.currentRows());
    if (next) this.saveRows(next);
    else if (why) new Notice(why);
  },
  setHidden(id, hide) {
    this.change((r) => (hide ? dashHide(r, id) : dashShow(r, id)));
  },
  toggleEdit(on = !this.editing) {
    if (on && !this.editing) this.editSnapshot = this.layoutSnapshot(); // Cancel goes back to this
    if (!on && this.editing) {
      // Done: rows added and left empty go (1.11)
      const rows = this.currentRows();
      const kept = dashPrune(rows);
      if (kept.length !== rows.length) this.saveRows(kept);
    }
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
    bar.createSpan({
      cls: 'nd-edit-hint',
      text:
        this.plugin.deviceKind() === 'phone'
          ? 'Move cards up or down, or hide them. Hidden cards wait at the bottom.'
          : 'Drag a card onto another to swap them. Drag the bar under a row to change its height; pick 2, 3 or 4 columns there. Hidden cards wait at the bottom.',
    });
    this.layoutScope(bar);
    const end = bar.createDiv('nd-edit-end');
    button(end, { icon: 'rotate-ccw', text: 'Reset', title: 'Back to the standard layout, every card shown', onClick: () => this.saveRows(dashRowsClean(null)) });
    button(end, { icon: 'x', text: 'Cancel', title: 'Put the layout back as it was when you opened Edit layout', onClick: () => this.cancelEdit() });
    button(end, { icon: 'check', text: 'Done', cls: 'mod-cta', onClick: () => this.toggleEdit(false) });
    if (this.plugin.deviceKind() === 'phone') this.phoneList(); // the list lives in this bar: drawn again with it
  },
  /** The panel over each card, the bar under each row, and a drop place in each empty row (a phone: the list). */
  decorateEdit() {
    this.clearEdit();
    if (this.plugin.deviceKind() === 'phone') return void this.phoneList();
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
          // 1.11: only the rows drawn here, numbered as you see them (a row holding only another device's cards, such
          // as the desktop's Time today on a tablet, isn't one you can see, so it isn't offered)
          plan.rows.forEach((pr, k) => {
            const i = pr.index;
            const r = rows[i];
            if (i === p.r || r.hidden) return;
            const names = r.cards.filter((c) => plan.cards[c.id]).map((c) => this.cardLabel(c.id)).join(', ') || 'empty';
            m.addItem((it) => it.setTitle(`Row ${k + 1} (${names})`).setDisabled(r.cards.length >= 4).onClick(() => this.change((x) => dashMoveCard(x, id, i), 'That row is full: four cards is the most')));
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
      // a hidden card dropped on a shown one joins that row (if it has room); a shown one swaps
      dropTo(panel, (from) => from !== id && this.change((r) => (plan.ghosts.includes(from) ? dashShow(r, from, p.r) : dashSwapCards(r, from, id))));
    }
    for (const id of plan.ghosts) {
      const panel = cards[id].createDiv({ cls: 'nd-edit-panel is-ghost', attr: { draggable: 'true' } });
      panel.createDiv({ cls: 'nd-edit-name', text: this.cardLabel(id) });
      panel.createDiv({ cls: 'nd-edit-size', text: 'Hidden' });
      button(panel.createDiv('nd-edit-buttons'), { icon: 'eye', text: 'Show', cls: 'mod-cta', onClick: () => this.setHidden(id, false) });
      panel.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', `nd-card:${id}`);
        e.dataTransfer.effectAllowed = 'move';
        panel.addClass('is-dragging');
      });
      panel.addEventListener('dragend', () => panel.removeClass('is-dragging'));
      // a shown card dropped here is hidden
      dropTo(panel, (from) => from !== id && !plan.ghosts.includes(from) && this.setHidden(from, true));
    }
    plan.rows.forEach((pr, k) => this.rowBar(pr, k, dropTo));
  },
  /** The bar under a row: its height (drag), columns, a new row, remove. pr: { index, track }; k: its grid row. */
  rowBar(pr, k, dropTo) {
    const r = pr.index;
    const row = this.rows[r];
    if (row.hidden) {
      const bar = this.grid.createDiv('nd-row-bar is-hidden-row');
      bar.style.setProperty('--nd-row', String(k + 1));
      icon(bar, 'eye-off');
      bar.createSpan({ cls: 'nd-row-label', text: 'Hidden cards: Show puts one back; drop a card here to hide it' });
      return;
    }
    if (!row.cards.some((c) => this.plan.cards[c.id])) {
      const empty = this.grid.createDiv({ cls: 'nd-row-empty', text: 'Empty row: drag a card here' });
      empty.style.setProperty('--nd-row', String(k + 1));
      dropTo(empty, (from) => this.change((x) => dashMoveCard(x, from, r), 'That row is full: four cards is the most'));
    }
    const bar = this.grid.createDiv('nd-row-bar');
    bar.style.setProperty('--nd-row', String(k + 1));
    const grip = bar.createDiv({ cls: 'nd-row-grip', attr: { 'aria-label': 'Drag to change the row’s height' } });
    icon(grip, 'grip-horizontal');
    const size = grip.createSpan({ cls: 'nd-row-size', text: row.h ? `${pr.track}px` : 'auto' });
    tip(bar, 'Drag the bar to change this row’s height (or use Shorter / Taller). Double-click: back to a share of the window.');
    bar.addEventListener('dblclick', (e) => !(e.target instanceof Element && e.target.closest('button')) && this.change((x) => dashSetHeight(x, r, null)));
    // 1.11: the whole bar is the handle, apart from its buttons (on a tablet the grip alone was hard to hit, and a
    // press beside it scrolled the page); touch-action: none on the bar (CSS) and touchmove held while dragging
    let dragging = false;
    bar.addEventListener('touchmove', (e) => dragging && e.cancelable && e.preventDefault(), { passive: false });
    bar.addEventListener('pointerdown', (e) => {
      if (e.target instanceof Element && e.target.closest('button')) return;
      e.preventDefault();
      dragging = true;
      bar.setPointerCapture(e.pointerId);
      bar.addClass('is-dragging');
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
        dragging = false;
        bar.removeClass('is-dragging');
        bar.removeEventListener('pointermove', move);
        bar.removeEventListener('pointerup', up);
        bar.removeEventListener('pointercancel', up);
        if (h !== h0) this.change((x) => dashSetHeight(x, r, h));
      };
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', up);
      bar.addEventListener('pointercancel', up);
    });
    const step = (d) => this.change((x) => dashSetHeight(x, r, Math.max(DASH_MIN_ROW, pr.track + d)));
    const shorter = button(bar, { icon: 'chevrons-up', cls: 'nd-row-btn nd-icon-btn', title: 'Shorter', onClick: () => step(-40) });
    shorter.disabled = pr.track <= DASH_MIN_ROW;
    button(bar, { icon: 'chevrons-down', cls: 'nd-row-btn nd-icon-btn', title: 'Taller', onClick: () => step(40) });
    const cols = bar.createDiv('nd-row-cols');
    cols.createSpan({ cls: 'nd-row-label', text: `Row ${k + 1} · columns` }); // numbered as drawn here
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

/* ---- 1.11: per device, and the phone's list ---------------------------------------------------------------------- */
Object.assign(DashboardView.prototype, {
  /** In Edit layout's bar: whose layout this is (all desktops / tablets / phones, or this device only). */
  layoutScope(bar) {
    const p = this.plugin;
    const kind = p.deviceKind();
    const pick = p.layoutPick();
    const box = bar.createDiv('nd-edit-scope');
    box.createSpan({ cls: 'nd-edit-label', text: 'Layout for:' });
    const sel = box.createEl('select', { cls: 'dropdown' });
    sel.createEl('option', { text: `All ${DEVICE_PLURAL[kind]}`, attr: { value: 'kind' } });
    sel.createEl('option', { text: 'This device only', attr: { value: 'device' } });
    sel.value = pick.from === 'device' ? 'device' : 'kind';
    sel.addEventListener('change', () => {
      // on: a copy of what is shown, kept on this device; off: the device type's again
      p.setLayoutDeviceOnly(sel.value === 'device', this.currentRows(), this.otherOrientationRows());
      this.applyLayout();
      this.renderEditBar();
    });
    if (kind === 'tablet') box.createSpan({ cls: 'nd-edit-note', text: pick.portrait ? 'portrait' : 'landscape' });
    const note =
      pick.from === 'device'
        ? 'kept on this device, not synced'
        : pick.from === 'desktop'
          ? `the desktop's, until you change it here: then all ${DEVICE_PLURAL[kind]} get their own`
          : kind === 'desktop'
            ? 'synced; tablets and phones without their own use it too'
            : 'synced with the vault';
    box.createSpan({ cls: 'nd-edit-note', text: note });
    if (kind !== 'desktop' && pick.from === 'kind')
      button(box, {
        icon: 'monitor',
        text: 'Use the desktop layout',
        cls: 'nd-small',
        onClick: async () => {
          await p.useDesktopLayout();
          this.applyLayout();
          this.renderEditBar();
        },
      });
  },
  /** A phone shows one column, so its layout is a list: the cards in order, up / down / hide, hidden ones below. */
  phoneList() {
    if (!this.editBar) return;
    this.editBar.querySelectorAll('.nd-edit-list').forEach((x) => x.remove());
    const cards = this.dashCards();
    const rows = this.currentRows();
    const { shown, hidden } = dashListOf(rows, new Set(Object.keys(cards)));
    const list = this.editBar.createDiv('nd-edit-list');
    const item = (id, i, isHidden) => {
      const r = list.createDiv('nd-edit-item' + (isHidden ? ' is-hidden' : ''));
      r.createSpan({ cls: 'nd-edit-item-name', text: this.cardLabel(id) });
      const b = r.createDiv('nd-edit-item-btns');
      if (isHidden) return void button(b, { icon: 'eye', text: 'Show', cls: 'nd-small', onClick: () => this.saveRows(dashFromList([...shown, id], hidden.filter((x) => x !== id))) });
      const move = (d) => {
        const next = shown.slice();
        [next[i], next[i + d]] = [next[i + d], next[i]];
        this.saveRows(dashFromList(next, hidden));
      };
      const up = button(b, { icon: 'arrow-up', cls: 'nd-icon-btn', title: 'Up', onClick: () => move(-1) });
      up.disabled = i === 0;
      const down = button(b, { icon: 'arrow-down', cls: 'nd-icon-btn', title: 'Down', onClick: () => move(1) });
      down.disabled = i === shown.length - 1;
      if (shown.length > 1) button(b, { icon: 'eye-off', cls: 'nd-icon-btn', title: 'Hide', onClick: () => this.saveRows(dashFromList(shown.filter((x) => x !== id), [...hidden, id])) });
    };
    shown.forEach((id, i) => item(id, i, false));
    if (hidden.length) list.createDiv({ cls: 'nd-edit-label', text: 'Hidden' });
    hidden.forEach((id, i) => item(id, i, true));
  },
});

/* ---- 1.11: Cancel ------------------------------------------------------------------------------------------------ */
Object.assign(DashboardView.prototype, {
  /** Every saved layout, as it is now: the desktop's, the tablet's and phone's, and this device's own. */
  layoutSnapshot() {
    const s = this.plugin.settings;
    return JSON.parse(JSON.stringify({ dashRows: s.dashRows, dashHidden: s.dashHidden, dashLayout: s.dashLayout, dashByKind: s.dashByKind, local: this.plugin.devLocal('layout') }));
  },
  /** Cancel: every change since Edit layout opened is undone (they were saved as you went), and it closes. */
  async cancelEdit() {
    const snap = this.editSnapshot;
    this.editing = false; // closes without Done's tidying
    this.toggleEdit(false);
    if (!snap) return;
    const p = this.plugin;
    Object.assign(p.settings, { dashRows: snap.dashRows, dashHidden: snap.dashHidden, dashLayout: snap.dashLayout, dashByKind: snap.dashByKind });
    p.setDevLocal('layout', snap.local);
    await p.saveSettings();
    this.editSnapshot = null;
    this.applyLayout();
  },
});
