/* ---- Project plans (fork): the dependency graph (Mermaid flowchart) -----------------------------------------------
 * One box per task, an arrow from each task to the tasks that depend on it, one group per phase, outside tasks in
 * their own group. Boxes take the bar colours (planBarKind); thick arrows join the critical path. Clicking a box
 * opens the task's line. Colours are written into the text, so a copied or saved graph keeps them. */

/** Text for a box: quotes and brackets Mermaid would read as syntax swapped out, clipped. */
const planNodeLabel = (t, max = 40) => {
  const who = t.owners ? planOwnerShort(t) : '';
  const mark = t.marks ? planMark(t) : null;
  const text = planClip(((mark ? `${mark[1]} ` : '') + (t.external ? '↗ ' : '') + planText(t.raw)).replace(/"/g, "'").replace(/[[\]{}<>|]/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled', max);
  return who ? `${text} · ${who}` : text;
};

/**
 * { text, nodes: [{ id, task }] }. kinds: Map task → bar kind; lates: Map task → { late, lateStart }; colours:
 * planColourMap() (fixed state and lateness colours, edge: ink); edge: colour of the
 * critical path's outline. sched: planSchedule(tasks) (its rows give the critical path).
 */
function planGraphText(tasks, sched, { kinds = new Map(), lates = new Map(), colours = {}, edge = '#222222', dir = 'TB', phases = true, show = null } = {}) {
  const { byId } = planIndex(tasks);
  const crit = new Map(sched.rows.map((r) => [r.task, r]));
  const ids = new Map(tasks.map((t, i) => [t, `n${i + 1}`]));
  const lines = [`flowchart ${dir}`];
  const groups = new Map();
  for (const t of tasks) {
    const k = t.external ? PLAN_OUTSIDE : t.phase || 'Tasks';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  if (groups.has(PLAN_OUTSIDE)) {
    const out = groups.get(PLAN_OUTSIDE);
    groups.delete(PLAN_OUTSIDE);
    groups.set(PLAN_OUTSIDE, out);
  }
  let g = 0;
  for (const [name, list] of groups) {
    if (phases) lines.push(`  subgraph s${++g}["${planNodeLabel({ raw: name }, 60)}"]`);
    // a summary (1.13.0) is a box round its subtasks (a subgraph with the task's own id, so arrows can reach it)
    const put = (t, pad) => {
      if (!planIsParent(t)) return void lines.push(`${pad}${ids.get(t)}["${planNodeLabel(t)}"]`);
      lines.push(`${pad}subgraph ${ids.get(t)}["${planNodeLabel(t)}"]`);
      for (const c of t.children) if (list.includes(c)) put(c, `${pad}  `);
      lines.push(`${pad}end`);
    };
    for (const t of list) if (!t.parent || !list.includes(t.parent)) put(t, phases ? '    ' : '  ');
    if (phases) lines.push('  end');
  }
  const onPath = (a, b) => {
    const ra = crit.get(a);
    const rb = crit.get(b);
    return ra && rb && ra.crit && rb.crit && !planClosed(b) && !a.external && !b.external && ra.ef === rb.es;
  };
  for (const t of tasks)
    for (const d of t.deps) {
      const from = byId.get(d);
      if (from && !planRelated(from, t)) lines.push(`  ${ids.get(from)} ${onPath(from, t) ? '==>' : '-->'} ${ids.get(t)}`);
    }
  // run-alongside links: dotted, labelled
  for (const t of tasks)
    for (const l of t.links || []) {
      const from = byId.get(l.id);
      if (from && !planRelated(from, t)) lines.push(`  ${ids.get(from)} -.->|${l.type === 'ss' ? 'starts with' : 'ends with'}${l.lag ? ` +${l.lag}d` : ''}| ${ids.get(t)}`);
    }
  // colours and outlines go on the task boxes; a summary's box is a group, drawn plainly
  const boxes = tasks.filter((t) => !planIsParent(t));
  const byKind = new Map();
  for (const t of boxes) {
    const k = kinds.get(t) || 'ready';
    if (!byKind.has(k)) byKind.set(k, []);
    byKind.get(k).push(ids.get(t));
  }
  for (const [k, list] of byKind) {
    const fill = colours[k] || '#888888';
    // cancelled: an outline only, in the text colour; 2.0: the rest a pale tint of the state's colour, outlined in it,
    // with the theme's text, so the words read clearly (as the board's cards; Kevin, 16 Dec)
    const tint = planMix(fill, colours.bg || '#ffffff', 0.85);
    lines.push(k === 'cancelled' ? `  classDef ${k} fill:none,stroke:${fill},color:${edge}` : `  classDef ${k} fill:${tint},stroke:${fill},stroke-width:2px,color:${edge}`, `  class ${list.join(',')} ${k}`);
  }
  const critIds = sched.rows.filter((r) => r.crit && !r.task.external && !planClosed(r.task) && !planIsParent(r.task)).map((r) => ids.get(r.task));
  if (critIds.length) lines.push(`  classDef crit stroke:${edge},stroke-width:3px`, `  class ${critIds.join(',')} crit`);
  // markers in ink, dashed; then lateness, which wins the outline: overdue and will be late red (will be late
  // dotted), a late start amber
  for (const [k] of PLAN_MARKS) {
    const list = boxes.filter((t) => (t.marks || []).includes(k)).map((t) => ids.get(t));
    if (list.length) lines.push(`  classDef ${k} stroke:${edge},stroke-width:3px,stroke-dasharray:6 3`, `  class ${list.join(',')} ${k}`);
  }
  const lateOf = (t) => lates.get(t) || {};
  for (const [cls, pick, style] of [
    ['lateStart', (x) => x.lateStart, `stroke:${colours['late-start'] || '#e0a100'},stroke-width:3px`],
    ['lateForecast', (x) => x.late === 'forecast', `stroke:${colours['late-forecast'] || '#d93b3b'},stroke-width:3px,stroke-dasharray:3 3`],
    ['lateOverdue', (x) => x.late === 'overdue', `stroke:${colours['late-overdue'] || '#d93b3b'},stroke-width:3px`],
  ]) {
    const list = boxes.filter((t) => pick(lateOf(t))).map((t) => ids.get(t));
    if (list.length) lines.push(`  classDef ${cls} ${style}`, `  class ${list.join(',')} ${cls}`);
  }
  const dim = show ? boxes.filter((t) => !show(t)).map((t) => ids.get(t)) : [];
  if (dim.length) lines.push('  classDef dim opacity:0.25', `  class ${dim.join(',')} dim`); // not this person's: greyed
  return { text: tasks.length ? lines.join('\n') : '', nodes: boxes.map((t) => ({ id: ids.get(t), task: t })) };
}

/** Graph layout saved with the tab: Down / Across and phase groups. Older tabs also saved `fit` (the Fit / Full size
 * buttons, removed: Mermaid never drew wider than full size, so they barely differed); it is dropped. */
function planGraphState(saved) {
  const s = saved && typeof saved === 'object' ? saved : {};
  return { dir: s.dir === 'LR' ? 'LR' : 'TB', phases: s.phases === true };
}

Object.assign(PlanView.prototype, {
  /** Draw the graph and make each box open its task. */
  renderGraph(sched) {
    const colours = planColourMap();
    const edge = colours.edge;
    const { dir, phases } = this.graph;
    const { text, nodes } = planGraphText(this.tasks, sched, { kinds: this.kinds, lates: this.lates, colours, edge, dir, phases, show: this.who ? (t) => this.shows(t) : null });
    const chart = this.bodyEl.createDiv('np-chart np-graph');
    renderMermaid(this.app, chart, text, this).then(() => this.linkNodes(chart, nodes));
  },
  /** Boxes open their task; the drawing keeps its own size (the pane scrolls) rather than shrinking to fit. */
  async linkNodes(chart, nodes) {
    let svg = chart.querySelector('svg');
    for (let i = 0; !svg && i < 30 && chart.isConnected; i++) {
      await new Promise((r) => window.setTimeout(r, 100));
      svg = chart.querySelector('svg');
    }
    if (!svg) return;
    const vb = svg.viewBox && svg.viewBox.baseVal;
    if (vb && vb.width) {
      svg.style.maxWidth = 'none';
      svg.style.width = `${Math.ceil(vb.width)}px`;
      svg.style.height = `${Math.ceil(vb.height)}px`;
    }
    for (const { id, task } of nodes) {
      // Mermaid names a box …-flowchart-n3-…; Pele (Obsidian's engine now) marks it data-id="n3"
      const g = svg.querySelector(`[data-id="${id}"], g.node[id*="-flowchart-${id}-"], g.node[id^="flowchart-${id}-"]`);
      if (!g) continue;
      g.addClass('np-node');
      clickable(g).addEventListener('click', (e) => this.openTask(e, task));
      g.addEventListener('contextmenu', (e) => this.taskMenu(e, task));
    }
  },
});
