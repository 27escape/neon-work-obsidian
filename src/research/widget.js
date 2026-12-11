/* ---- Research card on the dashboard (1.8) --------------------------------------------------------------------------
 * Every research section together: how many notes are still to research, researched and without a status, and the
 * notes still to research or without a status, most recently edited first (researched ones only on the tab). The title opens the Research tab; + makes a new note. Reads the
 * metadata cache only. */

/** The notes for the card (pure): [{ file, status, kind }] newest first, at most n; researched ones (a done status:
 *  completed, done, evergreen… the setting) left out (1.15.1): the card is for what is still to do, the tab shows all. */
function researchRecent(entries, doneList, n = 30) {
  return entries
    .map((e) => ({ ...e, kind: statusKind(e.status, doneList) }))
    .filter((e) => e.kind !== 'done')
    .sort((a, b) => b.file.stat.mtime - a.file.stat.mtime)
    .slice(0, n);
}

Object.assign(NeonResearch.prototype, {
  hookCard(api) {
    api.registerWidget({ id: 'research', slot: 'research', title: 'Research', icon: 'library', sub: 'Every section · recently edited', open: () => this.openTab(), openTitle: 'Open the Research tab', mount: (card) => this.mountCard(card) });
  },
  mountCard(card) {
    button(card.actions, { icon: 'plus', cls: 'nd-icon-btn', title: 'New research note', onClick: () => (this.rootFolder() ? this.newNote(this.rootFolder()) : this.pickSection()) });
    card.body.addClass('nr-card-body');
    const line = card.body.createDiv('nr-card-line');
    const list = card.body.createDiv('nd-inbox nr-card-list');
    const render = () => {
      if (!list.isConnected) return;
      list.empty();
      if (!this.settings.roots.length) {
        line.setText('');
        card.badge.setText('');
        return void emptyState(list, 'Choose your research folders in the settings');
      }
      const seen = new Set();
      const entries = [];
      for (const f of this.allNotes()) if (!seen.has(f.path) && seen.add(f.path)) entries.push({ file: f, status: this.statusOf(f) });
      const sum = statusGroups(entries, this.doneStatuses());
      card.badge.setText(sum.open ? String(sum.open) : '');
      line.setText(entries.length ? statusLine(sum) : '');
      if (!entries.length) return void emptyState(list, 'No research notes yet ✦');
      const recent = researchRecent(entries, this.doneStatuses());
      if (!recent.length) return void emptyState(list, 'Everything researched ✦');
      for (const { file, status, kind } of recent) {
        const r = list.createDiv('nd-inbox-row');
        r.createSpan({ cls: 'nd-inbox-name', text: file.basename });
        if (status) r.createSpan({ cls: `nd-inbox-status nr-card-status is-${kind}`, text: status });
        const when = r.createSpan({ cls: 'nd-inbox-when', text: shortAgo(file.stat.mtime, { ago: true }) });
        tip(when, `Edited ${moment(file.stat.mtime).format('D MMM YYYY, HH:mm')}`);
        tip(r.querySelector('.nd-inbox-name'), file.path);
        clickable(r).addEventListener('click', (e) => openFile(this.app, file, e));
        hoverPreview(this.app, r, file);
      }
    };
    const off = this.onChange(render);
    render();
    return { destroy: off };
  },
});
