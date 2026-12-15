/* ---- People (1.16): one person on the People tab -----------------------------------------------------------------
 * Option C (Kevin, 15 Dec): a name line, four tiles, then boxes (see peopleRenderPerson). */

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

/** "every 1 week", "every 2 weeks", "every 10 days" (pure). */
const npEveryText = (every) => (typeof every !== 'number' ? '' : every % 7 ? `every ${every} days` : `every ${every / 7} week${every === 7 ? '' : 's'}`);

/** The Status tile's two lines (pure): [big, small]. */
function npStatusTile(status) {
  const d = status.days;
  switch (status.state) {
    case 'overdue':
      return ['Overdue', npDays(d)];
    case 'soon':
      return ['Due soon', d ? `in ${npDays(d)}` : 'today'];
    case 'ok':
      return ['In touch', `due in ${npDays(d)}`];
    case 'never':
      return ['Never contacted', 'no contact found'];
    default:
      return ['Not followed', 'no contact interval set'];
  }
}

/**
 * Draw one person into el (option C, 15 Dec): the name line, four tiles (status, last spoke, due, open tasks), then
 * boxes in two columns: contact history, open tasks, projects, last time, coming up, time off. Tasks, projects and
 * time off come from the other sections (async); a box with nothing to show is left out.
 */
async function peopleRenderPerson(plugin, el, person, isCurrent) {
  const app = plugin.app;
  const api = deckApi(app);
  const svc = (n) => (api && api.service ? api.service(n) : null);
  const file = app.vault.getAbstractFileByPath(person.path);
  const st = person.status.state;
  const open = (path, e) => {
    const f = path && app.vault.getAbstractFileByPath(path);
    if (f) openFile(app, f, e);
  };
  el.empty();
  // the name line
  const head = el.createDiv('np-head');
  head.createSpan({ cls: `np-dot is-${st}` });
  head.createEl('h2', { cls: 'np-name', text: person.name });
  if (person.customer) head.createSpan({ cls: 'np-chip', text: npPlain(person.customer) });
  const props = person.props.filter(([k]) => k !== 'customer');
  if (props.length) head.createSpan({ cls: 'np-props', text: props.map(([k, v]) => `${k} ${npPlain(v)}`).join(' · ') });
  const acts = head.createDiv('np-acts');
  if (file) button(acts, { icon: 'file-text', text: 'Open note', cls: 'nd-action', onClick: (e) => openFile(app, file, e) });
  button(acts, { icon: 'message-circle', text: 'Spoke today', cls: 'nd-action', onClick: () => plugin.spokeToday(person.path) });
  // the tiles
  const tiles = el.createDiv('np-tiles');
  const tile = (key, big, small, cls = '') => {
    const t = tiles.createDiv(`np-tile ${cls}`);
    t.createDiv({ cls: 'np-tile-key', text: key });
    const b = t.createDiv({ cls: 'np-tile-big', text: big });
    const s2 = t.createDiv({ cls: 'np-tile-small', text: small });
    return { b, s: s2 };
  };
  const [sBig, sSmall] = npStatusTile(person.status);
  tile('Status', sBig, sSmall, `is-${st}`);
  const from = !person.last ? '' : !person.lastFrom ? 'Spoke today' : person.lastFrom.path === person.path ? 'in their note' : person.lastFrom.path.split('/').pop().replace(/\.md$/, '');
  tile('Last spoke', person.last ? npShort(person.last) : '—', from || 'no contact found');
  tile('Due', person.status.due ? npShort(person.status.due) : '—', npEveryText(person.every) || 'no contact interval set');
  const taskTile = tile('Open tasks', '…', '');
  // the boxes
  const boxes = el.createDiv('np-boxes');
  const box = (title) => {
    const b = boxes.createDiv('np-box');
    b.createDiv({ cls: 'np-section-title', text: title });
    return b.createDiv('np-section-body');
  };
  if (person.history && person.history.length) {
    const b = box('Contact history').createDiv('np-history');
    for (const h of person.history) {
      const r = b.createDiv({ cls: `np-history-row is-${h.kind}` });
      r.createSpan({ cls: 'np-history-date', text: npShort(h.date) });
      r.appendText(` · ${h.path === person.path ? `${h.label} (their note)` : h.label}${h.kind === 'met' ? ' (in a meeting)' : ''}`);
      if (h.path) clickable(r).addEventListener('click', (e) => open(h.path, e));
    }
  }
  const parts = await Promise.all([
    svc('peopleTasks') ? svc('peopleTasks')(person.path).catch(() => []) : null,
    svc('peopleProjects') ? svc('peopleProjects')(person.key).catch(() => []) : null,
    svc('peopleTimeOff') ? svc('peopleTimeOff')(person.key, person.name).catch(() => null) : null,
    file ? plugin.readText(file) : '',
  ]);
  if (!isCurrent()) return;
  const [tasks, projects, off, text] = parts;
  if (tasks) {
    const n = new Set(tasks.map((t) => t.file.path)).size;
    taskTile.b.setText(String(tasks.length));
    taskTile.s.setText(tasks.length ? `in ${n} note${n === 1 ? '' : 's'}` : 'none open');
  } else (taskTile.b.setText('—'), taskTile.s.setText('Tasks is off'));
  if (tasks && tasks.length) {
    const b = box('Open tasks');
    for (const t of tasks.slice(0, 12)) {
      const r = b.createDiv('np-row np-link');
      r.appendText((t.display || t.raw || '').trim());
      r.createSpan({ cls: 'np-tag', text: ` · ${t.file.basename}` });
      clickable(r).addEventListener('click', (e) => openFile(app, t.file, e, t.line));
    }
    if (tasks.length > 12) b.createDiv({ cls: 'np-more', text: `and ${tasks.length - 12} more` });
  }
  if (projects && projects.length) {
    const b = box('Projects');
    for (const p of projects) {
      const r = b.createDiv('np-row np-link');
      r.appendText(p.name);
      r.createSpan({ cls: 'np-tag', text: ` · ${p.tasks} task${p.tasks === 1 ? '' : 's'}${p.late ? ` (${p.late} late)` : ''}` });
      clickable(r).addEventListener('click', (e) => openFile(app, p.file, e));
    }
  }
  const last = peopleLastTime(text, moment().format('YYYY-MM-DD'));
  if (last) {
    const b = box('Last time');
    b.createDiv({ cls: 'np-last-heading', text: last.heading });
    for (const l of last.lines) b.createDiv({ cls: 'np-last-line', text: l });
  }
  if (person.dates.length) {
    const b = box('Coming up');
    for (const d of person.dates) b.createDiv({ cls: 'np-row', text: d.bad ? `${d.key}: ${d.date} (not a date: write YYYY-MM-DD)` : `${d.key} · ${npDateLabel(d)} · ${d.days ? npShort(d.next) : 'today'}` });
  }
  if (off && (off.runs.length || off.weekdays.length)) {
    const runs = off.runs.map((r) => (r.from === r.to ? npShort(r.from) : `${npShort(r.from)} – ${npShort(r.to)}`));
    if (off.weekdays.length) runs.push(`every ${off.weekdays.map((d) => NP_DOW[d]).join(', ')}`);
    box('Time off').createDiv({ cls: 'np-row', text: runs.join(' · ') });
  }
}
