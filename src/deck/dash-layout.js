/* ---- The dashboard's layout ---------------------------------------------------------------------------------------
 * 1.8: rows. The dashboard is a stack of rows; each row has 2, 3 or 4 columns and its own height, and holds cards side
 * by side, each one or more columns wide (the last card shown in a row stretches to fill it). A row's height is either
 * dragged (h, in pixels, at least its minimum) or a share of the window (w). Drawn on one CSS grid of 12 narrow columns
 * (12 divides by 2, 3 and 4): a card in a 3-column row is 4 of them wide. Saved in the Dashboard's settings as dashRows,
 * with dashHidden (the cards hidden). All pure (tested); Edit layout is in dash-edit.js.
 *
 * Before 1.8 (1.6, 1.7) the layout was a 4 × 4 grid of named areas (dashLayout); the helpers below that read it are
 * kept to turn a saved grid into rows (dashFromGrid). */

/** The 1.6–1.7 standard grid: Inbox, Tasks, Todo and Projects on top; the status cards (Stats, Activity) and Research at the bottom. */
const DASH_LAYOUT = [
  ['inbox', 'tasks', 'global', 'tickets'],
  ['inbox', 'tasks', 'global', 'tickets'],
  ['recent', 'activity', 'activity', 'time'],
  ['claude', 'pulse', 'research', 'time'],
];
const DASH_CARDS = { inbox: 'Inbox', tasks: 'Tasks', global: 'Todo', tickets: 'Projects', recent: 'Recently done', activity: 'Activity', time: 'Time today', claude: 'Claude or Areas', pulse: 'Stats', research: 'Research' };

/** The cells of a name in a grid: { top, left, bottom, right } (inclusive), or null (pure). */
function dashRect(grid, name) {
  let r = null;
  grid.forEach((row, y) =>
    row.forEach((n, x) => {
      if (n !== name) return;
      if (!r) r = { top: y, left: x, bottom: y, right: x };
      r.top = Math.min(r.top, y);
      r.left = Math.min(r.left, x);
      r.bottom = Math.max(r.bottom, y);
      r.right = Math.max(r.right, x);
    }),
  );
  return r;
}
/** Is a grid usable: 4 × 4, every card once and a rectangle? (pure) */
function dashLayoutValid(grid) {
  if (!Array.isArray(grid) || grid.length !== 4 || grid.some((r) => !Array.isArray(r) || r.length !== 4)) return false;
  const names = new Set(grid.flat());
  if (names.size !== Object.keys(DASH_CARDS).length || [...names].some((n) => !DASH_CARDS[n])) return false;
  for (const n of names) {
    const r = dashRect(grid, n);
    const cells = grid.flat().filter((x) => x === n).length;
    if (cells !== (r.bottom - r.top + 1) * (r.right - r.left + 1)) return false;
  }
  return true;
}
/** Make room for a card a saved layout doesn't have yet (Research, 1.8): it takes the right column (or bottom row)
 *  of the largest card, the last one in reading order when several are as large (pure). */
function dashAddCard(grid, name) {
  let best = null;
  for (const n of new Set(grid.flat())) {
    if (n === '.' || n === name) continue;
    const r = dashRect(grid, n);
    const w = r.right - r.left + 1;
    const h = r.bottom - r.top + 1;
    if (w * h < 2) continue;
    if (!best || w * h >= best.size) best = { n, r, w, size: w * h };
  }
  if (!best) return grid;
  const { r, w } = best;
  return grid.map((row, y) => row.map((x, c) => (x === best.n && (w > 1 ? c === r.right : y === r.bottom) ? name : x)));
}
/** A saved layout brought up to date: cards added since it was saved get a place; null when it can't be used (pure). */
function dashUpgrade(grid) {
  if (!Array.isArray(grid) || grid.length !== 4 || grid.some((r) => !Array.isArray(r) || r.length !== 4)) return null;
  if (grid.flat().some((n) => !DASH_CARDS[n])) return null;
  let g = grid.map((r) => r.slice());
  for (const n of Object.keys(DASH_CARDS)) if (!g.flat().includes(n)) g = dashAddCard(g, n);
  return dashLayoutValid(g) ? g : null;
}

/* ---- 1.8: rows ---------------------------------------------------------------------------------------------------- */

const DASH_UNITS = 12;
const DASH_MIN_ROW = 160; // a row always shows a card's header and a few lines
const DASH_CARD_MIN = { activity: 290 }; // Activity needs 290 for six full weeks
const DASH_MAX_PER_ROW = 4;
/** The standard layout: the lists on top, Activity in the middle, the small cards at the bottom. */
const DASH_ROWS = [
  { cols: 4, w: 2, cards: [{ id: 'inbox', span: 1 }, { id: 'tasks', span: 1 }, { id: 'global', span: 1 }, { id: 'tickets', span: 1 }] },
  { cols: 4, w: 1.4, cards: [{ id: 'recent', span: 1 }, { id: 'activity', span: 2 }, { id: 'time', span: 1 }] },
  { cols: 3, w: 1, cards: [{ id: 'claude', span: 1 }, { id: 'pulse', span: 1 }, { id: 'research', span: 1 }] },
];
const dashClamp = (n, lo, hi, def) => (Number.isFinite(+n) ? Math.min(hi, Math.max(lo, Math.round(+n))) : def);
const dashCopy = (rows) => rows.map((r) => ({ ...r, cards: r.cards.map((c) => ({ ...c })) }));

/** Saved rows made safe: known cards once each, at most four to a row, columns 2–4, spans within them; cards missing
 *  (new since the layout was saved) go at the end. null or rubbish: the standard layout (pure). */
function dashRowsClean(rows) {
  if (!Array.isArray(rows)) return dashCopy(DASH_ROWS);
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    if (!r || !Array.isArray(r.cards)) continue;
    const cols = dashClamp(r.cols, 2, 4, 4);
    const cards = [];
    for (const c of r.cards) {
      const id = c && c.id;
      if (!DASH_CARDS[id] || seen.has(id)) continue;
      seen.add(id);
      cards.push({ id, span: dashClamp(c.span, 1, cols, 1) });
    }
    const h = Number.isFinite(+r.h) && r.h != null ? Math.max(DASH_MIN_ROW, Math.round(+r.h)) : null;
    const w = Number.isFinite(+r.w) && +r.w > 0 ? +r.w : 1;
    // more than four: the rest start a row of their own, just after
    for (let i = 0; i < Math.max(1, cards.length); i += DASH_MAX_PER_ROW) out.push({ cols, h: i ? null : h, w, cards: cards.slice(i, i + DASH_MAX_PER_ROW) });
  }
  for (const id of Object.keys(DASH_CARDS)) {
    if (seen.has(id)) continue;
    const last = out[out.length - 1];
    if (last && last.cards.length < DASH_MAX_PER_ROW) {
      last.cards.push({ id, span: 1 });
    } else out.push({ cols: 2, h: null, w: 1, cards: [{ id, span: 1 }] });
  }
  return out;
}

/** A 1.6–1.7 grid as rows: each band of cards that start on the same grid row becomes a row, as tall as the shortest
 *  of them (in shares), its cards as wide as they were (pure). */
function dashFromGrid(grid) {
  const g = dashUpgrade(grid);
  if (!g) return null;
  const rows = [];
  for (let y = 0; y < 4; y++) {
    const here = [...new Set(g[y])].filter((n) => n !== '.' && dashRect(g, n).top === y).map((n) => ({ n, r: dashRect(g, n) }));
    if (!here.length) continue;
    here.sort((a, b) => a.r.left - b.r.left);
    const cards = here.map(({ n, r }) => ({ id: n, span: r.right - r.left + 1 }));
    const total = cards.reduce((k, c) => k + c.span, 0);
    const cols = Math.min(4, Math.max(2, total));
    rows.push({ cols, h: null, w: Math.min(...here.map(({ r }) => r.bottom - r.top + 1)), cards: cards.map((c) => ({ id: c.id, span: Math.min(c.span, cols) })) });
  }
  return dashRowsClean(rows);
}

/** The spans shown in a row (pure): shown = the cards drawn, in order. More cards than columns: one column each (up to
 *  four); too wide: the last ones narrowed; room left: the last one stretches. → { cols, spans: [n] } */
function dashFit(row, shown) {
  const cols = Math.max(row.cols, Math.min(DASH_MAX_PER_ROW, shown.length));
  const spans = shown.map((c) => Math.min(c.span, cols));
  let total = spans.reduce((a, b) => a + b, 0);
  for (let i = spans.length - 1; total > cols && i >= 0; i--)
    while (spans[i] > 1 && total > cols) {
      spans[i]--;
      total--;
    }
  if (spans.length && total < cols) spans[spans.length - 1] += cols - total;
  return { cols, spans };
}

/**
 * What to draw (pure). present: the cards that exist (Set); hidden: ids; avail: the window's height for the grid; gap:
 * between rows; editing: empty rows are drawn too (to drop cards in). → { tracks: [px], rows: [{ index, track }],
 * cards: { id: { row, start, units } }, order: [ids in reading order] }
 */
function dashPlan(rows, { present, hidden = [], avail = 900, gap = 14, editing = false } = {}) {
  const shownRows = [];
  for (let i = 0; i < rows.length; i++) {
    const shown = rows[i].cards.filter((c) => present.has(c.id) && !hidden.includes(c.id));
    if (shown.length || editing) shownRows.push({ i, row: rows[i], shown });
  }
  const minOf = (x) => Math.max(DASH_MIN_ROW, ...x.shown.map((c) => DASH_CARD_MIN[c.id] || 0));
  const fixed = shownRows.filter((x) => x.row.h);
  const flex = shownRows.filter((x) => !x.row.h);
  const used = fixed.reduce((n, x) => n + Math.max(x.row.h, minOf(x)), 0) + gap * Math.max(0, shownRows.length - 1);
  const share = Math.max(0, avail - used);
  const wsum = flex.reduce((n, x) => n + x.row.w, 0) || 1;
  const cards = {};
  const order = [];
  const out = [];
  shownRows.forEach((x, k) => {
    const track = x.row.h ? Math.max(x.row.h, minOf(x)) : Math.max(minOf(x), Math.floor((share * x.row.w) / wsum));
    out.push({ index: x.i, track });
    const { cols, spans } = dashFit(x.row, x.shown);
    const unit = DASH_UNITS / cols;
    let start = 1;
    x.shown.forEach((c, j) => {
      cards[c.id] = { row: k + 1, start, units: spans[j] * unit };
      start += spans[j] * unit;
      order.push(c.id);
    });
  });
  return { tracks: out.map((r) => r.track), rows: out, cards, order };
}

/* changes (pure; each returns new rows, or null when it can't be done) */
function dashFind(rows, id) {
  for (let r = 0; r < rows.length; r++) {
    const c = rows[r].cards.findIndex((x) => x.id === id);
    if (c >= 0) return { r, c };
  }
  return null;
}
/** Swap two cards' places (each keeps its own width). */
function dashSwapCards(rows, a, b) {
  const pa = dashFind(rows, a);
  const pb = dashFind(rows, b);
  if (!pa || !pb || a === b) return null;
  const out = dashCopy(rows);
  const ca = out[pa.r].cards[pa.c];
  out[pa.r].cards[pa.c] = out[pb.r].cards[pb.c];
  out[pb.r].cards[pb.c] = ca;
  for (const r of [pa.r, pb.r]) for (const c of out[r].cards) c.span = Math.min(c.span, out[r].cols);
  return out;
}
/** Move a card to the end of another row (to: an index, or rows.length for a new row). Null when that row has four. */
function dashMoveCard(rows, id, to) {
  const p = dashFind(rows, id);
  if (!p) return null;
  const out = dashCopy(rows);
  if (to >= out.length) out.push({ cols: 2, h: null, w: 1, cards: [] });
  const dest = out[to];
  if (p.r === to) return null;
  if (dest.cards.length >= DASH_MAX_PER_ROW) return null;
  const [c] = out[p.r].cards.splice(p.c, 1);
  c.span = 1;
  dest.cards.push(c);
  return out;
}
/** A card one column wider (+1) or narrower (-1): within its row's columns, and only into room nobody else uses. */
function dashWiden(rows, id, delta) {
  const p = dashFind(rows, id);
  if (!p) return null;
  const out = dashCopy(rows);
  const row = out[p.r];
  const c = row.cards[p.c];
  const next = c.span + delta;
  const others = row.cards.reduce((n, x) => n + (x === c ? 0 : x.span), 0);
  if (next < 1 || next > row.cols || (delta > 0 && others + next > row.cols)) return null;
  c.span = next;
  return out;
}
function dashSetCols(rows, r, cols) {
  if (!rows[r]) return null;
  const out = dashCopy(rows);
  const row = out[r];
  // hidden cards don't count: a row with four cards, two of them hidden, can have two columns (dashFit widens a row
  // only when more cards are shown than it has columns)
  row.cols = dashClamp(cols, 2, 4, 4);
  for (const c of row.cards) c.span = Math.min(c.span, row.cols);
  return out;
}
/** A row's height: pixels (at least the minimum), or null for a share of the window again. */
function dashSetHeight(rows, r, px) {
  if (!rows[r]) return null;
  const out = dashCopy(rows);
  out[r].h = px == null ? null : Math.max(DASH_MIN_ROW, Math.round(px));
  return out;
}
function dashAddRow(rows, at) {
  const out = dashCopy(rows);
  out.splice(Math.max(0, Math.min(at, out.length)), 0, { cols: 3, h: null, w: 1, cards: [] });
  return out;
}
/** Only an empty row can go (hidden cards count: they keep their place). */
function dashRemoveRow(rows, r) {
  if (!rows[r] || rows[r].cards.length) return null;
  const out = dashCopy(rows);
  out.splice(r, 1);
  return out;
}
