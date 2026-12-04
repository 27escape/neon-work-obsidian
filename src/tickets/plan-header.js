/* ---- Project plans (fork): the Planning view's header (1.11.2, review R8.8) ----------------------------------------
 * The summary as short chips (counts, markers, the forecast) instead of one long sentence; the problems and
 * suggestions folded under one line when there are two or more; the colour key. Split from plan-view.js. */

/** The summary's chips (pure): [{ text, cls, title }]. c: planCounts; marks: planMarkText; forecast: forecastSummary. */
function planSummaryChips(c, marks = '', forecast = '') {
  const out = [];
  if (c && c.total) {
    const add = (n, text, cls = '') => n && out.push({ text: `${n} ${text}`, cls });
    add(c.overdue, 'overdue', 'is-bad');
    add(c.week, 'due this week', 'is-warn');
    add(c.blocked, 'blocked', 'is-bad');
    add(c.ready, 'ready');
    add(c.doing, 'in progress');
    add(c.waiting, 'waiting');
    add(c.paused, 'paused');
    out.push({ text: `${c.done}/${c.total} done`, cls: c.done === c.total ? 'is-good' : '' });
  }
  for (const m of String(marks || '').split(' · ').filter(Boolean)) out.push({ text: m, cls: 'is-mark' });
  if (forecast) {
    // the baseline note in brackets goes to the tooltip: the chip stays short
    const i = forecast.indexOf(' (');
    out.push({ text: i > 0 ? forecast.slice(0, i) : forecast, cls: 'is-forecast', title: i > 0 ? forecast.slice(i + 2, -1) : '' });
  }
  return out;
}

Object.assign(PlanView.prototype, {
  renderSummary(own, sched) {
    const el = this.sumEl;
    el.empty();
    const forecast = own.length ? this.forecastSummary() || `about ${Math.ceil(sched.length / 5)} weeks of work` : '';
    for (const ch of planSummaryChips(planCounts(this.tasks, this.today), planMarkText(this.tasks), forecast)) {
      const s = el.createSpan({ cls: ch.cls ? ['np-sum-chip', ch.cls] : 'np-sum-chip', text: ch.text });
      if (ch.title) tip(s, ch.title);
    }
    el.toggleClass('is-late', !!(this.dated && this.dated.late));
  },
  /** Colour key for the kinds in this plan; outlined bars are on the critical path. */
  renderLegend(bars) {
    const used = new Set(bars.map((b) => b.kind));
    const el = this.bodyEl.createDiv('np-legend');
    for (const [kind, label] of PLAN_KINDS) {
      if (!used.has(kind)) continue;
      const item = el.createSpan('np-key');
      const sw = item.createSpan({ cls: PLAN_HATCHED.has(kind) ? ['np-swatch', 'is-hatched'] : 'np-swatch' });
      sw.style.backgroundColor = planColour(kind);
      item.createSpan({ text: label });
    }
    if (this.mode === 'gantt' && bars.some((b) => b.crit)) el.createSpan({ cls: 'np-key np-key-crit', text: 'Outlined: critical path' });
    if (this.mode === 'gantt' && !this.weeks) el.createSpan({ cls: 'np-key np-key-today', text: 'Dashed line: today' });
    if (this.mode === 'graph' && bars.some((b) => b.crit)) el.createSpan({ cls: 'np-key np-key-crit', text: 'Outlined, thick arrows: critical path' });
    for (const [k, sign, label, v, fb] of PLAN_MARKS) {
      if (!bars.some((b) => b.mark === k)) continue;
      const item = el.createSpan({ cls: 'np-key np-key-mark', text: `${sign} ${label}` });
      item.style.borderColor = planCssHex(v, fb);
    }
  },
  renderIssues(sched) {
    this.issuesEl.empty();
    let el = this.issuesEl;
    // each line: its text, and the task to open in its note when clicked (the line to fix)
    const lines = planProblems(this.tasks, sched).map((p) => ({ text: p.text, task: p.task }));
    // every step ticked but the task isn't: offer to tick it (never done by itself)
    for (const t of this.tasks.filter((x) => !x.external && planStepsDone(x)))
      lines.push({ text: `${planProblemName(t)}: all ${t.steps.total} step${t.steps.total === 1 ? ' is' : 's are'} done. Mark it done?`, act: () => this.moveTask(t, 'x'), title: 'Tick the task (with today’s ✅ date)' });
    lines.push(...this.loadLines(sched).map((text) => ({ text })));
    const gap = this.dated ? planHolidayGap(this.dated.end) : ''; // the Public holidays note doesn't reach the plan's end
    if (gap) lines.push({ text: gap });
    for (const w of planWeekendDates(this.tasks)) lines.push({ text: `${w.task.id || planClip(planText(w.task.raw), 30)}: ${w.sign} ${planShortDate(w.date)} is not a working day (${w.day})`, task: w.task });
    // schedule warnings: a handful here, the rest counted (the List shows them on each task)
    const warn = planWarnings(this.tasks, this.ends, this.today);
    lines.push(...warn.slice(0, 5).map((w) => ({ text: w.text, task: w.task })));
    if (warn.length > 5) lines.push({ text: `${warn.length - 5} more schedule warnings: see the List` });
    this.warnings = new Map();
    for (const w of warn) this.warnings.set(w.task, [...(this.warnings.get(w.task) || []), w.text]);
    // review R8.8: two or more fold under one line, so the chart stays near the top; open or shut is remembered
    if (lines.length > 1) {
      const fold = el.createEl('details', { cls: 'np-issues-fold' });
      fold.open = !!this.issuesOpen;
      const bad = lines.filter((l) => !l.act).length;
      fold.createEl('summary', { text: bad ? `⚠ ${bad} thing${bad === 1 ? '' : 's'} to look at${lines.length > bad ? ` · ✓ ${lines.length - bad} suggestion${lines.length - bad === 1 ? '' : 's'}` : ''}` : `✓ ${lines.length} suggestions` });
      fold.addEventListener('toggle', () => (this.issuesOpen = fold.open));
      el = fold;
    }
    for (const l of lines) {
      const d = el.createDiv({ cls: `np-issue${l.act ? ' is-offer' : ''}`, text: `${l.act ? '✓' : '⚠'} ${l.text}` });
      if (l.act) {
        d.addClass('is-link');
        tip(d, l.title);
        clickable(d).addEventListener('click', l.act);
        continue;
      }
      const t = l.task;
      if (!t || !t.file) continue;
      d.addClass('is-link');
      tip(d, `Open ${t.file.basename} at this task`);
      clickable(d).addEventListener('click', (e) => openFile(this.app, t.file, e, t.line)), hoverPreview(this.app, d, t.file, t.line);
    }
    if (this.tasks.some((t) => !t.external && /\{\{\s*prefix\s*\}\}/.test(t.raw))) {
      // made from the plan template outside New project: its ids still read {{prefix}}-1
      const d = this.issuesEl.createDiv({ cls: 'np-issue', text: '⚠ This plan’s ids still read {{prefix}}: ' });
      button(d, { icon: 'wand', text: 'Fill in ids', cls: 'np-fill', onClick: () => this.fillPrefix() });
    }
  },
});
