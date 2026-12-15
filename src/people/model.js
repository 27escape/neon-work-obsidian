/* ---- People (1.16): intervals, names, dates and status (pure) ----------------------------------------------------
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

/** A person's name: the title property, else the file name; without a leading @. */
const peopleName = (basename, fm) => String((fm && typeof fm.title === 'string' && fm.title.trim()) || basename).replace(/^@\s*/, '');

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
