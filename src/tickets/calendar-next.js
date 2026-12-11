/* ---- The Next 7 days card (1.15.0) --------------------------------------------------------------------------------
 * A narrow list beside the Calendar: what is overdue, then today and the six days after it, each date as a row with
 * its marker (calendar-data.js). Shares the Calendar's filter (all / project / other tasks, show done). */

Object.assign(NeonProjects.prototype, {
  mountNextDays(card) {
    const prefs = this.calPrefs();
    const body = card.body;
    body.addClass('is-list', 'nc-next-body');
    button(card.actions, { icon: 'filter', cls: 'nd-icon-btn', title: 'Which tasks', onClick: (evt) => this.calFilterMenu(prefs, evt, () => draw()) });
    const list = body.createDiv('nc-list');
    let token = 0;
    let entries = null;
    const draw = () => {
      Object.assign(prefs, this.calPrefs()); // the Calendar's filter may have changed
      const today = moment().format('YYYY-MM-DD');
      const groups = calNextGroups(calFilter(entries, prefs), today, 7);
      const over = groups.find((g) => g.key === 'overdue');
      card.badge.setText(over ? String(over.entries.length) : '');
      card.w.toggleClass('has-overdue', !!over);
      list.empty();
      if (!groups.length) return void list.createDiv({ cls: 'nc-empty', text: 'Nothing dated in the next 7 days ✦' });
      for (const g of groups) {
        const head = list.createDiv({ cls: `nc-list-day is-${g.key === 'overdue' ? 'overdue' : g.date === today ? 'today' : 'later'}`, text: `${g.label} · ${g.entries.length}` });
        if (g.key === 'overdue') tip(head, 'Open tasks past their 📅 date, oldest first');
        for (const e of g.entries.slice(0, 30)) {
          const row = this.calRow(list, e);
          if (g.key === 'overdue') row.querySelector('.nc-row-meta').setText([calDayLabel(e.date, today), e.project || e.note].filter(Boolean).join(' · '));
        }
      }
    };
    const render = async () => {
      const my = ++token;
      const all = await this.collectCalendar();
      if (my !== token || !body.isConnected) return;
      entries = all;
      draw();
    };
    const live = this.calLive(card, render);
    render().catch((e) => console.error(`${appName()} – Next 7 days`, e));
    return live;
  },
});
