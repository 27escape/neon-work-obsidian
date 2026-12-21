/* ---- People (2.0): one person on the People tab -----------------------------------------------------------------
 * Option C (Kevin, 15 Dec): a name line, four tiles, then boxes: history, tasks, projects on the left, and on the right a
 * larger Last time with the last two contacts (see peopleRenderPerson). */

// 2.0: property names as words beside a person's name: jobtitle → Job title, reports_to → Reports to (Kevin, 16 Dec)
const NP_PROP_WORDS = { jobtitle: 'job title', reportsto: 'reports to', startdate: 'start date', enddate: 'end date', phonenumber: 'phone number', linemanager: 'line manager', workphone: 'work phone' };
/** A property's name for people to read (pure): words split at _, -, spaces and capitals, a few run-together ones known. */
function npPropLabel(key) {
  const k = String(key || '').trim();
  const flat = k.toLowerCase().replace(/[\s_-]+/g, '');
  const words = NP_PROP_WORDS[flat] || k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').toLowerCase().trim();
  return words ? words[0].toUpperCase() + words.slice(1) : '';
}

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

/**
 * An excerpt of one contact (pure): the section under the heading with that date, up to `max` non-empty lines,
 * stopping at the next dated heading or a heading at its level or above; links as their text. With no such heading
 * (a time log), the lines that `mentions` the person. { heading, lines, more } or null.
 */
function peopleExcerpt(text, date, { max = 10, mentions = null } = {}) {
  const body = npBody(text);
  const k = body.findIndex(({ line }) => NP_HEADING.test(line) && line.includes(date));
  const out = [];
  let more = false;
  if (k < 0) {
    if (!mentions) return null;
    for (const { line } of body) if (mentions(line)) out.length < max ? out.push(npPlain(line.trim())) : (more = true);
    return out.length ? { heading: null, lines: out, more } : null;
  }
  const level = body[k].line.match(/^#+/)[0].length;
  for (let i = k + 1; i < body.length; i++) {
    const { line } = body[i];
    const h = line.match(/^(#+)\s/);
    if (h && (h[1].length <= level || NP_ISO_IN.test(line))) break;
    if (!line.trim()) continue;
    if (out.length >= max) {
      more = true;
      break;
    }
    out.push(npPlain(line.replace(/\s+$/, '')));
  }
  return { heading: npPlain(body[k].line.replace(/^#+\s*/, '').trim()), lines: out, more };
}

/** A property value as text, with [[links]] shown by their alias or name. */
/** A property's value for the name line (pure): links as their names; a list as its first three and how many more,
 * with the whole list for the tip (2.0). */
function npPropValue(v) {
  const list = (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).map((x) => npPlain(x).trim()).filter(Boolean);
  return { text: list.slice(0, 3).join(', '), more: Math.max(0, list.length - 3), all: list.join(', ') };
}
const npPlain = (v) => String(v).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (m, t, a) => (a || t.split('/').pop()).replace(/^@/, ''));

/** A history entry's icon by where it came from: a time log, a meeting, their own note, Spoke today. */
const NP_SOURCE_ICON = { log: ['clock', 'Time log'], meeting: ['users', 'Meeting'], note: ['file-text', 'Their note'], spoke: ['message-circle', 'Spoke today'] };

/** Last time's contacts (pure): the latest two from two different notes, time logs and Spoke today left out (Kevin). */
function npLastTwo(history) {
  const out = [];
  for (const h of history) if (h.path && h.source !== 'log' && !out.some((r) => r.path === h.path) && out.length < 2) out.push(h);
  return out;
}

/** "every 1 week", "every 2 weeks", "every 10 days" (pure). */
const npEveryText = (every) => (typeof every !== 'number' ? '' : every % 7 ? `every ${every} days` : `every ${every / 7} week${every === 7 ? '' : 's'}`);

/** A person's box in the grid (Kevin, 16 Dec) (pure): { status, last } as one line each. */
function peopleBoxText(person) {
  const [big, small] = npStatusTile(person.status);
  const status = person.status.state === 'never' || person.status.state === 'off' ? big : `${big} · ${small}`;
  return { status, last: person.last ? `Last spoke ${npShort(person.last)}` : 'No contact found' };
}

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
  if (person.title) head.createSpan({ cls: 'np-title', text: person.title }); // 2.0.2: the job title beside the name
  if (person.customer) head.createSpan({ cls: 'np-chip', text: npPlain(person.customer) });
  const title = String(plugin.settings.titleProp || 'jobtitle').toLowerCase();
  const props = person.props.filter(([k]) => k !== 'customer' && (!person.title || k.toLowerCase() !== title)); // not twice
  if (props.length) {
    const el = head.createSpan('np-props');
    props.forEach(([k, v], i) => {
      if (i) el.appendText(' · ');
      el.createSpan({ cls: 'np-prop-k', text: `${npPropLabel(k)} ` });
      const val = npPropValue(v);
      el.appendText(val.text);
      if (val.more) tip(el.createSpan({ cls: 'np-prop-more', text: ` +${val.more}` }), val.all);
    });
  }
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
  const from = !person.last ? '' : !person.lastFrom ? 'Spoke today' : person.lastFrom.path.split('/').pop().replace(/\.md$/, ''); // the note's name, theirs too (Kevin)
  tile('Last spoke', person.last ? npShort(person.last) : '—', from || 'no contact found');
  tile('Due', person.status.due ? npShort(person.status.due) : '—', npEveryText(person.every) || 'no contact interval set');
  const taskTile = tile('Open tasks', '…', '');
  // the boxes: contact history, open tasks, projects, coming up and time off on the left; last time, larger, on the right
  const main = el.createDiv('np-main');
  const left = main.createDiv('np-col np-col-left');
  const right = main.createDiv('np-col np-col-right');
  const box = (title, col = left) => {
    const b = col.createDiv('np-box');
    b.createDiv({ cls: 'np-section-title', text: title });
    return b.createDiv('np-section-body');
  };
  if (person.history && person.history.length) {
    const b = box('Contact history').createDiv('np-history');
    for (const h of person.history) {
      const r = b.createDiv({ cls: `np-history-row is-${h.kind}` });
      const [ic, what] = NP_SOURCE_ICON[h.source] || NP_SOURCE_ICON.note;
      tip(icon(r, ic, 'np-history-icon'), what);
      r.createSpan({ cls: 'np-history-date', text: npShort(h.date) });
      const own = h.path === person.path ? `${person.path.split('/').pop().replace(/\.md$/, '')} · ${h.label}` : h.label; // their note by its name (Kevin)
      r.appendText(` · ${own}${h.kind === 'met' ? ' (in a meeting)' : ''}`);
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
  // Last time: the last two contacts in notes (Kevin, 15 Dec), each its section's first ten lines
  const recent = npLastTwo(person.history || []);
  const base = person.path.split('/').pop().replace(/\.md$/, '').toLowerCase();
  const mentions = (line) => peopleLinksIn(line).some((t) => t.split('/').pop().toLowerCase() === base);
  const excerpts = [];
  for (const h of recent) {
    const f = app.vault.getAbstractFileByPath(h.path);
    if (!(f instanceof TFile)) continue;
    const ex = peopleExcerpt(f.path === person.path ? text : await plugin.readText(f), h.date, { max: 10, mentions });
    if (ex) excerpts.push({ h, f, ex });
  }
  if (!isCurrent()) return;
  if (excerpts.length) {
    const b = box('Last time', right);
    for (const { h, f, ex } of excerpts) {
      const part = b.createDiv('np-excerpt');
      const t = part.createDiv({ cls: 'np-excerpt-title np-link' });
      t.createSpan({ cls: 'np-history-date', text: npShort(h.date) });
      t.appendText(` · ${f.basename}${h.kind === 'met' ? ' (in a meeting)' : ''}`);
      clickable(t).addEventListener('click', (e) => openFile(app, f, e));
      if (ex.heading) part.createDiv({ cls: 'np-last-heading', text: ex.heading });
      for (const l of ex.lines) part.createDiv({ cls: 'np-last-line', text: l });
      if (ex.more) part.createDiv({ cls: 'np-more', text: '…' });
    }
  } else {
    const last = peopleLastTime(text, moment().format('YYYY-MM-DD'));
    if (last) {
      const b = box('Last time', right);
      b.createDiv({ cls: 'np-last-heading', text: last.heading });
      for (const l of last.lines) b.createDiv({ cls: 'np-last-line', text: l });
    }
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
