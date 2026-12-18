/* ---- People (2.0): last contact from note text (pure) ------------------------------------------------------------
 * Three sources (design: docs/superpowers/specs/2026-12-15-people-design.md, "Last contact"):
 *   - dated headings in the person's own note (## 2026-11-19 Thu quick call);
 *   - contact folders, each with a rule: 'all' (every link counts, at the dated heading above it, else the date in the
 *     file name) or 'attendees' (links in the attendees property, at the file name's date or the date property; and
 *     links on a dated heading's own line);
 *   - the last_contact property (collect.js).
 * A list of more than groupSize attendees is being in a meeting, not speaking to them (contact: overrides).
 * Dates after today never count; links inside code fences and embeds (![[…]]) don't count. */

const NP_ISO_IN = /(\d{4}-\d{2}-\d{2})/;
const NP_HEADING = /^#{1,6}\s/;

/** Body lines with their index, front matter and code fences left out: [{ i, line }]. */
function npBody(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  let start = 0;
  if (lines[0] === '---') {
    const end = lines.indexOf('---', 1);
    if (end > 0) start = end + 1;
  }
  const out = [];
  let fence = false;
  for (let i = start; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) {
      fence = !fence;
      continue;
    }
    if (!fence) out.push({ i, line: lines[i] });
  }
  return out;
}

/** Headings with a date in them: [{ line, date }]. */
const peopleHeadingDates = (text) =>
  npBody(text)
    .filter(({ line }) => NP_HEADING.test(line) && NP_ISO_IN.test(line))
    .map(({ i, line }) => ({ line: i, date: line.match(NP_ISO_IN)[1] }));

/** The latest dated heading on or before today, or null. */
function peopleOwnLast(text, today) {
  let best = null;
  for (const { date } of peopleHeadingDates(text)) if (date <= today && (!best || date > best)) best = date;
  return best;
}

/** Wiki-link targets in a line, without alias, heading or .md; embeds left out. */
/** A line the Time section writes for time spent in a note (pure): "- Worked on [[note]] (4m)" or a log table row
 * marked auto. Time in a person's own note is working on it, not speaking to them (2.0, Kevin 18 Dec). */
const NP_AUTO_TIME = /^\s*[-*]\s+Worked on \[\[[^\]]+\]\]\s*\(\s*\d|\|\s*auto\s*\|\s*$/i;

function peopleLinksIn(line) {
  const out = [];
  const re = /(!?)\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g;
  let m;
  while ((m = re.exec(String(line || '')))) if (!m[1]) out.push(m[2].trim().replace(/\\$/, '').trim().replace(/\.md$/i, '')); // a table escapes the alias bar: [[x\|y]]
  return out;
}

/**
 * Who an attendees value names: links as their targets, plain names as "name:<lower case>" (matched to people by
 * name, alias or a first name only one person has: collect.js). Comma separated; a list property too.
 */
const npAttendees = (v) =>
  (Array.isArray(v) ? v : v == null ? [] : [v])
    .flatMap((x) => String(x).split(','))
    .map((x) => x.trim())
    .filter(Boolean)
    .flatMap((x) => (x.includes('[[') ? peopleLinksIn(x) : [`name:${x.replace(/^@/, '').trim().toLowerCase()}`]));

/** An attendees line in the body (attendees: …, attendees:: …, - attendees: …): its value, or null. */
function npAttendeesLine(line, prop) {
  const p = String(prop || 'attendees').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = line.match(new RegExp(`^\\s*(?:[-*+]\\s+)?${p}\\s*::?\\s*(.*)$`, 'i'));
  return m ? m[1] : null;
}

/** How a note or section asks to be counted: contact: direct | group | none (else null). */
const npOver = (v) => {
  const t = String(v == null ? '' : v).trim().toLowerCase();
  return t === 'direct' || t === 'group' || t === 'none' ? t : null;
};
const NP_CONTACT_LINE = /^\s*(?:[-*+]\s+)?contact\s*::?\s*(direct|group|none)\s*$/i;

/**
 * Contacts in one contact-folder note, two kinds: { spoke: Map target → date, met: Map target → date } (latest date on
 * or before today each), and events: every contact, for a person's history. A list of attendees (a section's attendees line, a dated heading's own links, the attendees
 * property) is speaking to them when it has at most groupSize people, else being in a meeting with them; a time log's
 * links (rule 'all') are speaking to them. contact: direct | group | none, on the note or as a line in a dated
 * section, overrides that. See the file header for where the date comes from.
 */
function peopleNoteContactsBoth(text, fm, { rule, attendeesProp, fileName, today, groupSize = 4 }) {
  const spoke = new Map();
  const met = new Map();
  const events = []; // every contact, for the history: { target, date, kind: 'spoke' | 'met' }
  const add = (map, target, date) => {
    if (!date || date > today) return;
    events.push({ target, date, kind: map === spoke ? 'spoke' : 'met' });
    if (!map.has(target) || map.get(target) < date) map.set(target, date);
  };
  const noteOver = npOver(fm && fm.contact);
  const nameDate = (String(fileName || '').match(NP_ISO_IN) || [])[1] || null;
  const count = (targets, date, over, isList) => {
    const o = over || noteOver;
    if (o === 'none') return;
    const direct = o ? o === 'direct' : !isList || targets.length <= groupSize;
    for (const t of targets) add(direct ? spoke : met, t, date);
  };
  let sec = null;
  const flush = () => {
    if (!sec) return;
    for (const u of sec.units) count(u.targets, sec.date || nameDate, sec.over, true);
    if (sec.links.length) count(sec.links, sec.date || nameDate, sec.over, false);
  };
  sec = { date: null, over: null, units: [], links: [] };
  for (const { line } of npBody(text)) {
    if (NP_HEADING.test(line)) {
      flush();
      const date = (line.match(NP_ISO_IN) || [])[1] || null;
      sec = { date, over: null, units: [], links: [] };
      const own = peopleLinksIn(line);
      if (date && own.length && rule === 'attendees') sec.units.push({ targets: own });
      else if (rule !== 'attendees') sec.links.push(...own);
      continue;
    }
    const c = line.match(NP_CONTACT_LINE);
    if (c) {
      sec.over = c[1].toLowerCase();
      continue;
    }
    const att = npAttendeesLine(line, attendeesProp);
    if (att != null) {
      sec.units.push({ targets: npAttendees(att) }); // a section's own attendees line (any rule)
      continue;
    }
    if (rule !== 'attendees' && !NP_AUTO_TIME.test(line)) sec.links.push(...peopleLinksIn(line)); // 2.0: not the Time section's own lines
  }
  flush();
  if (fm) {
    let d = nameDate;
    if (!d && fm.date) d = (String(fm.date instanceof Date ? fm.date.toISOString() : fm.date).match(NP_ISO_IN) || [])[1] || null;
    const targets = npAttendees(fm[attendeesProp]);
    if (targets.length) count(targets, d, null, true);
  }
  return { spoke, met, events };
}

/** Speaking-to contacts only: Map target → date (peopleNoteContactsBoth). */
const peopleNoteContacts = (text, fm, opts) => peopleNoteContactsBoth(text, fm, opts).spoke;
