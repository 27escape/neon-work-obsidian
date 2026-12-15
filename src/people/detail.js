/* ---- People (1.16): one person on the People tab -----------------------------------------------------------------
 * Name and buttons; the chosen properties; last spoke, interval and due; dates coming up; open tasks (Tasks), projects
 * they own tasks in and their time off (Projects); the last dated heading in their note. A part with nothing to show
 * is left out; Tasks' and Projects' parts only when those sections are on. */

const NP_STATE_TEXT = { overdue: 'overdue', never: 'never contacted', soon: 'due soon', ok: 'in touch', off: 'no contact interval set' };
const NP_DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The latest dated heading on or before today in a note, with up to four non-empty lines under it, or null (pure). */
function peopleLastTime(text, today) {
  const body = npBody(text);
  let best = null;
  for (let k = 0; k < body.length; k++) {
    const { line } = body[k];
    if (!NP_HEADING.test(line)) continue;
    const d = (line.match(NP_ISO_IN) || [])[1];
    if (d && d <= today && (!best || d > best.date)) best = { date: d, k };
  }
  if (!best) return null;
  const lines = [];
  for (let k = best.k + 1; k < body.length && lines.length < 4; k++) {
    const { line } = body[k];
    if (NP_HEADING.test(line)) break;
    if (line.trim()) lines.push(npPlain(line.replace(/\s+$/, '')));
  }
  return { heading: npPlain(body[best.k].line.replace(/^#+\s*/, '').trim()), lines };
}

/** A property value as text, with [[links]] shown by their alias or name. */
const npPlain = (v) => String(v).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (m, t, a) => (a || t.split('/').pop()).replace(/^@/, ''));

/** Draw one person into el (async: tasks, projects and time off come from the other sections). */
async function peopleRenderPerson(plugin, el, person, isCurrent) {
  const app = plugin.app;
  const api = deckApi(app);
  const svc = (n) => (api && api.service ? api.service(n) : null);
  const file = app.vault.getAbstractFileByPath(person.path);
  el.empty();
  const head = el.createDiv('np-head');
  head.createSpan({ cls: `np-dot is-${person.status.state}` });
  head.createEl('h2', { cls: 'np-name', text: person.name });
  if (person.customer) head.createSpan({ cls: 'np-sub', text: npPlain(person.customer) });
  const acts = head.createDiv('np-acts');
  if (file) button(acts, { icon: 'file-text', text: 'Open note', cls: 'nd-action', onClick: (e) => openFile(app, file, e) });
  button(acts, { icon: 'message-circle', text: 'Spoke today', cls: 'nd-action', onClick: () => plugin.spokeToday(person.path) });
  if (person.props.length) el.createDiv({ cls: 'np-props', text: person.props.filter(([k]) => k !== 'customer').map(([k, v]) => `${k} ${npPlain(v)}`).join(' · ') });
  // last spoke · every · due · state
  const from = !person.last ? '' : !person.lastFrom ? ' (Spoke today)' : person.lastFrom.path === person.path ? ' (in their note)' : ` (${person.lastFrom.path.split('/').pop().replace(/\.md$/, '')})`;
  const every = typeof person.every === 'number' ? `every ${person.every % 7 ? `${person.every} days` : `${person.every / 7}w`}` : '';
  const due = person.status.due ? `due ${npShort(person.status.due)}` : '';
  const metText = person.met && (!person.last || person.met.date > person.last) ? `in a meeting ${npShort(person.met.date)} (${person.met.path.split('/').pop().replace(/\.md$/, '')})` : '';
  const line = [person.last ? `Last spoke ${npShort(person.last)}${from}` : 'No contact found', metText, every, due, NP_STATE_TEXT[person.status.state]].filter(Boolean).join(' · ');
  el.createDiv({ cls: `np-status is-${person.status.state}`, text: line });
  const section = (title) => {
    const s = el.createDiv('np-section');
    s.createDiv({ cls: 'np-section-title', text: title });
    return s.createDiv('np-section-body');
  };
  if (person.dates.length) {
    const b = section('Coming up');
    for (const d of person.dates) b.createDiv({ cls: 'np-row', text: d.bad ? `${d.key}: ${d.date} (not a date: write YYYY-MM-DD)` : `${d.key} · ${npDateLabel(d)} · ${d.days ? npShort(d.next) : 'today'}` });
  }
  const parts = await Promise.all([
    svc('peopleTasks') ? svc('peopleTasks')(person.path).catch(() => []) : null,
    svc('peopleProjects') ? svc('peopleProjects')(person.key).catch(() => []) : null,
    svc('peopleTimeOff') ? svc('peopleTimeOff')(person.key, person.name).catch(() => null) : null,
    file ? plugin.readText(file) : '',
  ]);
  if (!isCurrent()) return;
  const [tasks, projects, off, text] = parts;
  if (tasks && tasks.length) {
    const b = section('Open tasks');
    for (const t of tasks.slice(0, 12)) {
      const r = b.createDiv({ cls: 'np-row np-link', text: `${(t.display || t.raw || '').trim()}  ·  ${t.file.basename}` });
      clickable(r).addEventListener('click', (e) => openFile(app, t.file, e, t.line));
    }
    if (tasks.length > 12) b.createDiv({ cls: 'np-more', text: `and ${tasks.length - 12} more` });
  }
  if (projects && projects.length) {
    const b = section('Projects');
    for (const p of projects) {
      const r = b.createDiv({ cls: 'np-row np-link', text: `${p.name} · ${p.tasks} task${p.tasks === 1 ? '' : 's'}${p.late ? ` (${p.late} late)` : ''}` });
      clickable(r).addEventListener('click', (e) => openFile(app, p.file, e));
    }
  }
  if (off && (off.runs.length || off.weekdays.length)) {
    const b = section('Time off');
    const runs = off.runs.map((r) => (r.from === r.to ? npShort(r.from) : `${npShort(r.from)} – ${npShort(r.to)}`));
    if (off.weekdays.length) runs.push(`every ${off.weekdays.map((d) => NP_DOW[d]).join(', ')}`);
    b.createDiv({ cls: 'np-row', text: runs.join(' · ') });
  }
  const last = peopleLastTime(text, moment().format('YYYY-MM-DD'));
  if (last) {
    const b = section('Last time');
    b.createDiv({ cls: 'np-last-heading', text: last.heading });
    for (const l of last.lines) b.createDiv({ cls: 'np-last-line', text: l });
  }
  if (person.lastFrom && person.lastFrom.path !== person.path) {
    const f = app.vault.getAbstractFileByPath(person.lastFrom.path);
    if (f) {
      const b = last ? el.querySelector('.np-section:last-child .np-section-body') || section('Last time') : section('Last time');
      const r = b.createDiv({ cls: 'np-row np-link', text: `Latest: ${f.basename} · ${npShort(person.last)}` });
      clickable(r).addEventListener('click', (e) => openFile(app, f, e));
    }
  }
}
