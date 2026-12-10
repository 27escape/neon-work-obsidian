/* ---- Plans and timelines (fork): colours, the date scale and the Gantt drawing, shared by Projects and Tasks -------
 * Obsidian draws ```mermaid blocks with Pele, which takes no per-bar styles, so the Planning view, the Projects
 * timeline and the Tasks timeline draw their Gantt charts here as SVG: names on the left, a day scale with weekends
 * shaded and weeks (or months) marked, bars in the state colours, dashed outlines for markers, a dark outline on the
 * critical path, diamonds for milestones, hollow diamonds for due dates, a line for today. The layout is pure
 * (planGanttLayout, tested); planDrawGantt only turns it into SVG elements (no HTML strings). Colours are Planning's
 * own, fixed (plan-colours.js): the fill is the task's state, lateness is drawn on top. */

const PLAN_WEEK_BASE = '2026-01-05'; // a Monday, week 01 of its year: "Wk %W" then counts weeks from the start

/** "4 Dec" (pure). */
const planShortDate = (ymd) => `${+ymd.slice(8, 10)} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+ymd.slice(5, 7) - 1]}`;

const planClip = (s, max) => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s);

/** A task's key across re-reads of the note: its id, else its place. */
const planKey = (t) => t.id || `${t.file.path}:${t.line}`;

const PLAN_DAY = 86400000;
/** Calendar days from a to b (pure). */
const planDayDiff = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / PLAN_DAY);

/**
 * Where everything goes (pure). rows: planGanttText's rows. Returns { width, height, labelW, dayW, days: [{ x, date,
 * weekend }], ticks: [{ x, text }], today: x | null, items: [{ type: 'section', y, text } | { type: 'bar', y, x, w,
 * row }] } with x in the chart area (after the label column).
 */
function planGanttLayout(rows, { today = null, relative = false, width = 900, labelW = 300, rowH = 26, headH = 26, minDay = 8, maxDay = 40 } = {}) {
  const dated = rows.filter((r) => r.bar && r.bar.start);
  if (!dated.length) return null;
  let first = dated.reduce((a, r) => (r.bar.start < a ? r.bar.start : a), dated[0].bar.start);
  let last = dated.reduce((a, r) => [r.bar.end, r.bar.due || ''].reduce((m, d) => (d > m ? d : m), a), dated[0].bar.end); // due dates fit too
  if (!relative && today && today < first && planDayDiff(today, first) < 30) first = today;
  if (!relative && today && today > last && planDayDiff(last, today) < 30) last = today;
  const from = ymdAdd(first, -1);
  const n = planDayDiff(from, ymdAdd(last, 2)) + 1;
  // fractional, so a year still fills the width (rounding down to whole pixels left long spans cramped)
  const dayW = Math.floor(Math.max(minDay, Math.min(maxDay, (width - labelW - 8) / n)) * 100) / 100;
  const x = (d) => planDayDiff(from, d) * dayW;
  const days = [];
  const ticks = [];
  for (let i = 0; i < n; i++) {
    const date = ymdAdd(from, i);
    const wd = new Date(`${date}T00:00:00Z`).getUTCDay();
    // days off shaded: weekends, and with real dates the settings' holidays and closure days; too narrow: no shading
    days.push({ x: i * dayW, date, weekend: dayW >= 6 && (relative ? wd === 0 || wd === 6 : !planCal().isWorkday(date)) });
    // a line each Monday, or on the 1st of each month when weeks would crowd
    const weekly = dayW * 7 >= 46;
    if (weekly ? wd === 1 : date.endsWith('-01')) {
      const mon = planShortDate(date).split(' ')[1];
      const text = weekly ? (relative ? `Wk ${Math.floor(planDayDiff(PLAN_WEEK_BASE, date) / 7) + 1}` : planShortDate(date)) : ticks.length && !date.endsWith('-01-01') ? mon : `${mon} ${date.slice(2, 4)}`; // the year on the first and on January
      ticks.push({ x: i * dayW, text, date, weekly });
    }
  }
  // a label only where there is room for it (the line stays): about 46 px apart
  // a month label that loses its place takes its year to the next label shown, so the year change still shows
  let lastX = -Infinity;
  let year = false;
  for (const t of ticks) {
    if (t.x - lastX < 46) {
      if (!t.weekly && / \d\d$/.test(t.text)) year = true;
      t.text = '';
    } else {
      if (year && !t.weekly && !/ \d\d$/.test(t.text)) t.text += ` ${t.date.slice(2, 4)}`;
      year = false;
      lastX = t.x;
    }
  }
  const items = [];
  let y = headH;
  for (const r of rows) {
    if (r.section) items.push({ type: 'section', y, text: r.section });
    else {
      const b = r.bar;
      const left = x(b.start);
      const w = r.milestone ? 0 : r.thin ? Math.max(3, Math.round(dayW / 4)) : (planDayDiff(b.start, b.end) + 1) * dayW;
      items.push({ type: 'bar', y, x: left, w, row: r, dueX: b.due ? x(b.due) + dayW / 2 : null });
    }
    y += rowH;
  }
  const t = !relative && today && today >= from && planDayDiff(from, today) < n ? x(today) + dayW / 2 : null;
  return { width: labelW + n * dayW + 8, height: y + 6, labelW, dayW, rowH, headH, days, ticks, today: t, items, relative };
}

/** What a bar says to a screen reader and in its tooltip: its name, its state and, on a dated chart, its dates (pure). */
function planBarLabel(name, b, relative = false) {
  const state = (PLAN_KINDS.find((k) => k[0] === b.kind) || [])[1];
  const when = !relative && b.start ? (b.end && b.end !== b.start ? `${planShortDate(b.start)} to ${planShortDate(b.end)}` : planShortDate(b.start)) : '';
  return [name, state, planLateText(b), when, b.actual || '', b.crit ? 'critical path' : ''].filter(Boolean).join(' · ');
}
/** "b waits for a", "b starts with a (+2d)", "b ends with a". */
function planLinkSentence(l) {
  const to = l.to.id || planClip(planText(l.to.raw), 30);
  const lag = l.lag ? ` (+${l.lag}d)` : '';
  return l.type === 'ss' ? `${to} starts with ${l.from.id}${lag}` : l.type === 'ff' ? `${to} ends with ${l.from.id}${lag}` : `${to} waits for ${l.from.id}`;
}
/** Where a bar starts and ends on the drawn chart (x from the left of the SVG): a milestone is a diamond. */
function planBarEnds(lay, it) {
  const mid = it.y + lay.rowH / 2;
  if (it.row.milestone) {
    const cx = lay.labelW + it.x + lay.dayW / 2;
    const s = Math.min(lay.rowH / 2 - 3, 9);
    return { x0: cx - s, x1: cx + s, y: mid };
  }
  return { x0: lay.labelW + it.x + 1, x1: lay.labelW + it.x + Math.max(2, it.w - 1), y: mid };
}
/** The days a drawn row covers, as x (pure): a milestone its one day's column, a bar its own ends. e: planBarEnds. */
function planDayEnds(lay, it, e = planBarEnds(lay, it)) {
  if (!it.row.milestone) return { l: e.x0, r: e.x1 };
  const l = lay.labelW + it.x;
  return { l, r: l + lay.dayW };
}
/**
 * The dependency arrows between drawn task bars (pure): [{ from, to, d, crit, late }], from the end of the task
 * waited for to the start of the task that waits. d: an SVG path with right angles (around the bars when the next one
 * starts before this one ends); crit: both on the critical path; late: the task waited for is overdue.
 */
function planGanttLinks(lay) {
  // a folded summary (1.13.0) stands for the tasks under it: links to and from them are drawn to and from it, once
  const byId = new Map();
  for (const it of lay.items) {
    if (it.type !== 'bar' || !it.row.bar.task) continue;
    for (const x of [it.row.bar.task, ...(it.row.hidden || [])]) if (x.id) byId.set(x.id, it);
  }
  const out = [];
  const seen = new Set();
  const skip = (p, it, type) => {
    const a = p.row.bar.task;
    const b = it.row.bar.task;
    const key = `${planKey(a)}>${planKey(b)}>${type}`;
    if (p === it || (typeof planRelated === 'function' && planRelated(a, b)) || seen.has(key)) return true; // the indent links a parent and its subtasks: no arrow
    seen.add(key);
    return false;
  };
  for (const it of lay.items) {
    const t = it.type === 'bar' && it.row.bar.task;
    if (!t) continue;
    const from = [t, ...(it.row.hidden || [])];
    for (const id of from.flatMap((x) => x.deps || [])) {
      const p = byId.get(id);
      if (!p || skip(p, it, 'fs')) continue;
      const a = planBarEnds(lay, p);
      const b = planBarEnds(lay, it);
      const gap = 6;
      const half = it.row.milestone ? Math.min(lay.rowH / 2 - 3, 9) : (lay.rowH - 10) / 2; // half the bar's height
      const down = b.y > a.y;
      // which way to go is decided on the days, not the shapes: a milestone's diamond is wider than its day when days
      // are narrow, which made a task starting the day after it look as if it started before it (and looped back)
      const ca = planDayEnds(lay, p, a);
      const cb = planDayEnds(lay, it, b);
      let d;
      let end;
      if (cb.l - ca.r >= gap * 2) {
        // room between them: along, down, and into the start of the bar
        const xm = Math.max(a.x1 + 2, Math.min(a.x1 + gap, b.x0 - 2));
        d = `M${a.x1},${a.y} H${xm} V${b.y} H${b.x0}`;
        end = { x: b.x0, y: b.y, dir: 'right' };
      } else if (cb.l >= ca.r - 2) {
        // the next starts as this one ends: along a little, then down (or up) into the top of the bar (a milestone:
        // into its top point)
        const x = Math.max(a.x1 + 2, it.row.milestone ? (b.x0 + b.x1) / 2 : Math.max(a.x1 + gap, b.x0 + gap));
        const y = down ? b.y - half : b.y + half;
        d = `M${a.x1},${a.y} H${x} V${y}`;
        end = { x, y, dir: down ? 'down' : 'up' };
      } else {
        // the next bar starts before this one ends: down between the rows, back, then into the bar
        const between = down ? b.y - lay.rowH / 2 : b.y + lay.rowH / 2;
        d = `M${a.x1},${a.y} H${a.x1 + gap} V${between} H${b.x0 - gap * 1.5} V${b.y} H${b.x0}`;
        end = { x: b.x0, y: b.y, dir: 'right' };
      }
      out.push({ from: p.row.bar.task, to: t, type: 'fs', d, end, crit: !!(p.row.bar.crit && it.row.bar.crit), late: p.row.bar.late === 'overdue' });
    }
    // run alongside: start to start (round the left of both bars), end to end (round the right)
    for (const l of from.flatMap((x) => x.links || [])) {
      const p = byId.get(l.id);
      if (!p || skip(p, it, l.type)) continue;
      const a = planBarEnds(lay, p);
      const b = planBarEnds(lay, it);
      const gap = 6;
      let d;
      let end;
      if (l.type === 'ss') {
        const x = Math.min(a.x0, b.x0) - gap;
        d = `M${a.x0},${a.y} H${x} V${b.y} H${b.x0}`;
        end = { x: b.x0, y: b.y, dir: 'right' };
      } else {
        const x = Math.max(a.x1, b.x1) + gap;
        d = `M${a.x1},${a.y} H${x} V${b.y} H${b.x1}`;
        end = { x: b.x1, y: b.y, dir: 'left' };
      }
      out.push({ from: p.row.bar.task, to: t, type: l.type, lag: l.lag, d, end, crit: !!(p.row.bar.crit && it.row.bar.crit), late: false });
    }
  }
  return out;
}

/**
 * A bar's lateness marks (beside the outline and hatching): an amber flag at its start for a late start, and a red
 * tick at its end when it will be late (the forecast end is after its 📅 date). Milestones show "will be late" in
 * their outline instead.
 */
function planDrawLate(g, lay, it, colours) {
  const b = it.row.bar;
  const { labelW, rowH } = lay;
  const x0 = labelW + it.x + 1;
  const top = it.y + 5;
  if (b.lateStart) g.createSvg('polygon', { attr: { points: `${x0 - 1},${top - 4} ${x0 + 9},${top - 4} ${x0 - 1},${top + 7}` } }).setAttr('style', `fill: ${colours['late-start']}; stroke: var(--background-primary); stroke-width: 1; pointer-events: none`);
  if (b.late !== 'forecast') return;
  if (it.row.milestone) {
    const cx = labelW + it.x + lay.dayW / 2;
    const mid = it.y + rowH / 2;
    const s = Math.min(rowH / 2 - 1, 11);
    g.createSvg('polygon', { attr: { points: `${cx},${mid - s} ${cx + s},${mid} ${cx},${mid + s} ${cx - s},${mid}` } }).setAttr('style', `fill: none; stroke: ${colours['late-forecast']}; stroke-width: 2; pointer-events: none`);
    return;
  }
  const x1 = labelW + it.x + Math.max(2, it.w - 1) + 2;
  g.createSvg('line', { attr: { x1, y1: it.y + 2, x2: x1, y2: it.y + rowH - 2 } }).setAttr('style', `stroke: ${colours['late-forecast']}; stroke-width: 3; stroke-linecap: round; pointer-events: none`);
}

/**
 * Draw a layout into `el` as SVG. colours: planColourMap(); onBar(e, bar) for task rows; selKey: the selected task;
 * links: draw the dependency arrows (planGanttLinks); onLink(e, link) when one is clicked; onMenu(e, bar): right-click;
 * onFold(task): a summary's ▸ / ▾ was clicked (1.13.0: rows are indented by depth, summaries drawn as brackets).
 */
function planDrawGantt(el, lay, { colours, onBar = null, selKey = null, links = false, onLink = null, onMenu = null, onFold = null }) {
  const { labelW, dayW, rowH, headH } = lay;
  const svg = el.createSvg('svg', { cls: 'np-gantt', attr: { width: lay.width, height: lay.height, viewBox: `0 0 ${lay.width} ${lay.height}`, xmlns: 'http://www.w3.org/2000/svg' } });
  svg.style.fontFamily = 'var(--font-interface)';
  svg.style.fontSize = '12px';
  // review R8.3: the chart has a name; its bars are named one by one (planBarLabel)
  const tasks = lay.items.filter((it) => it.type !== 'section').length;
  svg.setAttr('role', 'group');
  svg.setAttr('aria-label', `Timeline of ${tasks} task${tasks === 1 ? '' : 's'}${lay.relative ? ', in weeks' : ''}`);
  // hatching, so blocked and overdue don't rest on colour alone: pale on blocked bars, red on overdue ones
  const hatchId = `np-hatch-${(planDrawGantt.n = (planDrawGantt.n || 0) + 1)}`;
  const defs = svg.createSvg('defs');
  // and a faint grey one across the rows of tasks not planned yet (no dates: planUnplanned)
  for (const [id, fill] of [[hatchId, 'rgba(255, 255, 255, 0.45)'], [`${hatchId}-late`, colours['late-overdue']], [`${hatchId}-plan`, 'color-mix(in srgb, var(--text-muted) 10%, transparent)']]) {
    const fine = id.endsWith('-plan'); // the not-planned hatch: faint 1 px lines both ways, wider apart (a cross-hatch)
    const n = fine ? 8 : 6;
    const pat = defs.createSvg('pattern', { attr: { id, width: n, height: n, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' } });
    pat.createSvg('rect', { attr: { width: fine ? 1 : 2, height: n } }).setAttr('style', `fill: ${fill}`);
    if (fine) pat.createSvg('rect', { attr: { width: n, height: 1 } }).setAttr('style', `fill: ${fill}`);
  }
  const add = (tag, attr, style) => {
    const e = svg.createSvg(tag, { attr });
    if (style) e.setAttr('style', style);
    return e;
  };
  const text = (x, y, s, style, anchor = 'start') => {
    const e = add('text', { x, y, 'text-anchor': anchor, 'dominant-baseline': 'middle' }, `fill: var(--text-normal);${style || ''}`);
    e.textContent = s;
    return e;
  };
  // weekends and week lines
  for (const d of lay.days) if (d.weekend) add('rect', { x: labelW + d.x, y: headH, width: dayW, height: lay.height - headH }, 'fill: var(--background-modifier-hover)');
  for (const t of lay.ticks) {
    add('line', { x1: labelW + t.x, y1: headH - 6, x2: labelW + t.x, y2: lay.height }, 'stroke: var(--background-modifier-border); stroke-width: 1');
    if (t.text) text(labelW + t.x + 3, headH / 2, t.text, 'fill: var(--text-muted); font-size: 11px');
  }
  add('line', { x1: labelW, y1: headH, x2: lay.width, y2: headH }, 'stroke: var(--background-modifier-border)');
  // the phase headings' grey bands first, so the arrows that cross them are drawn over them (1.13.3)
  for (const it of lay.items) if (it.type === 'section') add('rect', { cls: 'np-g-section', x: 0, y: it.y, width: lay.width, height: rowH }, 'fill: var(--background-secondary)');
  // dependency arrows, under the bars; red when the task waited for is late, bold along the critical path
  const arrows = links ? planGanttLinks(lay) : [];
  for (const l of arrows) {
    const c = l.late ? colours['late-overdue'] : l.crit ? colours.edge : 'var(--text-faint)';
    // ordinary links faint, so a task feeding many others doesn't drown the chart; hovering a row brings its own up
    const strong = l.crit || l.late;
    // classes as a list: Obsidian adds an SVG element's classes one by one, and a name with a space throws
    const g = svg.createSvg('g', { cls: strong ? ['np-g-link', 'is-strong'] : 'np-g-link', attr: { 'data-from': planKey(l.from), 'data-to': planKey(l.to), opacity: strong ? '0.9' : '0.4' } });
    // run-alongside links (starts with, ends with) dashed, so they read differently from "after"
    // colour and width through --np-link-c / --np-link-w, which a hovered task's links set (styles-plan-extra.css)
    g.createSvg('path', { attr: { d: l.d, fill: 'none' } }).setAttr('style', `stroke: var(--np-link-c, ${c}); stroke-width: var(--np-link-w, ${l.crit || l.late ? 1.6 : 1})${l.type !== 'fs' ? '; stroke-dasharray: 4 3' : ''}`);
    const { x, y, dir } = l.end;
    const head =
      dir === 'down' ? `${x},${y} ${x - 3.5},${y - 5} ${x + 3.5},${y - 5}` : dir === 'up' ? `${x},${y} ${x - 3.5},${y + 5} ${x + 3.5},${y + 5}` : dir === 'left' ? `${x},${y} ${x + 5},${y - 3.5} ${x + 5},${y + 3.5}` : `${x},${y} ${x - 5},${y - 3.5} ${x - 5},${y + 3.5}`;
    g.createSvg('polygon', { attr: { points: head } }).setAttr('style', `fill: var(--np-link-c, ${c})`);
  }
  const maxChars = Math.floor((labelW - 18) / 6.4);
  for (const it of lay.items) {
    const mid = it.y + rowH / 2;
    if (it.type === 'section') {
      text(8, mid, planClip(it.text, maxChars + 4), 'font-weight: 600'); // its band is drawn before the arrows
      continue;
    }
    const r = it.row;
    const b = r.bar;
    const key = b.task ? planKey(b.task) : b.project ? b.project.file.path : '';
    const g = svg.createSvg('g', { cls: 'np-g-row', attr: key ? { 'data-key': key } : {} });
    const hit = g.createSvg('rect', { cls: 'np-g-hit', attr: { x: 0, y: it.y, width: lay.width, height: rowH } });
    hit.setAttr('style', `fill: var(--np-hit, transparent)${key && key === selKey ? '; stroke: var(--interactive-accent); stroke-width: 2' : ''}`); // --np-hit: the hover colour
    if (b.unplanned) g.createSvg('rect', { cls: 'np-g-unplanned', attr: { x: 0, y: it.y + 1, width: lay.width, height: rowH - 2 } }).setAttr('style', `fill: url(#${hatchId}-plan); pointer-events: none`);
    // steps (the checkboxes under the task): "2/4", and ✓ when all are done but the task isn't ticked yet
    const steps = r.steps ? ` · ${r.steps.done}/${r.steps.total}${r.stepsDone ? ' ✓' : ''}` : '';
    const name = `${r.label}${r.who ? ` · ${r.who}` : ''}${steps}`;
    const strong = b.mark === 'risk' || b.mark === 'issue';
    // subtasks indented, 14 px a level; a summary has ▾ (open) or ▸ (folded) before its name, with a click area of
    // its own the full height of the row, so folding doesn't open the task by mistake
    const ind = Math.min(r.depth || 0, 6) * 14;
    const label = g.createSvg('text', { attr: { x: 24 + ind, y: mid, 'dominant-baseline': 'middle' } });
    label.setAttr('style', `fill: var(--text-normal)${strong || r.summary ? '; font-weight: 700' : ''}${b.kind === 'done' || b.kind === 'cancelled' ? '; fill: var(--text-muted)' : ''}`);
    label.textContent = planClip(name, maxChars - Math.round((ind + 6) / 6.4));
    if (r.summary) {
      const fold = g.createSvg('g', { cls: 'np-g-fold' });
      fold.createSvg('rect', { cls: 'np-g-fold-hit', attr: { x: ind, y: it.y + 1, width: 22, height: rowH - 2, rx: 4 } }).setAttr('style', 'fill: transparent');
      const chev = fold.createSvg('text', { attr: { x: ind + 11, y: mid + 1, 'text-anchor': 'middle', 'dominant-baseline': 'middle' } });
      chev.setAttr('style', 'fill: var(--text-muted); font-size: 15px');
      chev.textContent = r.folded ? '▸' : '▾';
      fold.createSvg('title').textContent = r.folded ? 'Show what is under it' : 'Fold it into one bar';
      if (onFold) {
        fold.setAttr('style', 'cursor: pointer');
        clickable(fold, { label: r.folded ? 'Open' : 'Fold' }).addEventListener('click', (e) => {
          e.stopPropagation();
          onFold(b.task);
        });
        for (const ev of ['pointerdown', 'mousedown', 'contextmenu']) fold.addEventListener(ev, (e) => e.stopPropagation());
      }
    }
    g.createSvg('title').textContent = planBarLabel(name, b, lay.relative);
    // the fill: the state; the outline, strongest first: overdue (red), a marker (ink, dashed), the critical path (ink)
    const cancelled = b.kind === 'cancelled';
    const fill = cancelled ? 'var(--background-primary)' : colours[b.kind] || '#888888';
    const overdue = b.late === 'overdue';
    const stroke = overdue ? colours['late-overdue'] : b.mark || b.crit ? colours.edge : cancelled ? colours.cancelled : fill;
    const outline = `stroke: ${stroke}; stroke-width: ${overdue || b.mark ? 2.5 : b.crit ? 2 : cancelled ? 1.5 : 1}${b.mark ? '; stroke-dasharray: 5 3' : ''}`;
    if (r.milestone) {
      const cx = labelW + it.x + dayW / 2;
      const s = Math.min(rowH / 2 - 3, 9);
      g.createSvg('polygon', { attr: { points: `${cx},${mid - s} ${cx + s},${mid} ${cx},${mid + s} ${cx - s},${mid}` } }).setAttr('style', `fill: ${fill}; ${outline}`);
    } else if (r.summary && !r.folded) {
      // an open summary: a bracket over what is under it (a thin bar with a hook at each end)
      const x0 = labelW + it.x + 1;
      const x1 = labelW + it.x + Math.max(2, it.w - 1);
      const y = it.y + 7;
      g.createSvg('rect', { cls: 'np-g-bar', attr: { x: x0, y, width: Math.max(2, x1 - x0), height: 5, rx: 1 } }).setAttr('style', `fill: ${fill}; ${outline}`);
      for (const [a, dir] of [[x0, 1], [x1, -1]]) g.createSvg('polygon', { attr: { points: `${a},${y + 5} ${a + 6 * dir},${y + 5} ${a},${y + 11}` } }).setAttr('style', `fill: ${overdue ? colours['late-overdue'] : fill}; pointer-events: none`);
    } else {
      g.createSvg('rect', { cls: 'np-g-bar', attr: { x: labelW + it.x + 1, y: it.y + 5, width: Math.max(2, it.w - 2), height: rowH - 10, rx: 3 } }).setAttr('style', `fill: ${fill}; ${outline}`);
      const hatch = overdue ? `${hatchId}-late` : PLAN_HATCHED.has(b.kind) ? hatchId : null;
      if (hatch) g.createSvg('rect', { attr: { x: labelW + it.x + 1, y: it.y + 5, width: Math.max(2, it.w - 2), height: rowH - 10, rx: 3 } }).setAttr('style', `fill: url(#${hatch}); pointer-events: none`);
      // how far through its steps: the left part of the bar, darker
      if (r.steps && r.steps.done && b.kind !== 'done' && /^#[0-9a-f]{6}$/i.test(fill)) {
        const pw = Math.max(2, ((it.w - 2) * r.steps.done) / r.steps.total);
        g.createSvg('rect', { cls: 'np-g-progress', attr: { x: labelW + it.x + 1, y: it.y + rowH / 2 - 2, width: pw, height: 4, rx: 2 } }).setAttr('style', `fill: ${planMix(fill, '#000000', 0.45)}; pointer-events: none`);
      }
    }
    planDrawLate(g, lay, it, colours);
    if (it.dueX != null) {
      // a project's due date: a hollow diamond, red once it has passed
      const s = Math.min(rowH / 2 - 4, 7);
      const c = overdue ? colours['late-overdue'] : 'var(--text-muted)';
      g.createSvg('polygon', { attr: { points: `${labelW + it.dueX},${mid - s} ${labelW + it.dueX + s},${mid} ${labelW + it.dueX},${mid + s} ${labelW + it.dueX - s},${mid}` } }).setAttr('style', `fill: var(--background-primary); stroke: ${c}; stroke-width: 2`);
    }
    if (arrows.length && b.task) {
      // hovering a task: its own arrows (in and out) stand out
      const mine = () => svg.querySelectorAll(`.np-g-link[data-from="${CSS.escape(key)}"], .np-g-link[data-to="${CSS.escape(key)}"]`);
      g.addEventListener('pointerenter', () => mine().forEach((x) => x.addClass('is-hot')));
      g.addEventListener('pointerleave', () => mine().forEach((x) => x.removeClass('is-hot')));
    }
    if ((b.task || b.project) && onBar) {
      g.addClass('is-task');
      clickable(g, { label: planBarLabel(name, b, lay.relative) }); // review R8.1, R8.3: keyboard, and the bar says what it is
      g.addEventListener('click', (e) => onBar(e, b));
      if (onMenu)
        g.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          onMenu(e, b);
        });
    }
  }
  // the arrows' click areas, above the rows (whose own click area spans the whole width): wide and see-through
  if (onLink)
    for (const l of arrows) {
      const hit = svg.createSvg('path', { cls: 'np-g-link-hit', attr: { d: l.d, fill: 'none' } });
      hit.setAttr('style', 'stroke: transparent; stroke-width: 9; cursor: pointer');
      hit.createSvg('title').textContent = `${planLinkSentence(l)}: click to remove the link`;
      clickable(hit).addEventListener('click', (e) => {
        e.stopPropagation();
        onLink(e, l);
      });
    }
  // today in the accent, not the overdue red (review R8.9)
  if (lay.today != null) add('line', { x1: labelW + lay.today, y1: headH - 4, x2: labelW + lay.today, y2: lay.height }, 'stroke: var(--interactive-accent); stroke-width: 2; stroke-dasharray: 4 3');
  return svg;
}
