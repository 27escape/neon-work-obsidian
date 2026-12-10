/* ---- Project plans (fork): which tasks belong to a project ---------------------------------------------------
 * A project's plan is the tasks in its note, or in every note of its folder for a project folder (the Projects
 * section's "Project folders"), plus outside tasks linked to them by a dependency in either direction: those are
 * marked `external` and their own chains are not followed. A task is a checkbox line with a task tag or a 🆔 id. */

// filled by the modules that own the settings: Tasks (task tags) and Projects (project folders, the Holidays notes'
// name: plan-calendar.js). calendar: the working calendar of the plan being drawn (planUseCalendar)
const NEON_PLAN = { taskTag: '#task', folders: '', holidayName: 'Holidays', me: '', calendar: null };

/** The project folder a path sits in (<project folders>/<folder>), or null. */
function planFolderOf(path) {
  const root = folderSetting(NEON_PLAN.folders);
  if (!root || !path || !path.startsWith(root + '/')) return null;
  const rest = path.slice(root.length + 1);
  const i = rest.indexOf('/');
  return i > 0 ? `${root}/${rest.slice(0, i)}` : null;
}
/** The plan a note belongs to: { kind: 'folder' | 'note', path }, or null for a note outside any project. */
function planScopeOf(app, file, cache) {
  if (!file || !file.path) return null;
  const folder = planFolderOf(file.path);
  if (folder) return { kind: 'folder', path: folder };
  const c = cache || app.metadataCache.getFileCache(file);
  return isProjectCache(c) ? { kind: 'note', path: file.path } : null;
}
/** The notes of a plan. */
function planScopeFiles(app, scope) {
  if (scope.kind === 'note') {
    const f = app.vault.getAbstractFileByPath(scope.path);
    return f instanceof TFile ? [f] : [];
  }
  return app.vault.getMarkdownFiles().filter((f) => f.path.startsWith(scope.path + '/'));
}
/** The plan tasks of one note, each with file, line and phase (the nearest heading above it). */
async function planReadFile(app, f) {
  const cache = app.metadataCache.getFileCache(f);
  if (!cache || !cache.listItems || !cache.listItems.some((li) => li.task !== undefined)) return [];
  const lines = (await app.vault.cachedRead(f)).split('\n');
  const heads = (cache.headings || []).map((h) => ({ line: h.position.start.line, text: h.heading }));
  const out = [];
  for (const li of cache.listItems) {
    if (li.task === undefined) continue;
    const n = li.position.start.line;
    const h = heads.filter((x) => x.line < n).pop();
    const t = planTask(lines[n], { file: f, line: n, phase: h ? h.text : '' });
    if (t && (t.id || planHasTag(t.raw, NEON_PLAN.taskTag))) out.push(t);
    else if (t && /^\s/.test(lines[n]) && planHasPlanField(t.raw)) out.push(Object.assign(t, { maybe: true })); // a subtask, if under a task (1.13.0)
  }
  return planAddSteps(lines, out); // fork: each task's steps (the checkboxes under it), and its subtasks (1.13.0)
}
/**
 * The folder of a plan's group (customer, or PARA Area), whether the folder it sits in or a property (area: [[Work]])
 * names it; '' when it has none. A project folder: the first of its notes that names one.
 */
function planGroupFolder(app, scope) {
  const root = folderSetting(NEON_CATS.customersFolder);
  if (!root || !NEON_CATS.customers) return '';
  const key = pathCustomer(scope.path, scope.kind === 'folder') || planScopeFiles(app, scope).map((f) => fileCategory(app, f)).find((k) => k && k !== 'untracked');
  return key ? `${root}/${CAT_LABEL[key] || key}` : '';
}
/**
 * A plan's Holidays notes (plan-calendar.js), nearest first: { calendar (from the nearest one with an All section),
 * people (time off from all of them), paths }.
 */
async function planHolidays(app, scope) {
  const files = planHolidayPaths(scope.path, scope.kind, NEON_PLAN.holidayName, NEON_BASE.folder, planGroupFolder(app, scope))
    .map((p) => app.vault.getAbstractFileByPath(normalizePath(p)))
    .filter((f) => f instanceof TFile);
  const notes = [];
  for (const f of files) notes.push(planHolidayFile(await app.vault.cachedRead(f)));
  const i = notes.findIndex((n) => n.all);
  const cal = planCalendar(i >= 0 ? { region: notes[i].region, weekdays: notes[i].weekdays } : {});
  if (i >= 0) Object.assign(cal, { extra: notes[i].days, source: files[i].path });
  return { calendar: cal, people: planLeaveMerge(...notes.map((n) => n.people)), paths: files.map((f) => f.path) };
}
/**
 * All tasks of a plan. With neighbours (the default), outside tasks that a plan task depends on, or that depend on
 * one, are added after them, marked external. Excluded folders (archive, templates) are skipped.
 */
async function planCollect(app, scope, { neighbours = true } = {}) {
  const files = planScopeFiles(app, scope);
  const tasks = [];
  const own = []; // the notes' own "Holidays" sections
  // `plan-order: sequence` on the project's notes: a task with no ⛔ follows the one above it (plan-tree.js)
  const seq = files.some((f) => planSequenceOn((app.metadataCache.getFileCache(f) || {}).frontmatter));
  for (const f of files) {
    const mine = await planReadFile(app, f);
    tasks.push(...(seq ? planSequence(mine) : mine));
    own.push(planLeaveParse(planHolidaySection(await app.vault.cachedRead(f))));
  }
  // the plan's working calendar and people's time off, from its Holidays notes (plan-calendar.js)
  const hol = await planHolidays(app, scope);
  tasks.calendar = hol.calendar;
  tasks.leave = planLeaveMerge(hol.people, ...own);
  if (!neighbours) return tasks;
  const ids = new Set(tasks.filter((t) => t.id).map((t) => t.id));
  const wanted = new Set(tasks.flatMap(planLinkIds).filter((d) => !ids.has(d)));
  if (!ids.size && !wanted.size) return tasks;
  const inside = new Set(files.map((f) => f.path));
  const deck = neonPlugin(app, 'neon-deck');
  for (const f of app.vault.getMarkdownFiles()) {
    if (inside.has(f.path) || (deck && deck.isExcluded && deck.isExcluded(f))) continue;
    const cache = app.metadataCache.getFileCache(f);
    if (!cache || !cache.listItems || !cache.listItems.some((li) => li.task !== undefined)) continue;
    const text = await app.vault.cachedRead(f);
    if (!text.includes('🆔') && !text.includes('⛔')) continue;
    for (const t of await planReadFile(app, f))
      if ((t.id && wanted.has(t.id)) || planLinkIds(t).some((d) => ids.has(d))) tasks.push(Object.assign(t, { external: true }));
  }
  return tasks;
}
