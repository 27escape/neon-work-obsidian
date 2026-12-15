/* ---- People (1.16): last contact from note text (pure) ------------------------------------------------------------
 * Three sources (design: docs/superpowers/specs/2026-12-15-people-design.md, "Last contact"):
 *   - dated headings in the person's own note (## 2026-11-19 Thu quick call);
 *   - contact folders, each with a rule: 'all' (every link counts, at the dated heading above it, else the date in the
 *     file name) or 'attendees' (links in the attendees property, at the file name's date or the date property; and
 *     links on a dated heading's own line);
 *   - the last_contact property (collect.js).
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

/** Contacts in one contact-folder note: Map target → latest date (on or before today). See the header. */
function peopleNoteContacts(text, fm, { rule, attendeesProp, fileName, today }) {
  const out = new Map();
  const add = (target, date) => {
    if (!date || date > today) return;
    if (!out.has(target) || out.get(target) < date) out.set(target, date);
  };
  const nameDate = (String(fileName || '').match(NP_ISO_IN) || [])[1] || null;
  let heading = null; // the date of the nearest dated heading above
  for (const { line } of npBody(text)) {
    const isHeading = NP_HEADING.test(line);
    if (isHeading) heading = (line.match(NP_ISO_IN) || [])[1] || null;
    const att = isHeading ? null : npAttendeesLine(line, attendeesProp);
    if (att != null) {
      for (const t of npAttendees(att)) add(t, heading || nameDate); // a section's own attendees line (any rule)
      continue;
    }
    if (rule === 'attendees') {
      if (isHeading && heading) for (const t of peopleLinksIn(line)) add(t, heading);
    } else for (const t of peopleLinksIn(line)) add(t, heading || nameDate);
  }
  if (rule === 'attendees' && fm) {
    let d = nameDate;
    if (!d && fm.date) d = (String(fm.date instanceof Date ? fm.date.toISOString() : fm.date).match(NP_ISO_IN) || [])[1] || null;
    for (const t of npAttendees(fm[attendeesProp])) add(t, d);
  }
  return out;
}
