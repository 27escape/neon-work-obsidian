/* ---- Planning's colours (fork, 1.13.0): fixed, never the theme's ------------------------------------------------
 * A theme's colours carry no meaning for a plan, so Planning keeps its own. The fill says what state a task is in;
 * lateness is drawn on top as a mark (an amber flag for a late start, a red tick for "will be late", a red outline and
 * hatching for overdue), so a late task still shows its state, and red only ever means late. Risk, issue and decision
 * markers are drawn in ink (the text colour), so colour is kept for state and lateness. The theme is used only for
 * ink and neutrals (text, background), for contrast in light and dark mode, never for meaning. Used by the Planning
 * view (Gantt, List, Board, Graph, report, editor) and both timelines (Projects and Tasks). */

// task states in the order the legend shows them: [kind, label, fill]
const PLAN_KINDS = [
  ['ready', 'Ready to start', '#93bfec'],
  ['waiting', 'Waiting on earlier tasks', '#ecc94b'],
  ['blocked', 'Blocked', '#e8871e'], // hatched as well, so it doesn't rest on colour alone
  ['doing', 'In progress', '#2f6fca'],
  ['paused', 'Paused', '#9a9a9a'],
  ['done', 'Done', '#2e9e5b'],
  ['cancelled', 'Cancelled', '#9a9a9a'], // an outline only
  ['outside', 'Outside this project', '#cfcfcf'],
  ['date', 'Project date', '#5f5e5a'], // the forecast finish and due date of the whole project
];

// lateness, drawn on top of the state: [late, label, colour]
const PLAN_LATE = [
  ['start', 'Late start', '#e0a100'], // not started, its 🛫 or ⏳ date has passed: an amber flag at the bar's start
  ['forecast', 'Will be late', '#d93b3b'], // the schedule finishes it after its 📅 date, not due yet: a red tick at the end
  ['overdue', 'Overdue', '#d93b3b'], // still open after its 📅 date: a red outline and red hatching
];

// markers for tasks tagged #risk, #issue or #decision: a sign before the name and a dashed outline, in ink
const PLAN_MARKS = [
  ['risk', '⚠', 'Risk'],
  ['issue', '‼', 'Issue'],
  ['decision', '⚖', 'Decision'],
];

/** Kinds drawn hatched as well as coloured (review R8.3); overdue is hatched too, in red, as a lateness mark. */
const PLAN_HATCHED = new Set(['blocked']);
/** Kinds whose fill is dark enough for white text. */
const PLAN_DARK = new Set(['doing', 'done', 'date']);

/** #rrggbb from #rgb, #rrggbb, rgb() or rgba() (alpha dropped), else null (pure). */
function planToHex(c) {
  const s = String(c || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) return ('#' + s.slice(1).replace(/./g, '$&$&')).toLowerCase();
  const m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (!m) return null;
  return '#' + m.slice(1, 4).map((v) => Math.max(0, Math.min(255, Math.round(+v))).toString(16).padStart(2, '0')).join('');
}

/** A theme variable as #rrggbb (Mermaid's classDef can't take rgb() or hsl()); for ink and neutrals only. */
function planCssHex(name, fallback) {
  const v = getComputedStyle(document.body).getPropertyValue(name).trim();
  let hex = planToHex(v);
  if (!hex && v) {
    const probe = document.body.createDiv({ attr: { style: 'display:none' } });
    probe.style.color = v;
    hex = planToHex(getComputedStyle(probe).color);
    probe.remove();
  }
  return hex || fallback;
}

/** #rrggbb between two colours: share of b (0–1). Pure. */
function planMix(a, b, share) {
  const n = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(n(a, i) * (1 - share) + n(b, i) * share).toString(16).padStart(2, '0')).join('');
}

/** The fill of a state, as #rrggbb (pure): fixed, whatever the theme. Unknown kinds: ready's. */
function planColour(kind) {
  return (PLAN_KINDS.find((k) => k[0] === kind) || PLAN_KINDS[0])[2];
}

/** The colour of a lateness mark (pure). */
const planLateColour = (late) => (PLAN_LATE.find((l) => l[0] === late) || PLAN_LATE[2])[2];

/** Text colour on a state's fill (pure): white on the dark fills, near-black on the rest. */
const planInk = (kind) => (PLAN_DARK.has(kind) ? '#ffffff' : '#1a1a1a');

/**
 * Every colour the charts use, as #rrggbb: the states (by kind), the lateness marks (late-start, late-forecast,
 * late-overdue), and ink: the critical path's outline and the risk / issue / decision markers (edge).
 */
function planColourMap() {
  return Object.assign(
    Object.fromEntries(PLAN_KINDS.map(([k, , c]) => [k, c])),
    Object.fromEntries(PLAN_LATE.map(([k, , c]) => [`late-${k}`, c])),
    { edge: planCssHex('--text-normal', '#222222'), bg: planCssHex('--background-primary', '#ffffff') },
  );
}

/**
 * How late a task is (pure): 'overdue' (open after its 📅 date, or in progress and planned to finish before today),
 * 'forecast' (will be late: the schedule finishes it after its 📅 date, which hasn't come yet) or null. Done,
 * cancelled, paused and other projects' tasks are never late. finish: the bar's last day (real dates) or null.
 */
function planBarLate(t, state, today, finish = null) {
  if (!today || t.external || state === 'done' || state === 'paused' || t.status === 'cancelled' || t.status === 'done') return null;
  if ((t.due && t.due < today) || (state === 'doing' && finish && finish < today)) return 'overdue';
  if (t.due && finish && finish > t.due) return 'forecast';
  return null;
}

/** A late start (pure): not started yet, and its 🛫 start or ⏳ scheduled date has passed. */
function planLateStart(t, state, today) {
  if (!today || t.external || t.status !== 'todo' || state === 'paused' || t.milestone) return false;
  const from = t.start || t.scheduled;
  return !!(from && from < today);
}

/**
 * The tasks whose place follows from a real date (pure, 1.14.0): a task with a 🛫, ⏳ or 📅 date of its own, a parent
 * with a 🛫 or ⏳, or a finished task (its dates happened); then, as far as it goes, every task that waits for one of
 * them, through ⛔, run-alongside links, the order of plan-order: sequence, or a parent's own links. Waiting for a
 * summary counts once everything under it is anchored. A Set of tasks.
 */
function planAnchored(tasks) {
  const { byId } = planIndex(tasks);
  const up = (t) => (typeof planAncestors === 'function' ? planAncestors(t) : []);
  const set = new Set(tasks.filter((t) => planClosed(t) || t.start || t.scheduled || t.due || up(t).some((a) => a.start || a.scheduled)));
  const firm = (x) => set.has(x) || (typeof planIsParent === 'function' && planIsParent(x) && planLeaves(x).every((l) => set.has(l)));
  const before = (t) => [t, ...up(t)].flatMap((a) => [...a.deps.map((d) => byId.get(d)), ...(a.links || []).map((l) => byId.get(l.id)), ...(a.after || [])]).filter(Boolean);
  for (let grew = true, pass = 0; grew && pass <= tasks.length; pass++) {
    grew = false;
    for (const t of tasks)
      if (!set.has(t) && before(t).some(firm)) {
        set.add(t);
        grew = true;
      }
  }
  return set;
}

/**
 * Not planned yet (pure, 1.13.2): an open task whose place is only the schedule's guess (from today, after what it
 * waits for): with `anchored` (planAnchored, 1.14.0), one not in it; without, one with no 🛫, ⏳ or 📅 date of its own
 * nor a parent with a 🛫 or ⏳. Its row is hatched in grey. Summaries, paused, finished and other projects' tasks
 * never count.
 */
function planUnplanned(t, anchored = null) {
  if (!t || t.external || planClosed(t) || t.status === 'paused' || (typeof planIsParent === 'function' && planIsParent(t))) return false;
  if (anchored) return !anchored.has(t);
  // a parent's 🛫 or ⏳ places what is under it, so a subtask of a dated task is planned
  const up = typeof planAncestors === 'function' ? planAncestors(t) : [];
  return ![t, ...up].some((x) => x.start || x.scheduled) && !t.due;
}

/** What a bar's lateness says in its tooltip and to a screen reader (pure): 'overdue', 'will be late', 'late start'. */
function planLateText(b) {
  return [b.late === 'overdue' ? 'overdue' : b.late === 'forecast' ? 'will be late' : '', b.lateStart ? 'late start' : '', b.unplanned ? 'no dates yet' : ''].filter(Boolean).join(', ');
}

/**
 * Colour an element as a bar of that kind (board cards, list chips, editor dots): the state's fill and ink, and
 * classes for the lateness marks (drawn by styles-plan-colours.css). bar: { late, lateStart } or null.
 */
function planFill(el, kind, bar = null) {
  const c = planColour(kind);
  el.addClass('np-fill', `np-k-${kind}`);
  if (kind === 'cancelled') {
    el.style.backgroundColor = 'transparent';
    el.style.borderColor = c;
    el.style.color = 'var(--text-muted)';
  } else {
    el.style.backgroundColor = c;
    el.style.borderColor = c;
    el.style.color = planInk(kind);
  }
  if (bar && bar.late) el.addClass(`np-late-${bar.late}`);
  if (bar && bar.lateStart) el.addClass('np-late-start');
  if (bar && bar.unplanned) el.addClass('np-unplanned');
}

/**
 * The colour key: a swatch for each state in `kinds` and each lateness mark in `lates`, in the legend's order.
 * labels: { kind: text } to name a state differently (the Projects timeline says "Closed" for done).
 */
function planLegend(el, kinds, lates = [], labels = {}) {
  const ks = new Set(kinds);
  const ls = new Set(lates);
  for (const [kind, label, fill] of PLAN_KINDS) {
    if (!ks.has(kind)) continue;
    const item = el.createSpan('np-key');
    const sw = item.createSpan({ cls: ['np-swatch', `np-k-${kind}`] });
    if (PLAN_HATCHED.has(kind)) sw.addClass('is-hatched');
    if (kind === 'cancelled') sw.style.border = `1.5px solid ${fill}`;
    else sw.style.backgroundColor = fill;
    item.createSpan({ text: labels[kind] || label });
  }
  for (const [late, label] of PLAN_LATE) {
    if (!ls.has(late)) continue;
    const item = el.createSpan('np-key');
    item.createSpan({ cls: ['np-swatch', 'np-swatch-late', `is-${late}`] });
    item.createSpan({ text: labels[`late-${late}`] || label });
  }
}

/** The states and lateness marks a set of bars uses, for the legend (pure): { kinds, lates }. */
function planLegendUse(bars) {
  const lates = new Set();
  for (const b of bars) {
    if (b.late) lates.add(b.late);
    if (b.lateStart) lates.add('start');
  }
  return { kinds: new Set(bars.map((b) => b.kind)), lates };
}
