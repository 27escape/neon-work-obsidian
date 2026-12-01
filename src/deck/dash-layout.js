/* ---- fork 1.6: the dashboard's layout ------------------------------------------------------------------------------
 * The cards sit on a 4 × 4 grid of named areas (CSS grid-template-areas), each card a rectangle. Edit layout
 * (dash-edit.js) lets you swap two cards, which swaps their rectangles, and hide or show a card. A hidden card, or one
 * whose part of the plugin is off, gives its cells to a neighbour whose edge it fully shares (right, left, below, above),
 * so every card stays a rectangle; with none, its cells stay empty, and empty columns are dropped. Saved in the
 * Dashboard's settings as dashLayout (the grid) and dashHidden (the cards hidden). All pure (tested). */

/** Default 4×4 layout: Inbox, Tasks, Todo and Projects on top; the status cards (Stats, Activity) and Research at the bottom. */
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
/** Swap two cards: each takes the other's rectangle (pure). */
const dashSwap = (grid, a, b) => grid.map((row) => row.map((n) => (n === a ? b : n === b ? a : n)));
/** Take a card out: a neighbour sharing a whole edge takes its cells, else they become empty ('.') (pure). */
function dashMerge(grid, name) {
  const r = dashRect(grid, name);
  if (!r) return grid;
  const at = (y, x) => (grid[y] && grid[y][x] !== undefined ? grid[y][x] : null);
  const tries = [
    // right, left: a neighbour covering exactly the same rows; below, above: exactly the same columns
    () => at(r.top, r.right + 1),
    () => at(r.top, r.left - 1),
    () => at(r.bottom + 1, r.left),
    () => at(r.top - 1, r.left),
  ];
  for (const t of tries) {
    const n = t();
    if (!n || n === '.' || n === name) continue;
    const q = dashRect(grid, n);
    const sameRows = q.top === r.top && q.bottom === r.bottom && (q.left === r.right + 1 || q.right === r.left - 1);
    const sameCols = q.left === r.left && q.right === r.right && (q.top === r.bottom + 1 || q.bottom === r.top - 1);
    if (sameRows || sameCols) return grid.map((row) => row.map((x) => (x === name ? n : x)));
  }
  return grid.map((row) => row.map((x) => (x === name ? '.' : x)));
}
/**
 * The grid to draw (pure): present = the cards that exist (Set), hidden = the ones you hid. Returns { areas (the CSS
 * grid-template-areas value), cols, order (the cards shown, in reading order: for the one-column layouts) }.
 */
function dashAreas(present, layout = DASH_LAYOUT, hidden = []) {
  let grid = dashUpgrade(layout) || DASH_LAYOUT.map((r) => r.slice());
  for (const n of Object.keys(DASH_CARDS)) if (!present.has(n) || hidden.includes(n)) grid = dashMerge(grid, n);
  const keep = grid[0].map((_, c) => grid.some((r) => r[c] !== '.'));
  grid = grid.map((r) => r.filter((_, c) => keep[c])).filter((r) => r.some((x) => x !== '.'));
  const order = [];
  for (const n of grid.flat()) if (n !== '.' && !order.includes(n)) order.push(n);
  return { areas: grid.map((r) => `"${r.join(' ')}"`).join(' '), cols: grid[0] ? grid[0].length : 1, order };
}
