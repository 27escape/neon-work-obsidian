/* ---- The dashboard's layout ---------------------------------------------------------------------------------------
 * 1.8: rows. The dashboard is a stack of rows; each row has 2, 3 or 4 columns and its own height, and holds cards side
 * by side, each one or more columns wide (the last card shown in a row stretches to fill it). A row's height is either
 * dragged (h, in pixels, at least its minimum) or a share of the window (w). Drawn on one CSS grid of 12 narrow columns
 * (12 divides by 2, 3 and 4): a card in a 3-column row is 4 of them wide. Hidden cards leave their row for the hidden
 * rows (hidden: true, four to a row), always under the others: not drawn, except faded in Edit layout. Saved in the
 * Dashboard's settings as dashRows; dashHidden lists the hidden cards too. All pure (tested); Edit layout: dash-edit.js.
 *
 * Before 1.8 (1.6, 1.7) the layout was a 4 × 4 grid of named areas (dashLayout); the helpers below that read it are
 * kept to turn a saved grid into rows (dashFromGrid). */

const DASH_CARDS = { inbox: 'Inbox', tasks: 'Tasks', global: 'Todo', tickets: 'Projects', recent: 'Recently done', activity: 'Activity', time: 'Time today', claude: 'Claude or Areas', pulse: 'Stats', research: 'Research', calendar: 'Calendar', people: 'People' }; // 1.16: People // 1.15.1: Next 7 days became the Tasks card's 7 days view
/** The cards a 1.6–1.7 grid can hold (those of 1.8 and earlier): later ones join through the rows (dashRowsClean). */
const DASH_GRID_CARDS = Object.keys(DASH_CARDS).filter((n) => n !== 'calendar' && n !== 'people'); // cards the 1.6–1.7 grid knew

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
  if (names.size !== DASH_GRID_CARDS.length || [...names].some((n) => !DASH_GRID_CARDS.includes(n))) return false;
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
  if (grid.flat().some((n) => !DASH_GRID_CARDS.includes(n))) return null;
  let g = grid.map((r) => r.slice());
  for (const n of DASH_GRID_CARDS) if (!g.flat().includes(n)) g = dashAddCard(g, n);
  return dashLayoutValid(g) ? g : null;
}

/* ---- 1.8: rows ---------------------------------------------------------------------------------------------------- */

const DASH_UNITS = 12;
const DASH_MIN_ROW = 160; // a row always shows a card's header and a few lines
const DASH_CARD_MIN = { activity: 290, calendar: 230 }; // Activity needs 290 for six full weeks; the Calendar two weeks of days
const DASH_MAX_PER_ROW = 4;
/** The standard layout: the lists on top, Activity in the middle, the small cards at the bottom. */
const DASH_ROWS = [
  { cols: 4, w: 2, cards: [{ id: 'inbox', span: 1 }, { id: 'tasks', span: 1 }, { id: 'global', span: 1 }, { id: 'tickets', span: 1 }] },
  { cols: 4, w: 1.4, cards: [{ id: 'recent', span: 1 }, { id: 'activity', span: 2 }, { id: 'time', span: 1 }] },
  { cols: 4, w: 1, cards: [{ id: 'claude', span: 1 }, { id: 'pulse', span: 1 }, { id: 'research', span: 1 }, { id: 'people', span: 1 }] }, // 1.16: People
  { cols: 4, w: 1.4, cards: [{ id: 'calendar', span: 4 }] }, // 1.15.0; 1.15.1: the whole row (Next 7 days went into the Tasks card)
];
/** How many of the standard rows at the end came after layouts were first saved as rows (1.15.0: the Calendar's). */
const DASH_LATER_ROWS = 1;
const dashClamp = (n, lo, hi, def) => (Number.isFinite(+n) ? Math.min(hi, Math.max(lo, Math.round(+n))) : def);
const dashCopy = (rows) => rows.map((r) => ({ ...r, cards: r.cards.map((c) => ({ ...c })) }));
function dashFind(rows, id) {
  for (let r = 0; r < rows.length; r++) {
    const c = rows[r].cards.findIndex((x) => x.id === id);
    if (c >= 0) return { r, c };
  }
  return null;
}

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
    const hidden = !!r.hidden;
    for (let i = 0; i < Math.max(1, cards.length); i += DASH_MAX_PER_ROW) out.push({ cols, h: i ? null : h, w, hidden, cards: cards.slice(i, i + DASH_MAX_PER_ROW) });
  }
  // 1.15.0: a standard row added since (DASH_LATER_ROWS: the Calendar's) that none of the saved cards are in comes
  // whole, after the others
  for (const std of DASH_ROWS.slice(DASH_ROWS.length - DASH_LATER_ROWS)) {
    if (std.cards.some((c) => seen.has(c.id))) continue;
    const active = out.filter((r) => !r.hidden).length;
    out.splice(active, 0, { cols: std.cols, h: null, w: std.w, hidden: false, cards: std.cards.map((c) => ({ ...c })) });
    for (const c of std.cards) seen.add(c.id);
  }
  for (const id of Object.keys(DASH_CARDS)) {
    if (seen.has(id)) continue;
    const active = out.filter((r) => !r.hidden);
    const last = active[active.length - 1];
    // room: fewer than four cards and a free column (1.16: a full row, such as the Calendar's, isn't squeezed)
    if (last && last.cards.length < DASH_MAX_PER_ROW && last.cards.reduce((n, c) => n + c.span, 0) < last.cols) last.cards.push({ id, span: 1 });
    else out.splice(active.length ? out.indexOf(last) + 1 : 0, 0, { cols: 2, h: null, w: 1, hidden: false, cards: [{ id, span: 1 }] });
  }
  return dashArrange(out);
}

/** Hidden cards under the rest (pure): the cards in extra (ids) or already in a hidden row go to the hidden rows at the
 *  bottom, four to a row, in the order they were hidden; a row they leave empty goes (a row made empty on purpose, to
 *  drop cards in, stays). */
function dashArrange(rows, extra = []) {
  const hide = new Set(extra);
  const hiddenCards = [];
  for (const r of rows) if (r.hidden) for (const c of r.cards) hiddenCards.push({ id: c.id, span: 1 });
  const active = [];
  for (const r of rows) {
    if (r.hidden) continue;
    const keep = r.cards.filter((c) => !hide.has(c.id));
    for (const c of r.cards) if (hide.has(c.id)) hiddenCards.push({ id: c.id, span: 1 });
    if (keep.length || !r.cards.length) active.push({ ...r, hidden: false, cards: keep.map((c) => ({ ...c })) });
  }
  const out = active;
  for (let i = 0; i < hiddenCards.length; i += DASH_MAX_PER_ROW) out.push({ cols: 4, h: null, w: 1, hidden: true, cards: hiddenCards.slice(i, i + DASH_MAX_PER_ROW) });
  return out;
}
const dashHiddenIds = (rows) => rows.filter((r) => r.hidden).flatMap((r) => r.cards.map((c) => c.id));
const dashActiveCount = (rows) => rows.filter((r) => !r.hidden).length;
const dashHide = (rows, id) => (dashHiddenIds(rows).includes(id) || !dashFind(rows, id) ? null : dashArrange(rows, [id]));
/** Show a hidden card: at the end of the last row with room (or row to, if given and not full), else in a new row. */
function dashShow(rows, id, to = null) {
  const p = dashFind(rows, id);
  if (!p || !rows[p.r].hidden) return null;
  const out = dashCopy(rows);
  out[p.r].cards.splice(p.c, 1);
  const n = dashActiveCount(out);
  let dest = to != null && to < n && out[to].cards.length < DASH_MAX_PER_ROW ? to : -1;
  if (dest < 0) for (let i = n - 1; i >= 0; i--) if (out[i].cards.length < DASH_MAX_PER_ROW) {
    dest = i;
    break;
  }
  if (dest < 0) {
    out.splice(n, 0, { cols: 2, h: null, w: 1, hidden: false, cards: [] });
    dest = n;
  }
  out[dest].cards.push({ id, span: 1 });
  return dashArrange(out.filter((r) => !r.hidden || r.cards.length));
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
 * What to draw (pure). present: the cards that exist (Set); avail: the window's height for the grid; gap: between
 * rows; editing: empty rows and the hidden rows (faded, at the bottom) are drawn too. → { tracks: [px],
 * rows: [{ index, track, hidden }], cards: { id: { row, start, units } }, order: [ids shown, reading order],
 * ghosts: [hidden ids drawn while editing] }
 */
function dashPlan(rows, { present, avail = 900, gap = 14, editing = false } = {}) {
  const shownRows = [];
  for (let i = 0; i < rows.length; i++) {
    const shown = rows[i].cards.filter((c) => present.has(c.id));
    // editing: a row with no cards at all is drawn (to drop cards in); one whose cards don't exist on this device
    // (Time today on a tablet, a module switched off) is not: it isn't empty, its cards show on other devices
    if (rows[i].hidden ? editing && shown.length : shown.length || (editing && !rows[i].cards.length)) shownRows.push({ i, row: rows[i], shown });
  }
  const minOf = (x) => (x.row.hidden ? DASH_MIN_ROW : Math.max(DASH_MIN_ROW, ...x.shown.map((c) => DASH_CARD_MIN[c.id] || 0)));
  const fixed = shownRows.filter((x) => x.row.h || x.row.hidden);
  const flex = shownRows.filter((x) => !x.row.h && !x.row.hidden);
  const used = fixed.reduce((n, x) => n + Math.max(x.row.h || 0, minOf(x)), 0) + gap * Math.max(0, shownRows.length - 1);
  const share = Math.max(0, avail - used);
  const wsum = flex.reduce((n, x) => n + x.row.w, 0) || 1;
  const cards = {};
  const order = [];
  const ghosts = [];
  const out = [];
  shownRows.forEach((x, k) => {
    const track = x.row.hidden ? DASH_MIN_ROW : x.row.h ? Math.max(x.row.h, minOf(x)) : Math.max(minOf(x), Math.floor((share * x.row.w) / wsum));
    out.push({ index: x.i, track, hidden: !!x.row.hidden });
    const { cols, spans } = dashFit(x.row, x.shown);
    const unit = DASH_UNITS / cols;
    let start = 1;
    x.shown.forEach((c, j) => {
      cards[c.id] = { row: k + 1, start, units: spans[j] * unit };
      start += spans[j] * unit;
      (x.row.hidden ? ghosts : order).push(c.id);
    });
  });
  return { tracks: out.map((r) => r.track), rows: out, cards, order, ghosts };
}

/* changes (pure; each returns new rows, or null when it can't be done) */
/** Swap two cards' places (each keeps its own width). */
function dashSwapCards(rows, a, b) {
  const pa = dashFind(rows, a);
  const pb = dashFind(rows, b);
  if (!pa || !pb || a === b || rows[pa.r].hidden || rows[pb.r].hidden) return null; // Show a hidden card instead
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
  const n = dashActiveCount(rows);
  const out = dashCopy(rows);
  if (to >= n) {
    out.splice(n, 0, { cols: 2, h: null, w: 1, hidden: false, cards: [] });
    to = n;
  }
  if (rows[p.r].hidden && to < n && out[to].cards.length >= DASH_MAX_PER_ROW) return null;
  if (rows[p.r].hidden) return dashShow(out, id, to);
  const from = p.r;
  if (from === to || out[to].cards.length >= DASH_MAX_PER_ROW) return null;
  const [c] = out[from].cards.splice(p.c, 1);
  c.span = 1;
  out[to].cards.push(c);
  return dashArrange(out.filter((r, i) => i !== from || r.cards.length));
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
  // a row with more cards shown than columns is widened when drawn (dashFit)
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
  out.splice(Math.max(0, Math.min(at, dashActiveCount(rows))), 0, { cols: 3, h: null, w: 1, hidden: false, cards: [] });
  return out;
}
/** Rows with no cards at all (added and left unused) taken out: Edit layout's Done (pure). */
const dashPrune = (rows) => rows.filter((r) => r.hidden || r.cards.length);
/** Only an empty row can go. */
function dashRemoveRow(rows, r) {
  if (!rows[r] || rows[r].hidden || rows[r].cards.length) return null;
  const out = dashCopy(rows);
  out.splice(r, 1);
  return out;
}

/* ---- 1.11: the phone's list (pure) ------------------------------------------------------------------------------- */
/** The cards in reading order, and the hidden ones: { shown, hidden } (present: the cards that exist). */
function dashListOf(rows, present) {
  const shown = [];
  const hidden = [];
  for (const r of rows) for (const c of r.cards) if (present.has(c.id)) (r.hidden ? hidden : shown).push(c.id);
  return { shown, hidden };
}
/** A list back to rows: each card a row of its own (one column on a phone anyway), the hidden ones under them. */
function dashFromList(shown, hidden) {
  const rows = shown.map((id) => ({ cols: 2, h: null, w: 1, hidden: false, cards: [{ id, span: 1 }] }));
  return dashRowsClean(dashArrange(rows.concat([{ cols: 4, h: null, w: 1, hidden: true, cards: hidden.map((id) => ({ id, span: 1 })) }])));
}

/* ---- 1.11: tablets — a layout for each orientation (pure) -------------------------------------------------------- */
/** For a narrow screen: rows of 3 or 4 columns become rows of 2 (two cards each, in order). */
function dashNarrow(rows) {
  const out = [];
  for (const r of rows) {
    if (r.hidden || r.cols <= 2) {
      out.push({ ...r, cards: r.cards.map((c) => ({ ...c, span: Math.min(c.span, r.hidden ? c.span : 2) })) });
      continue;
    }
    for (let i = 0; i < Math.max(1, r.cards.length); i += 2) out.push({ ...r, cols: 2, h: i ? null : r.h, cards: r.cards.slice(i, i + 2).map((c) => ({ ...c, span: 1 })) });
  }
  return out;
}
/** A tablet's layout for one orientation from { rows (landscape), portrait }: its own, else a copy of the other one
 *  (copied: true, to be kept). → { rows, copied } or null when there is neither. */
function dashTabletSlot(entry, portrait) {
  if (!entry) return null;
  const mine = portrait ? entry.portrait : entry.rows;
  const other = portrait ? entry.rows : entry.portrait;
  if (Array.isArray(mine)) return { rows: mine, copied: false };
  if (Array.isArray(other)) return { rows: other, copied: true };
  return null;
}
