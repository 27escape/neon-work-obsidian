/* ---- People (1.16): the Dashboard card ----------------------------------------------------------------------------
 * Overdue (and never contacted) first, then due soon, then dates coming up; at most eight rows. A name opens the
 * People tab at that person; overdue rows have Spoke today. */

const NP_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2027-03-03 → "3 Mar". */
const npShort = (ymd) => `${+ymd.slice(8, 10)} ${NP_MONTHS[+ymd.slice(5, 7) - 1]}`;
const npDays = (n) => `${n} day${n === 1 ? '' : 's'}`;
/** How a date reads: "10 years" for a yearly one, else its property name. */
const npDateLabel = (d) => (d.yearly ? `${d.years} year${d.years === 1 ? '' : 's'}` : d.key);

/** The card's rows (pure): [{ group, person, text, kind }]. */
function peopleCardRows(people, max = 8) {
  const rows = [];
  const due = people.filter((p) => p.status.state === 'overdue' || p.status.state === 'never');
  due.sort((a, b) => (a.status.state === b.status.state ? b.status.days - a.status.days : a.status.state === 'overdue' ? -1 : 1));
  for (const p of due) rows.push({ group: 'Overdue', person: p, kind: p.status.state, text: `${p.name} · ${p.status.state === 'never' ? 'never' : npDays(p.status.days)}` });
  for (const p of people.filter((x) => x.status.state === 'soon').sort((a, b) => a.status.days - b.status.days)) rows.push({ group: 'Due soon', person: p, kind: 'soon', text: `${p.name} · ${p.status.days ? `in ${npDays(p.status.days)}` : 'today'}` });
  const dates = people.flatMap((p) => (p.dates || []).filter((d) => !d.bad).map((d) => ({ p, d })));
  dates.sort((a, b) => a.d.days - b.d.days || a.p.name.localeCompare(b.p.name));
  for (const { p, d } of dates) rows.push({ group: 'Coming up', person: p, kind: 'date', text: `${p.name} · ${npDateLabel(d)} · ${d.days ? npShort(d.next) : 'today'}` });
  return rows.slice(0, max);
}

Object.assign(NeonPeople.prototype, {
  hookCard(api) {
    api.registerWidget({ id: 'people', slot: 'people', title: 'People', icon: 'users', sub: 'Who is due · dates coming up', open: () => this.openTab(), openTitle: 'Open the People tab', mount: (card) => this.mountCard(card) });
  },
  mountCard(card) {
    card.body.addClass('np-card-body');
    const list = card.body.createDiv('nd-inbox np-card-list');
    let token = 0;
    const render = async () => {
      const my = ++token;
      const people = await this.people();
      if (my !== token || !list.isConnected) return;
      list.empty();
      if (!people.length) {
        card.badge.setText('');
        return void emptyState(list, `Tag a note ${this.settings.personTag || 'person'} to add someone`);
      }
      const rows = peopleCardRows(people);
      const due = people.filter((p) => p.status.state === 'overdue' || p.status.state === 'never').length;
      card.badge.setText(due ? String(due) : '');
      if (!rows.length) return void emptyState(list, 'No one is due ✦');
      let group = '';
      for (const r of rows) {
        if (r.group !== group) list.createDiv({ cls: 'np-card-group', text: (group = r.group) });
        const row = list.createDiv('nd-inbox-row np-card-row');
        row.createSpan({ cls: `np-dot is-${r.kind}` });
        const name = row.createSpan({ cls: 'nd-inbox-name', text: r.text });
        tip(name, r.person.path);
        clickable(name).addEventListener('click', () => this.openTab(r.person.path));
        if (r.kind === 'overdue' || r.kind === 'never') button(row, { icon: 'message-circle', cls: 'nd-icon-btn np-spoke', title: 'Spoke today', onClick: () => this.spokeToday(r.person.path) });
      }
    };
    const off = this.onChange(render);
    render();
    return { destroy: off };
  },
});
