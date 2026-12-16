/* ---- This week (1.8): the week at a glance, without a note ---------------------------------------------------------
 * Replaces the weekly review note, whose many links tangled the graph. The view (week-view.js) shows a week: the week
 * in numbers, what was finished (tasks ticked, projects closed), time by customer, and notes created and edited. It
 * writes nothing; Save as note keeps a copy in the review folder with plain names instead of links, so it doesn't feed
 * the graph. Pure helpers here (tested). */

const WEEK_BACK = 5; // Tasks keeps ticked tasks for 42 days, so five weeks back are complete

/** When a note was made (ms): its created property (YYYY-MM-DD, with a time if given) when it holds a date, else the
 * file's ctime, which a sync or a tool rewriting the file can reset (2.0, Kevin 16 Dec). */
function weekCreated(fm, ctime) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String((fm && fm.created) || '').trim());
  if (!m) return ctime;
  const [y, mo, d, h, mi, s] = m.slice(1).map((x) => parseInt(x || '0', 10));
  const t = new Date(y, mo - 1, d, h, mi, s);
  return t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === d ? t.getTime() : ctime;
}

/** Minutes as "12h 30m", "45m", "0m". */
function weekMin(min) {
  const m = Math.max(0, Math.round(min || 0));
  const h = Math.floor(m / 60);
  return h ? `${h}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`;
}

/** Text with links and tags made plain: [[a/b|c]] → c, [[a/b]] → b, [x](y) → x, #tag → (gone). */
function weekPlain(text) {
  return String(text || '')
    .replace(/!?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, t, a) => (a || t.split('#')[0].split('/').pop()).trim())
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(^|\s)#[^\s#]+/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Finished items grouped by day, newest day first: [{ day: 'YYYY-MM-DD', items }] (items: { t, kind, text, src }). */
function weekDays(items) {
  const by = new Map();
  for (const x of items.slice().sort((a, b) => b.t - a.t)) {
    const d = new Date(x.t);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (!by.has(key)) by.set(key, []);
    by.get(key).push(x);
  }
  return [...by].map(([day, list]) => ({ day, items: list }));
}

/**
 * The saved copy (pure). d: { id ('2026-W49'), title ('30 Nov – 6 Dec 2026'), line, days: [{ label, items }],
 * time: { total, rows: [{ label, min }] } | null, created: [{ name, folder }], edited: [...], editedNote }.
 * Plain names only: no [[links]], so the note stays out of the graph's tangle.
 */
function weekMarkdown(d) {
  const out = ['---', `week: ${d.id}`, '---', `# Week ${d.id.split('-W')[1]} · ${d.title}`, '', `> ${d.line}`, ''];
  out.push('## Done', '');
  if (!d.days.length) out.push('Nothing finished.', '');
  for (const g of d.days) {
    out.push(`### ${g.label}`, '');
    for (const x of g.items) out.push(`- ${x.kind === 'ticket' ? 'Project: ' : ''}${weekPlain(x.text)}${x.src ? ` (${weekPlain(x.src)})` : ''}`);
    out.push('');
  }
  if (d.time) {
    out.push(`## Time · ${weekMin(d.time.total)}`, '');
    for (const r of d.time.rows) out.push(`- ${r.label}: ${weekMin(r.min)}`);
    if (!d.time.rows.length) out.push('No time recorded.');
    out.push('');
  }
  const notes = (title, list) => {
    out.push(`## ${title} (${list.length})`, '');
    for (const n of list) out.push(`- ${n.name}${n.folder ? ` · ${n.folder}` : ''}`);
    if (!list.length) out.push('None.');
    out.push('');
  };
  notes('New notes', d.created);
  notes(d.editedNote || 'Edited notes', d.edited);
  return out.join('\n').replace(/\n+$/, '\n');
}
