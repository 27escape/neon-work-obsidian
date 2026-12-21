/* ---- People (2.0): every source joined into each person (peopleBuild, pure), and reading them from the vault ----
 * People are notes with the person tag (in the folders setting, if any). Last contact is the latest of: dated headings
 * in their own note (ownHeadings), links in the contact folders' notes (contact.js) and the last_contact property.
 * Notes are read once and kept until they change (by path and modified time). */

const NP_ORDER = { overdue: 0, never: 1, soon: 2, ok: 3, off: 4 };
const npKey = (name) => String(name || '').replace(/^@/, '').trim().toLowerCase();
/** Planning's "me" (a name, or a link as its setting suggests: [[@Your Name]]) as a key. */
const npMeKey = (me) => npKey(String(me || '').trim().replace(/^\[\[([^\]|#]+)(?:[^\]]*)\]\]$/, '$1').split('/').pop());
const npDateOf = (v) => {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const m = String(v == null ? '' : v).match(/^\s*(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
};
/** A customer as the other cards show it: its folder's name (contoso → Contoso), else as written. */
const npCustomer = (v) => {
  const t = npText(v).trim();
  return (typeof CAT_LABEL === 'object' && CAT_LABEL[t.toLowerCase()]) || t;
};
/** How many contacts a person's history keeps. */
const NP_HISTORY = 8;
/** A dated heading as a history label: its text without the #s and the date ("## 121 2026-11-10 Tue" → "121 Tue"). */
const npHeadingLabel = (line, date) => String(line || '').replace(/^#+\s*/, '').replace(date, '').replace(/\s+/g, ' ').trim() || 'dated heading';
/** Newest first; one entry per date and note (speaking to them wins); at most NP_HISTORY (pure). */
function npHistory(list) {
  const seen = new Map();
  for (const e of list) {
    const k = `${e.date}|${e.path}`;
    const was = seen.get(k);
    if (!was || (was.kind === 'met' && e.kind === 'spoke')) seen.set(k, e);
  }
  return [...seen.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, NP_HISTORY);
}
const npText = (v) => (Array.isArray(v) ? v.map(String).join(', ') : v == null ? '' : String(v));

/**
 * Plain attendee names → a person's path: full name, file name without @, aliases, and a first name only one person
 * has (two Alexes: "alex" names neither). Pure.
 */
function npNameIndex(people) {
  const out = new Map();
  const clash = new Set();
  const put = (k, path, weak) => {
    k = String(k || '').replace(/^@/, '').trim().toLowerCase();
    if (!k) return;
    if (weak) {
      if (out.has(k) && out.get(k) !== path) clash.add(k);
      else if (!out.has(k)) out.set(k, path);
    } else out.set(k, path);
  };
  const firsts = new Map();
  for (const p of people) {
    const first = peopleName(p.basename).split(/\s+/)[0].toLowerCase();
    firsts.set(first, firsts.has(first) ? null : p.path);
  }
  for (const [k, path] of firsts) if (path) put(k, path, true);
  for (const p of people) {
    const al = p.fm && p.fm.aliases;
    for (const a of Array.isArray(al) ? al : al ? [al] : []) put(a, p.path, true);
  }
  for (const k of clash) out.delete(k);
  for (const p of people) (put(peopleName(p.basename), p.path), put(p.basename, p.path));
  return out;
}

/**
 * people: [{ path, basename, fm, text }]; notes: [{ path, basename, fm, text, rule }] (the contact folders' notes);
 * resolve(target, fromPath) → a person's path or null (default: the last part of the link names the file).
 * Returns [{ path, name, key, customer, props, every, last, lastFrom, met, history, status, dates }], overdue first (longest
 * first), then never, due soon, ok and not followed.
 */
function peopleBuild({ people, notes, settings, today, me, resolve }) {
  const s = settings;
  const byBase = new Map(people.map((p) => [p.basename.toLowerCase(), p.path]));
  const byLink = resolve || ((target) => byBase.get(String(target).split('/').pop().toLowerCase()) || null);
  const byName = npNameIndex(people);
  const find = (target, from) => (String(target).startsWith('name:') ? byName.get(target.slice(5)) || null : byLink(target, from));
  const fromNotes = new Map(); // person path → { date, path }: speaking to them
  const inMeetings = new Map(); // person path → { date, path }: in a larger meeting with them
  const histories = new Map(); // person path → [{ date, kind, path, label }]
  const hist = (path, e) => (histories.has(path) ? histories.get(path) : histories.set(path, []).get(path)).push(e);
  const keep = (map, path, date, from) => {
    const was = map.get(path);
    if (!was || was.date < date) map.set(path, { date, path: from });
  };
  for (const n of notes) {
    const both = peopleNoteContactsBoth(n.text, n.fm || {}, { rule: n.rule, attendeesProp: s.attendeesProp, fileName: n.basename, today, groupSize: +s.groupSize || 4 });
    for (const [target, date] of both.spoke) {
      const path = find(target, n.path);
      if (path) keep(fromNotes, path, date, n.path);
    }
    for (const [target, date] of both.met) {
      const path = find(target, n.path);
      if (path) keep(inMeetings, path, date, n.path);
    }
    for (const e of both.events) {
      const path = find(e.target, n.path);
      if (path) hist(path, { date: e.date, kind: e.kind, path: n.path, label: n.rule === 'all' ? 'Time log' : n.basename, source: n.rule === 'all' ? 'log' : 'meeting' }); // 'all' folders are time logs (Kevin: say so, not the date again)
    }
  }
  const defs = peopleDateDefs(s.dateProps);
  const shown = npShowList(s.showProps); // 2.0: five at most
  const def = peopleEvery(s.every);
  const meKey = npMeKey(me);
  const out = people.map((p) => {
    const fm = p.fm || {};
    const name = peopleName(p.basename, fm);
    const key = npKey(name);
    const cands = [];
    if (s.ownHeadings) {
      const d = peopleOwnLast(p.text, today);
      if (d) cands.push({ date: d, path: p.path });
    }
    const n = fromNotes.get(p.path);
    if (n) cands.push(n);
    const own = s.ownHeadings ? peopleHeadingDates(p.text) : [];
    const textLines = String(p.text || '').replace(/\r/g, '').split('\n');
    const history = [...(histories.get(p.path) || [])];
    for (const h of own) if (h.date <= today) history.push({ date: h.date, kind: 'spoke', path: p.path, label: npHeadingLabel(textLines[h.line], h.date), source: 'note' });
    const prop = npDateOf(fm[s.lastProp]);
    if (prop && prop <= today) history.push({ date: prop, kind: 'spoke', path: null, label: 'Spoke today', source: 'spoke' });
    if (prop && prop <= today) cands.push({ date: prop, path: null });
    const best = cands.reduce((a, c) => (!a || c.date > a.date ? c : a), null);
    const ownEvery = peopleEvery(fm[s.everyProp]);
    const every = meKey && (key === meKey || npKey(p.basename) === meKey) ? null : ownEvery || def;
    return {
      path: p.path,
      name,
      key,
      customer: npCustomer(fm.customer),
      title: npText(fm[s.titleProp || 'jobtitle']).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (m, t, a) => (a || t.split('/').pop()).replace(/^@/, '')).trim(), // 2.0.2
      // empty ones (null, '', []) left out; 2.0: a list stays a list, for the page to shorten (npPropValue)
      props: shown.map((k) => [k, k === 'customer' ? npCustomer(fm[k]) : Array.isArray(fm[k]) ? fm[k].map(String).filter((x) => x.trim()) : npText(fm[k]).trim()]).filter(([, v]) => v && v.length),
      every,
      last: best ? best.date : null,
      lastFrom: best && best.path ? { path: best.path } : null,
      met: inMeetings.get(p.path) || null, // the latest larger meeting with them (shown, never counted as contact)
      history: npHistory(history), // newest first, at most NP_HISTORY
      status: peopleStatus(best ? best.date : null, every, today),
      dates: peopleDates(fm, defs, today, +s.notice || 14),
    };
  });
  return out.sort((a, b) => NP_ORDER[a.status.state] - NP_ORDER[b.status.state] || (a.status.state === 'overdue' ? b.status.days - a.status.days : a.status.days - b.status.days) || a.name.localeCompare(b.name));
}
