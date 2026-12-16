/* ---- People (2.0): intervals, names, dates and status (pure) ----------------------------------------------------
 * Dates are 'YYYY-MM-DD' strings; day arithmetic in UTC so no time zone moves a day. */

const NP_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const npDay = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const npIso = (t) => new Date(t).toISOString().slice(0, 10);
/** Whole days from a to b (b later: positive). */
const npDiff = (a, b) => Math.round((npDay(b) - npDay(a)) / 86400000);
const npAdd = (s, n) => npIso(npDay(s) + n * 86400000);

/** A contact interval in days: 10d, 2w, 3m (30 days a month); 'never'; null when empty or not understood. */
function peopleEvery(text) {
  const s = String(text == null ? '' : text).trim().toLowerCase();
  if (s === 'never') return 'never';
  const m = s.match(/^(\d+)\s*([dwm])$/);
  return m ? +m[1] * { d: 1, w: 7, m: 30 }[m[2]] : null;
}

/** A person's name: the file name without a leading @ (Kevin, 15 Dec: the title property can hold other things). */
const peopleName = (basename) => String(basename).replace(/^@\s*/, '');

/** The date properties setting: "birthday: yearly, leaving: once" → [{ key, yearly }]. */
const peopleDateDefs = (text) =>
  String(text || '')
    .split(',')
    .map((x) => x.split(':').map((y) => y.trim()))
    .filter(([k]) => k)
    .map(([key, kind]) => ({ key, yearly: !/^(once|one-off|oneoff)$/i.test(kind || 'yearly') }));

/** A yearly date's day in a given year: 29 Feb is 28 Feb in a year without it. */
function npInYear(date, y) {
  let md = date.slice(5);
  if (md === '02-29' && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0))) md = '02-28';
  return `${y}-${md}`;
}

/**
 * Dates coming up within `notice` days (today included), nearest first: [{ key, date, next, days, years, yearly }];
 * values that aren't a full YYYY-MM-DD come back as { key, date, bad: true } (shown as "not a date"), at the end.
 */
function peopleDates(fm, defs, today, notice) {
  const out = [];
  const bad = [];
  for (const { key, yearly } of defs) {
    let v = fm && fm[key];
    if (v == null || v === '') continue;
    if (v instanceof Date) v = npIso(v.getTime());
    v = String(v).trim();
    if (!NP_DATE_RE.test(v)) {
      bad.push({ key, date: v, bad: true });
      continue;
    }
    let next = v;
    if (yearly) {
      const y = +today.slice(0, 4);
      next = npInYear(v, y);
      if (next < today) next = npInYear(v, y + 1);
    }
    const days = npDiff(today, next);
    if (days < 0 || days > notice) continue;
    out.push({ key, date: v, next, days, years: yearly ? +next.slice(0, 4) - +v.slice(0, 4) : 0, yearly });
  }
  return [...out.sort((a, b) => a.days - b.days), ...bad];
}

/**
 * Contact status: off (not followed), never (followed, no contact found), overdue (days past due), soon (within
 * NP_SOON days of due), ok. every: days, 'never' or null.
 */
function peopleStatus(last, every, today) {
  if (!every || every === 'never') return { state: 'off', due: null, days: 0 };
  if (!last) return { state: 'never', due: null, days: 0 };
  const due = npAdd(last, every);
  const left = npDiff(today, due);
  if (left < 0) return { state: 'overdue', due, days: -left };
  return { state: left <= NP_SOON ? 'soon' : 'ok', due, days: left };
}

/* ---- 2.0: the properties shown on a person: a list in the settings, picked from the people's own (Kevin, 16 Dec) ---- */
const NP_SHOW_MAX = 5; // more wraps on a normal monitor
const NP_NOT_SHOWN = new Set(['tags', 'tag', 'aliases', 'alias', 'cssclasses', 'cssclass', 'title']);
/** The showProps text as a list of names, five at most (pure). */
function npShowList(text) {
  return String(text || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, NP_SHOW_MAX);
}
/** The properties people's notes use, most used first then by name, with customer always offered (pure). own: the
 * plugin's own properties (interval, last contact), not offered. */
function npKnownProps(fms, own = []) {
  const skip = new Set([...NP_NOT_SHOWN, ...own.map((x) => String(x || '').toLowerCase())]);
  const count = new Map([['customer', 0]]);
  for (const fm of fms) for (const k of Object.keys(fm || {})) if (!skip.has(k.toLowerCase())) count.set(k, (count.get(k) || 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);
}
