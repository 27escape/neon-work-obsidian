/* ---- Capture shortcuts (1.7) ---------------------------------------------------------------------------------------
 * Typed in Quick capture, the Todo card and "Add a task to Todo":
 *   /todo /inbox /project /time /pin   at the start: where it goes (Quick capture only)
 *   due:fri  start:tomorrow            a date: today, tomorrow, a weekday (the next one), +3d, +2w, next-week,
 *                                      eom (end of the month), 2026-12-04, 4/12, 4/12/2027, 4dec
 *   @Sam                               an owner: the person note @Sam… if there is one, else the plain name
 * Only the box's own text is read: Obsidian's editor slash commands are untouched. Pure functions; the note
 * lookups (capturePeople) are the only part that reads the vault. */

const CAPTURE_ALIASES = { task: ['todo', 'task', 'tasks'], inbox: ['inbox', 'note'], ticket: ['project', 'proj'], time: ['time', 'log'], pin: ['pin'] };
const CAPTURE_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const CAPTURE_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function captureYmd(d) {
  return d.toISOString().slice(0, 10);
}
function captureDay(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function captureAdd(ymd, n) {
  const d = captureDay(ymd);
  d.setUTCDate(d.getUTCDate() + n);
  return captureYmd(d);
}
function captureValid(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? captureYmd(t) : null;
}
/** A date word to YYYY-MM-DD, from today (YYYY-MM-DD); null when it isn't one. Days and months without a year
 *  are the next ones to come (4/12 in late December is next year's). */
function captureDate(word, today) {
  const w = String(word || '').trim().toLowerCase();
  if (!w || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  if (w === 'today' || w === 'tod') return today;
  if (w === 'tomorrow' || w === 'tom' || w === 'tmr') return captureAdd(today, 1);
  if (w === 'yesterday') return captureAdd(today, -1);
  const dow = captureDay(today).getUTCDay();
  const day = w.length >= 3 ? CAPTURE_DAYS.findIndex((x) => x.startsWith(w)) : -1; // fri, thurs, saturday
  if (day >= 0) return captureAdd(today, ((day - dow + 7) % 7) || 7); // the next one, never today
  if (w === 'next-week' || w === 'nw') return captureAdd(today, ((1 - dow + 7) % 7) || 7); // next Monday
  if (w === 'eow') return captureAdd(today, (5 - dow + 7) % 7); // this Friday (today on a Friday)
  if (w === 'eom') {
    const d = captureDay(today);
    return captureYmd(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
  }
  let m = /^\+?(\d{1,3})([dw])$/.exec(w);
  if (m) return captureAdd(today, Number(m[1]) * (m[2] === 'w' ? 7 : 1));
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(w);
  if (m) return captureValid(+m[1], +m[2], +m[3]);
  const [ty] = today.split('-').map(Number);
  const dayMonth = (d, mo, y) => {
    if (y) return captureValid(y < 100 ? 2000 + y : y, mo, d);
    const v = captureValid(ty, mo, d);
    return v && v < today ? captureValid(ty + 1, mo, d) : v;
  };
  m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(w); // British: day first
  if (m) return dayMonth(+m[1], +m[2], m[3] && +m[3]);
  m = /^(\d{1,2})-?([a-z]{3})[a-z]*(?:-?(\d{4}))?$/.exec(w); // 4dec, 4-december-2027
  if (m && CAPTURE_MONTHS.includes(m[2])) return dayMonth(+m[1], CAPTURE_MONTHS.indexOf(m[2]) + 1, m[3] && +m[3]);
  return null;
}

/** "/proj Website refresh" → { id: 'ticket', rest: 'Website refresh' } when a target matches; else { id: null }.
 *  targets: [{ id, short, label }]; matches the aliases above, the target's id, short name or first word of its label. */
function captureTarget(text, targets) {
  const m = /^\s*\/([a-z]+)(?:\s+|$)/i.exec(String(text || ''));
  if (!m) return { id: null, rest: text, word: '' };
  const w = m[1].toLowerCase();
  const names = (t) => [t.id, t.short, String(t.label || '').split(/\s+/)[0], ...(CAPTURE_ALIASES[t.id] || [])].filter(Boolean).map((x) => String(x).toLowerCase());
  const hit = targets.find((t) => names(t).includes(w)) || (w.length >= 2 ? targets.find((t) => names(t).some((n) => n.startsWith(w))) : null);
  return hit ? { id: hit.id, rest: String(text).slice(m[0].length), word: w } : { id: null, rest: text, word: w };
}

/** One person for "@sam": people are [{ base: '@Sam Taylor', name: 'Sam Taylor', aliases: [] }]. A full name or
 *  alias (with _ or - for spaces), else the only person whose name starts with it; null when none or several. */
function capturePerson(word, people) {
  const w = String(word || '').replace(/[_-]+/g, ' ').trim().toLowerCase();
  if (!w) return null;
  const full = people.find((p) => p.name.toLowerCase() === w || (p.aliases || []).some((a) => String(a).replace(/^@/, '').toLowerCase() === w));
  if (full) return full;
  const starts = people.filter((p) => p.name.toLowerCase().startsWith(w) || (p.aliases || []).some((a) => String(a).replace(/^@/, '').toLowerCase().startsWith(w)));
  return starts.length === 1 ? starts[0] : null;
}

/** Split the shortcuts out of the text: { text, due, start, owners: [{ name, base|null }], bad: [words not understood] }.
 *  @name at the end is taken out; in the middle of the sentence the name stays, without its @ ("Ring Sam about…"). */
function captureParse(text, { today, people = [] } = {}) {
  const out = { text: '', due: null, start: null, owners: [], bad: [] };
  // inline code, links and web addresses are left alone: they're swapped out first and put back at the end
  const kept = [];
  let s = String(text || '').replace(/`[^`]*`|\[\[[^\]]*\]\]|\[[^\]]*\]\([^)]*\)|https?:\/\/\S+/g, (m) => `\u0000${kept.push(m) - 1}\u0000`);
  s = s.replace(/(^|\s)(due|start):(\S+)/gi, (all, sp, key, word) => {
    const d = captureDate(word, today);
    if (!d) {
      out.bad.push(`${key}:${word}`);
      return all;
    }
    out[key.toLowerCase()] = d;
    return sp;
  });
  s = s.replace(/(^|\s)@([\p{L}\p{N}][\p{L}\p{N}_.-]*)/gu, (all, sp, word, at, whole) => {
    word = word.replace(/[.]+$/, '');
    const p = capturePerson(word, people);
    out.owners.push(p ? { name: p.name, base: p.base } : { name: word.replace(/_/g, ' '), base: null });
    const trailing = /^[.]*(\s+@\S+)*\s*$/u.test(whole.slice(at + all.length));
    return trailing ? sp : sp + word.replace(/_/g, ' ');
  });
  out.text = s.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[+i]).replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/gm, '').trim();
  return out;
}

/** The task text the Tasks plugin reads: Call Sam [owner:: [[@Sam Taylor]]] 🛫 2026-12-01 📅 2026-12-04. */
function captureTaskText(p) {
  let s = p.text;
  if (p.owners.length) s += ` [owner:: ${p.owners.map((o) => (o.base ? `[[${o.base}]]` : o.name)).join(', ')}]`;
  if (p.start && !/🛫/u.test(s)) s += ` 🛫 ${p.start}`;
  if (p.due && !/📅/u.test(s)) s += ` 📅 ${p.due}`;
  return s;
}

/** "Fri 4 Dec" for the preview. */
function captureShowDate(ymd) {
  const d = captureDay(ymd);
  return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]}`;
}

/** The people notes: files named @Name, with their aliases. */
function capturePeople(app) {
  const out = [];
  for (const f of app.vault.getMarkdownFiles()) {
    if (!f.basename.startsWith('@')) continue;
    const fm = (app.metadataCache.getFileCache(f) || {}).frontmatter || {};
    const al = fm.aliases || fm.alias || [];
    out.push({ base: f.basename, name: f.basename.slice(1).trim(), aliases: (Array.isArray(al) ? al : [al]).filter((x) => typeof x === 'string') });
  }
  return out;
}

/** Task text from what was typed, for the Todo note: the shortcuts turned into the Tasks plugin's fields. */
function captureTaskFrom(app, typed) {
  return captureTaskText(captureParse(typed, { today: moment().format('YYYY-MM-DD'), people: capturePeople(app) }));
}
