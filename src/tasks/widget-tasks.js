/* ---- The Tasks card (1.15.1: merged with Next 7 days) ------------------------------------------------------------
 * Two views, switched by the 7 days / All button (remembered on each device; 7 days first):
 * - 7 days: open tasks past their due date (oldest first), then today and the six days after it: every 🛫 start,
 *   ⏳ scheduled, 📅 due and (with show done) ✅ done date, one row each, from the Projects module's Calendar data
 *   ('calendar' service: project tasks with their Planning state), else from this module's own tasks.
 * - All: every open task, dated or not, as before (Overdue / Today / Later; Todo's tasks have their own card).
 * Both: each row has the Calendar's marker in Planning's colours (src/shared/cal-marks.js), its tick box and pencil;
 * the filter picks all tasks, project tasks or non-project tasks, and (7 days) whether to show done ones. */

const TASKS_CARD_STORE = 'neon-work-tasks-card';
/** The card's choices from what this device saved (pure): { view: '7' | 'all', which, done }. */
function tasksCardPrefs(v) {
  return { view: v && v.view === 'all' ? 'all' : '7', which: v && ['projects', 'other'].includes(v.which) ? v.which : 'all', done: !!(v && v.done) };
}
const tasksWhich = (which, project) => which === 'all' || (which === 'projects') === !!project;
/**
 * The All view's rows (pure): the open tasks (not Todo's), each with its marker (calTaskMark) and, for a project's,
 * the project's name and plan. info: the Calendar data's Map "path:line" → { kind, project, scope } (may be null).
 */
function tasksAllItems(tasks, info, today, which = 'all', quiet = null) {
  const out = [];
  for (const t of tasks) {
    if (t.quick || !tasksWhich(which, t.project)) continue;
    if (t.project && quiet && quiet.has(t.file.path)) continue; // a paused or closed project's (tasksQuiet)
    const pt = planTask(`- [${t.box || ' '}] ${t.raw}`);
    if (!pt) continue;
    const inf = (info && info.get(`${t.file.path}:${t.line}`)) || null;
    const mark = calTaskMark(pt, inf ? inf.kind : calPlainKind(pt), today);
    if (mark) out.push({ ...t, mark, projectName: inf ? inf.project : '', scope: inf ? inf.scope : null });
  }
  return out;
}
/**
 * The card's quiet line (20 Dec, pure): how many open tasks belong to paused or closed projects, left off the card.
 * quiet: the Calendar data's Map path → project status (null without the Projects module: nothing is left out).
 * 0 when the filter shows only tasks outside projects. → { n, text }
 */
function tasksQuiet(tasks, quiet, which = 'all') {
  if (!quiet || which === 'other') return { n: 0, text: '' };
  const n = tasks.filter((t) => !t.quick && t.project && quiet.has(t.file.path)).length;
  return { n, text: n ? `${n} task${n === 1 ? '' : 's'} in paused or closed projects` : '' };
}
/** The 7 days view's entries without the Projects module (pure): the open tasks' dates, states from their checkbox. */
function tasksEntriesFrom(tasks, today) {
  const out = [];
  for (const t of tasks) {
    const pt = planTask(`- [${t.box || ' '}] ${t.raw}`);
    if (!pt) continue;
    for (const m of calMarkers(pt, calPlainKind(pt), today)) out.push({ ...m, key: `${t.file.path}:${t.line}`, text: t.display || t.raw, raw: t.raw, note: t.quick ? 'Todo' : t.file.basename, file: t.file, line: t.line, project: '' });
  }
  return out;
}

Object.assign(NeonTasks.prototype, {
  /* tasks widget --------------------------------------------------------- */
  mountTasks(card) {
    const body = card.body;
    // fork: tasks from across your notes; the Todo note has its own card (with the add box)
    body.addClass('is-list'); // a column, the list filling it (styles.css)
    const filterBar = body.createDiv('nd-filter-bar'); // 2.0: says when the list is filtered (calFilterMark)
    const list = body.createDiv('nt-list');
    const prefs = tasksCardPrefs(calLoadPrefs(this.app, TASKS_CARD_STORE));
    const save = () => calSavePrefs(this.app, TASKS_CARD_STORE, prefs);
    const viewBtn = button(card.actions, { text: '7 days', cls: 'nd-icon-btn nt-view-switch', title: 'Show the next 7 days, or all open tasks', onClick: () => ((prefs.view = prefs.view === '7' ? 'all' : '7'), save(), render()) });
    const filterBtn = button(card.actions, { icon: 'filter', cls: 'nd-icon-btn', title: 'Which tasks', onClick: (evt) => calFilterMenu(prefs, evt, () => (save(), render()), prefs.view === '7' ? 'Show done and cancelled' : '') });
    button(card.actions, { icon: 'calendar-days', cls: 'nd-icon-btn', title: 'Open this period’s daily / weekly note', onClick: async () => openFile(this.app, await ensureToday(this.app)) });
    const sub = card.head.querySelector('.nd-card-sub');
    let token = 0;
    let first = true; // the first draw shows rows without the "new" animation
    let count = 0;
    const render = async () => {
      const my = ++token;
      const api = deckApi(this.app);
      const svc = api && api.service ? api.service('calendar') : null;
      const [all, cal] = await Promise.all([this.collectTasks({ projects: true }), svc ? svc().catch(() => null) : null]);
      if (my !== token || !list.isConnected) return;
      if (editingIn(list)) return; // redrawn when the edit ends
      const today = moment().format('YYYY-MM-DD');
      // the counts (facts, the Areas card) keep to the "Tasks in projects" setting
      const counted = all.filter((t) => !t.project || this.settings.projectTasks === 'all');
      this.openCount = counted.length;
      this.openTasks = counted;
      viewBtn.querySelector('.nd-btn-label').setText(prefs.view === '7' ? '7 days' : 'All');
      calFilterMark(filterBtn, filterBar, prefs, () => ((prefs.which = 'all'), save(), render()));
      if (sub) sub.setText(`${prefs.view === '7' ? 'Overdue, today and the next 6 days' : `${this.settings.taskTag || 'Tasks'} across your notes · by date`}${prefs.which === 'projects' ? ' · projects' : prefs.which === 'other' ? ' · non-project' : ''}`);
      const groups = prefs.view === '7' ? this.weekGroups(cal || tasksEntriesFrom(all, today), prefs, today) : this.allGroups(tasksAllItems(all, cal && cal.info, today, prefs.which, cal && cal.quiet));
      const hush = tasksQuiet(all, cal && cal.quiet, prefs.which);
      const n = groups.reduce((k, g) => k + g.items.length, 0);
      countUp(card.badge, count, n, (v) => (Math.round(v) ? String(Math.round(v)) : ''), 300);
      count = n;
      card.w.toggleClass('has-overdue', groups.some((g) => g.key === 'overdue'));
      const old = new Map([...list.children].filter((el) => el.dataset.key && !el.hasClass('is-leaving')).map((el) => [el.dataset.key, el]));
      const want = [];
      if (!groups.length) {
        const key = `empty:${prefs.view}`;
        let e = old.get(key);
        if (!e) {
          e = emptyState(list, prefs.view === '7' ? 'Nothing dated in the next 7 days ✦' : 'All clear ✦ no open tasks');
          e.addClass('nt-fade-in');
          e.dataset.key = key;
          e.createDiv({ cls: 'nt-empty-hint', text: prefs.view === '7' ? 'Tasks with a 🛫, ⏳ or 📅 date show here on their days; All lists every open task.' : `Tasks are checkbox lines with ${this.settings.taskTag || 'the task tag'} in any note (Todo has its own card), plus notes tagged “tasks” and recent daily notes.` });
        }
        want.push(e);
      }
      let i = 0;
      const dup = new Map();
      for (const g of groups) {
        const hk = `g:${prefs.view}:${g.key}`;
        const head = old.get(hk) || list.createDiv({ cls: `nt-group is-${g.cls}` });
        head.dataset.key = hk;
        head.setText(`${g.label} · ${g.items.length}`);
        want.push(head);
        for (const t of g.items.slice(0, 40)) {
          const base = `${prefs.view}|${g.key}|${t.file.path}|${t.raw}`;
          const k = dup.get(base) || 0;
          dup.set(base, k + 1);
          const key = `${base}#${k}`;
          const m = t.mark || {};
          const sig = `${t.group}|${t.due}|${t.carried ? t.carried.format('YYYY-MM-DD') : ''}|${t.display}|${t.doing ? 1 : 0}|${m.mark}|${m.kind}|${m.late}|${(m.also || []).join()}|${t.metaText || ''}|${t.closed ? 1 : 0}`;
          let row = old.get(key);
          if (row && row.dataset.sig === sig) row._t = t;
          else {
            const fresh = this.taskRow(list, t, i);
            fresh.dataset.key = key;
            fresh.dataset.sig = sig;
            if (row) row.replaceWith(fresh); // same task, changed text: swap in place
            else if (!first) fresh.addClass('is-new');
            row = fresh;
          }
          i++;
          want.push(row);
        }
      }
      // 20 Dec: the open tasks of paused and closed projects are left out; one quiet line says how many, and opens Projects
      if (hush.n) {
        const qk = `quiet:${hush.n}`;
        let q = old.get(qk);
        if (!q) {
          q = list.createDiv({ cls: 'nt-quiet', text: hush.text });
          q.dataset.key = qk;
          tip(q, 'Left off this card: the projects are paused, done or cancelled. Open Projects to see them');
          clickable(q).addEventListener('click', () => {
            const api = deckApi(this.app);
            const open = api && api.service ? api.service('openProjects') : null;
            if (open) open();
          });
        }
        want.push(q);
      }
      patchList(list, want);
      first = false;
    };
    const off = this.onChange(render);
    render();
    return { destroy: off };
  },
  /** The 7 days view's groups: [{ key, label, cls, items }] (rows from Calendar entries). */
  weekGroups(entries, prefs, today) {
    return calNextGroups(calFilter(entries, prefs), today, 7).map((g) => ({
      key: g.key,
      label: g.label,
      cls: g.key === 'overdue' ? 'overdue' : g.date === today ? 'today' : 'later',
      items: g.entries.map((e) => this.entryTask(e, g.key === 'overdue' ? [calDayLabel(e.date, today), e.project || e.note] : [calMarkLabel(e.mark), e.project || e.note])),
    }));
  },
  /** A Calendar entry as a row the tick box and pencil work on. */
  entryTask(e, meta) {
    return { file: e.file, line: e.line, raw: e.raw || e.text, display: e.text, due: e.mark === 'due' ? e.date : null, group: 'later', doing: e.kind === 'doing', box: e.box, quick: e.note === 'Todo', mark: e, projectName: e.project, scope: e.scope || null, metaText: meta.filter(Boolean).join(' · '), closed: e.kind === 'done' || e.kind === 'cancelled', fixed: e.mark === 'project' || !e.raw };
  },
  /** The All view's groups: Overdue, Today, Later (by the 📅 date, as before). */
  allGroups(items) {
    return [['overdue', 'Overdue'], ['today', 'Today'], ['later', 'Later']]
      .map(([key, label]) => ({ key, label, cls: key, items: items.filter((t) => t.group === key) }))
      .filter((g) => g.items.length);
  },
  taskRow(list, t, i, inTodo) {
    const row = list.createDiv('nt-task' + (t.pending ? ' is-pending' : '') + (t.doing ? ' is-doing' : '') + (t.closed ? ' is-closed' : ''));
    row._t = t; // handlers read the latest task: a kept row may have moved to another line
    row.style.setProperty('--i', String(Math.min(i, 20)));
    const box = row.createDiv('nt-check');
    tip(box, 'Done');
    // fork: the text gets the full width; the date and note sit on a smaller line underneath
    const body = row.createDiv('nt-body');
    // 1.15.1: the Calendar's marker, in Planning's colours (src/shared/cal-marks.js)
    const line1 = t.mark ? body.createDiv('nt-line') : body;
    if (t.mark) {
      const mk = line1.createSpan('nt-mark');
      calDrawMark(mk, t.mark, 12);
      tip(mk, calEntryText({ ...t.mark, text: t.display || t.raw, project: t.projectName || '', note: t.quick ? 'Todo' : t.file.basename }));
    }
    const txt = line1.createDiv({ cls: 'nt-text', text: t.display || t.raw });
    const meta = body.createDiv('nt-meta');
    const pri = planPriority(t.raw); // fork: the Tasks plugin's priority, shown as its emoji
    if (pri !== 2) tip(meta.createSpan({ cls: 'nt-pri', text: planPrioritySign(pri) }), `${PLAN_PRIORITIES.find((p) => p[0] === pri)[2]} priority`);
    if (t.metaText) meta.createSpan({ cls: 'nt-src', text: t.metaText });
    else if (t.due) {
      const d = moment(t.due);
      meta.createSpan({ cls: `nt-due is-${t.group}`, text: t.group === 'today' ? 'today' : d.format('D MMM') });
    } else if (t.carried) meta.createSpan({ cls: 'nt-due is-carried', text: `from ${t.carried.format('ddd')}` });
    const c = t.box || (t.doing ? '/' : ' ');
    const status = taskBoxName(c); // 2.0: [/], [>], [<], [!], [?] drawn as the theme draws them in notes
    if (status) {
      box.addClass('has-status');
      box.dataset.task = c;
      // the markup Obsidian gives a task in reading view, so the theme's own status icons apply
      const li = box.createDiv('markdown-rendered').createEl('ul', 'contains-task-list').createEl('li', { cls: 'task-list-item is-checked', attr: { 'data-task': c } });
      const inp = li.createEl('input', { cls: 'task-list-item-checkbox', attr: { type: 'checkbox', 'data-task': c, tabindex: '-1', 'aria-hidden': 'true' } });
      inp.checked = true;
      inp.addEventListener('click', (e) => e.preventDefault()); // the box's own click marks it done
      tip(box, `${status} · click when done`);
    }
    const src = t.metaText ? meta.lastChild : meta.createSpan({ cls: 'nt-src', text: inTodo ? '' : t.quick ? 'Todo' : t.projectName || t.file.basename });
    if (!meta.textContent) meta.remove();
    tip(src, t.file.path);
    const edit = row.createDiv('nt-del nt-edit-btn');
    setIcon(edit, 'pencil');
    tip(edit, 'Edit');
    if (t.fixed) (box.addClass('is-hidden'), edit.addClass('is-hidden')); // a project's own due date: not a task line
    if (t.closed) (row.addClass('is-done'), edit.addClass('is-hidden'), tip(box, 'Done'));
    clickable(box, { role: 'checkbox', checked: !!t.closed, label: `Done: ${t.display || t.raw}` }); // review R8.1: a real checkbox to assistive tech
    box.addEventListener('click', async () => {
      if (row.hasClass('is-done') || row._t.pending || row._t.closed || row._t.fixed) return;
      row.addClass('is-done');
      box.setAttribute('aria-checked', 'true');
      try {
        if ((await this.completeTask(row._t)) === false) {
          row.removeClass('is-done');
          box.setAttribute('aria-checked', 'false');
          this.emit();
        }
      } catch (e) {
        console.error(`${appName()} – Tasks: could not tick task`, e);
        new Notice('Could not tick the task');
        row.removeClass('is-done');
      }
    });
    const open = (e) => !row._t.pending && openFile(this.app, row._t.file, e, row._t.line);
    clickable(txt).addEventListener('click', open);
    clickable(src).addEventListener('click', open);
    if (row._t.file) hoverPreview(this.app, src, row._t.file, row._t.line); // the note's name: its page preview
    // 1.15.1: right-click (a long press on a phone or tablet): the details, Open, and Open in Planning for a project's task
    if (t.mark) row.addEventListener('contextmenu', (e) => {
      if (e.target.closest('input')) return;
      e.preventDefault();
      const m = new Menu();
      const x = row._t;
      for (const line of calEntryText({ ...x.mark, text: x.display || x.raw, project: x.projectName || '', note: x.quick ? 'Todo' : x.file.basename }).split('\n')) m.addItem((i) => i.setTitle(line).setDisabled(true));
      m.addSeparator();
      m.addItem((i) => i.setTitle('Open').setIcon('file-text').onClick(() => openFile(this.app, x.file, null, x.line)));
      const api = deckApi(this.app);
      const plan = x.scope && api && api.service ? api.service('openPlan') : null;
      if (plan) m.addItem((i) => i.setTitle('Open in Planning').setIcon('layout-dashboard').onClick(() => plan(x.scope)));
      m.showAtMouseEvent(e);
    });
    clickable(edit, { label: 'Edit' }); // review R8.1: keyboard and screen readers
    edit.addEventListener('click', () => {
      if (row._t.pending || row.querySelector('.nt-edit')) return;
      const inp = createEl('input', { cls: 'nd-input nt-edit', attr: { type: 'text' } });
      inp.value = row._t.raw; // the whole line text, so the 📅 date and tags can be changed too
      txt.replaceWith(inp);
      inp.focus();
      const done = async (save) => {
        if (!inp.isConnected) return;
        const v = inp.value.trim();
        inp.replaceWith(txt);
        if (save && v && v !== row._t.raw) {
          txt.setText(taskDisplay(v, this.settings.taskTag));
          try {
            if (!(await this.editTask(row._t, v))) txt.setText(row._t.display || row._t.raw);
          } catch (e) {
            console.error(`${appName()} – Tasks: could not edit task`, e);
            new Notice('Could not save the task');
            txt.setText(row._t.display || row._t.raw);
          }
        }
        this.emit();
      };
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          done(true);
        }
        else if (e.key === 'Escape') {
          e.stopPropagation();
          done(false);
        }
      });
      inp.addEventListener('blur', () => done(true));
    });
    return row;
  },

});
