/* ---- Project plans (fork): the printable Report note ------------------------------------------------------------------
 * Report (Planning view) writes a snapshot of the plan into the reports folder (setting; empty: <base folder>/Reports),
 * or next to the project when that is chosen (plan-report-folder.js), keeping its customer and chosen properties
 * (plan-report-props.js):
 * a summary first (forecast, the Gantt chart as an SVG file the note embeds in the plan's colours, phases, people, what
 * needs attention, risks / issues / decisions, workload), then the detail: the project note itself up to the end of
 * the plan (plan-report-details.js), or the whole note with Report: full (named "… (full)"). Print it with
 * Obsidian's Export to PDF. Written only when you press Report, and refused while read-only is on; a second report on
 * the same day replaces that day's files. planReportText is pure (tested). */

const planCell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

/**
 * The report's Markdown (pure). r: { title, note (the project note's name), today, summary, forecast, baseline, svg
 * (file name), phases: [{ name, total, done, start, end, state }], attention: [text], marks: [{ sign, label, text, owner,
 * state }], crit: [{ id, text, start, end }], load: [text], people: planReportPeople(…), details (Markdown from planReportDetails) }
 */
function planReportText(r) {
  const L = [];
  const d = (x) => (x ? planShortDate(x) : '');
  L.push('---', `title: "Plan report: ${r.title.replace(/"/g, "'")}"`, `created: ${r.today}`, 'tags:', '  - plan-report', `project: "[[${r.note}]]"`, ...(r.props || []), '---', ''); // fork: props: the customer and copied properties (plan-report-props.js)
  L.push(`# Plan report: ${r.title}`, '');
  L.push(`Snapshot report generated on ${d(r.today)}`, '');
  L.push('## Summary', '');
  if (r.forecast) L.push(`- **Forecast:** ${r.forecast}${r.baseline ? ` ${r.baseline}` : ''}`);
  if (r.summary) L.push(`- **Tasks:** ${r.summary}`);
  if (r.crit.length) L.push(`- **Critical path:** ${r.crit.length} tasks, ${d(r.crit[0].start)} to ${d(r.crit[r.crit.length - 1].end)}`);
  if (r.holidays) L.push(`- **Holidays:** ${r.holidays}`);
  L.push('');
  if (r.svg) L.push('## Timeline', '', `![[${r.svg}]]`, '', '*Arrows: what waits for what (dashed: starts with / ends with). 2/4: steps done. Outlined bars: the critical path.*', '');
  if (r.phases.length) {
    L.push('## Phases', '', '| Phase | Done | Start | Finish | State |', '|---|---|---|---|---|');
    for (const p of r.phases) L.push(`| ${planCell(p.name)} | ${p.done}/${p.total} | ${d(p.start)} | ${d(p.end)} | ${planCell(p.state)} |`);
    L.push('');
  }
  if ((r.people || []).length) {
    const off = r.people.some((p) => p.off); // a Time off column only when someone has time off in the plan
    L.push('## People', '', `| Person | Open tasks | Done | Days of open work | Phases |${off ? ' Time off |' : ''}`, `|---|---|---|---|---|${off ? '---|' : ''}`);
    for (const p of r.people) L.push(`| ${planCell(p.name)} | ${p.open} | ${p.done} | ${p.days} | ${planCell(p.phases.join(', '))} |${off ? ` ${planCell(p.off)} |` : ''}`);
    L.push('', '*People named as a task owner ([owner:: …]).*', '');
  }
  L.push('## Needs attention', '');
  if (r.attention.length) for (const a of r.attention) L.push(`- ${a}`);
  else L.push('Nothing overdue, blocked or late.');
  L.push('');
  if (r.marks.length) {
    L.push('## Risks, issues and decisions', '');
    for (const m of r.marks) L.push(`- ${m.sign} **${m.label}:** ${m.text}${m.owner ? ` (${m.owner})` : ''} · ${m.state}`);
    L.push('');
  }
  if (r.load.length) {
    L.push('## Workload', '');
    for (const l of r.load) L.push(`- ${l}`);
    L.push('');
  }
  if (r.details) L.push('## Project details', '', r.details, ''); // the snapshot line at the top says when
  return L.join('\n');
}

Object.assign(PlanView.prototype, {
  /** The report's contents, from the plan as the view has it (real dates when the project has a started date). */
  reportData(svgName, noteText = '', full = false) {
    const today = this.today;
    const plan = this.dated || planGanttText(this.tasks, { weeks: true, today });
    const { byId } = planIndex(this.tasks);
    const bars = new Map(plan.bars.filter((b) => b.task).map((b) => [b.task, b]));
    const own = this.tasks.filter((t) => !t.external);
    const label = (st) => PLAN_STATE_LABEL[st] || st;
    const phases = [];
    for (const t of own) {
      if (planIsParent(t)) continue; // counted through its subtasks (1.13.0)
      const name = t.phase || 'Tasks';
      let p = phases.find((x) => x.name === name);
      if (!p) phases.push((p = { name, total: 0, done: 0, start: null, end: null, kinds: [] }));
      const b = bars.get(t);
      p.total++;
      if (planClosed(t)) p.done++;
      if (b && (!p.start || b.start < p.start)) p.start = b.start;
      if (b && (!p.end || b.end > p.end)) p.end = b.end;
      if (b) p.kinds.push(b.kind);
    }
    const worst = (kinds) => PLAN_KINDS.find(([k]) => k === (PLAN_WORST.find((w) => kinds.includes(w)) || 'ready'))[1];
    const attention = [];
    for (const t of own) {
      if (planIsParent(t)) continue; // its subtasks say what needs attention
      const st = planState(t, byId, today);
      const name = planText(t.raw);
      const b = bars.get(t);
      if (planOverdue(t, today)) attention.push(`**Overdue:** ${name} (📅 ${planShortDate(t.due)})`);
      else if (b && b.late === 'forecast') attention.push(`**Will be late:** ${name} (forecast ${planShortDate(b.end)}, 📅 ${planShortDate(t.due)})`);
      else if (st === 'blocked') attention.push(`**Blocked:** ${name}, ${planBlockedText(t, byId, today)}`);
      if (b && b.lateStart) attention.push(`**Late start:** ${name} (${t.start ? '🛫' : '⏳'} ${planShortDate(t.start || t.scheduled)})`);
    }
    for (const w of planWarnings(this.tasks, this.ends, today)) attention.push(`**Schedule:** ${w.text}`);
    if (this.dated && planHolidayGap(this.dated.end)) attention.push(`**Holidays:** ${planHolidayGap(this.dated.end)}`);
    for (const t of own.filter(planStepsDone)) attention.push(`**Steps done:** ${planText(t.raw)}: all ${t.steps.total} steps are ticked, the task isn't`);
    for (const p of planProblems(this.tasks, plan.sched)) attention.unshift(`**Plan:** ${p.text}`); // broken links first: they make the dates unreliable
    if (this.dated && this.dated.late) attention.unshift(`**Late:** ${planForecastText(this.dated.end, this.due, this.dated.late)}`);
    const marks = [];
    for (const t of own)
      for (const [k, sign, lab] of PLAN_MARKS) if ((t.marks || []).includes(k)) marks.push({ sign, label: lab, text: planText(t.raw), owner: (t.owners || []).map((o) => o.name).join(', '), state: label(planState(t, byId, today)) });
    const crit = plan.sched.rows.filter((r) => r.crit && !r.task.external && !planClosed(r.task)).map((r) => ({ id: r.task.id, text: planText(r.task.raw), start: (bars.get(r.task) || {}).start, end: (bars.get(r.task) || {}).end }));
    return {
      title: planScopeTitle(this.plan),
      props: this.reportProps(),
      note: (this.scopeFile() || { basename: planScopeTitle(this.plan) }).basename,
      today,
      summary: planSummaryText(planCounts(this.tasks, today)) + (planMarkText(this.tasks) ? ` · ${planMarkText(this.tasks)}` : ''),
      forecast: this.dated ? planForecastText(this.dated.end, this.due, this.dated.late) : `about ${Math.ceil(plan.sched.length / 5)} weeks of work (no started date, so no dates)`,
      baseline: (this.forecastSummary().match(/\((?:[+-]?\d+ since|as) the baseline[^)]*\)/) || [''])[0],
      svg: svgName,
      phases: phases.map((p) => ({ name: p.name, total: p.total, done: p.done, start: p.start, end: p.end, state: p.done === p.total ? 'Done' : worst(p.kinds) })),
      attention,
      marks,
      crit,
      load: this.loadLines(plan.sched, !!this.dated),
      // people and the plan's days off, from its first day to its forecast finish (real dates only)
      people: planReportPeople(own).map((p) => ({ ...p, off: this.dated ? planLeaveText(planLeaveFor(this.tasks.leave, p), planWorkdays(this.base, 0), this.dated.end || this.today) : '' })),
      holidays: this.dated ? planDaysOffText(planDaysOff(planWorkdays(this.base, 0), this.dated.end || this.today)) : '',
      full,
      // concise: up to the end of the plan; full: the whole note
      details: noteText ? planReportDetails(noteText, { note: (this.scopeFile() || {}).basename || '', lastLine: full ? null : own.filter((t) => t.file === this.scopeFile()).reduce((m, t) => (t.line > m ? t.line : m), -1), taskTags: NEON_PLAN.taskTag }) : '',
    };
  },
  /** The Gantt for the report: every task (no filter), drawn off screen, as SVG text with the colours written in. */
  reportSvg() {
    const g = this.dated ? planGanttText(this.tasks, { base: this.base, today: this.today, due: this.due }) : planGanttText(this.tasks, { weeks: true, today: this.today });
    const lay = planGanttLayout(g.rows, { today: this.today, relative: g.relative, width: 1100, labelW: 340, minDay: 2 });
    if (!lay) return '';
    const host = document.body.createDiv({ attr: { style: 'position:absolute;left:-20000px;top:0;' } });
    try {
      // as on screen: the dependency arrows, and each task's steps (2/4, with the progress line in its bar)
      const svg = planDrawGantt(host, lay, { colours: planColourMap(), links: true });
      return planSvgText(svg);
    } finally {
      host.remove();
    }
  },
  /** Report: concise (the project note up to the end of the plan) or full (the whole note). */
  reportMenu(e) {
    const m = new Menu();
    m.addItem((i) => i.setTitle('Report: concise').setIcon('file-output').onClick(() => this.writeReport(false)));
    m.addItem((i) => i.setTitle('Report: full (the whole project note)').setIcon('file-text').onClick(() => this.writeReport(true)));
    const r = this.reportBtn.getBoundingClientRect(); // under the button (also from the keyboard)
    m.showAtPosition({ x: r.left, y: r.bottom });
  },
  /** Write the report note and its chart into the reports folder, then open it. full: the whole project note. */
  async writeReport(full = false) {
    planUseCalendar(this.tasks);
    const folder = this.reportFolder(); // the reports folder, or next to the project (plan-report-folder.js)
    const base = `${safeName(planScopeTitle(this.plan))} – plan ${this.today}`;
    const svgName = `${base}.svg`; // the same chart for both
    const mdName = `${base}${full ? ' (full)' : ''}.md`;
    const svgText = this.reportSvg();
    const own = this.scopeFile();
    const md = planReportText(this.reportData(svgText ? svgName : '', own ? await this.app.vault.cachedRead(own) : '', full));
    try {
      await ensureFolder(this.app, folder);
      const put = async (name, text) => {
        const path = normalizePath(`${folder}/${name}`);
        const f = this.app.vault.getAbstractFileByPath(path);
        if (f instanceof TFile) await this.app.vault.process(f, () => text); // today's report again: replaced
        else await this.app.vault.create(path, text);
        return this.app.vault.getAbstractFileByPath(path);
      };
      if (svgText) await put(svgName, svgText);
      const note = await put(mdName, md);
      if (note instanceof TFile) await openInTab(this.app, note); // its own tab, in front
      new Notice('Report saved. To print it: ⋯ menu (or the command palette) → Export to PDF.', 6000);
    } catch (e) {
      if (!(e && e.neonReadOnly)) {
        console.error('Planning: could not write the report', e);
        new Notice('Could not write the report. Details in the console.');
      }
    }
  },
});
