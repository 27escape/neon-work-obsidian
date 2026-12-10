/* ------------------------------------------------------------------ */
/* Projects (fork; upstream Neon Deck's Tickets module, rewritten)    */
/* ------------------------------------------------------------------ */
// The module keeps upstream's id (neon-tickets) and view type, so its data folder and saved layouts carry on.

const VIEW_TICKETS = 'neon-deck-tickets';
const VIEW_PLAN = 'neon-plan'; // fork: one project's plan (plan-view.js)
/** The four status groups: how a project is counted and coloured. */
const PROJECT_KINDS = ['open', 'in-progress', 'waiting', 'done'];
const PROJECT_KIND_LABEL = { open: 'Not started', 'in-progress': 'Active', waiting: 'On hold', done: 'Closed' };
const PROJECT_BUCKETS = [
  ['overdue', 'Overdue'],
  ['today', 'Due today'],
  ['week', 'Next 7 days'],
  ['later', 'Later'],
  ['nodate', 'No due date'],
  ['done', 'Closed'],
];
const PROJECTS_DEFAULTS = {
  planReportsFolder: '', // fork: where Planning reports go ('' = <base folder>/Reports)
  planReportsWhere: 'folder', // fork: 'folder' = all in the reports folder; 'project' = next to each project (plan-report-folder.js)
  planReportsSubfolder: 'Reports', // fork: the folder name used next to a project
  planReportProps: 'cssclasses', // fork: project properties copied into its reports (plan-report-props.js), besides the group
  planHolidayName: 'Holidays',
  planMe: '', // fork: you, as in a task's owners ([[@Sam Taylor]]): your own time off is striped in the calendar // fork: the name of the Holidays notes Planning looks for (plan-calendar.js)
  planMarks: true, // fork: underline plan problems (unknown ids, ids used twice, loops) in project notes
  planFieldShade: true, // fork: a light grey background on planning fields ([duration:: ], 🆔, ⛔…) in project notes
  planBaselines: {}, // fork: Planning baselines per project: { path: { saved, end, tasks: { id: finish } } }
  // which notes are projects, and their status values (comma lists, in the order offered)
  projectTag: 'project',
  statusNotStarted: 'init, created',
  statusActive: 'inprogress, ongoing',
  statusOnHold: 'paused, blocked',
  statusClosed: 'completed, cancelled',
  statusCancelled: 'cancelled', // closing with this value writes a `cancelled` date instead of `completed`
  // where new projects go: <customers folder>/<customer>/<projects folder name>/, else the project folder
  customersFolder: '1.Customers',
  groupLabel: 'Customer', // fork: what a group is called (Area in a PARA vault)
  groupProperty: 'customer', // fork: the properties naming a note's group (comma list; values may be links)
  groupSkip: '', // fork: folders in the groups folder that aren't groups (e.g. Dailynotes, Tasks)
  projectsFolderName: 'Projects',
  projectFolders: '', // fork: each folder directly inside this one is a project too (PARA: 1.Projects)
  projectFolder: '', // projects without a customer; '' = <base folder>/Projects
  projectTemplate: '',
  // the tracker and reminders
  tabSort: 'customer',
  showTimeline: true, // fork: a Mermaid Gantt chart above the list on the Projects tab
  timelineZoom: '12m',
  reminders: true,
  remindDays: 1,
  notified: {},
  statusLog: [], // { t, title, status, path }: projects set to a status below (Recently done on the dashboard)
  activityStatuses: ['done', 'waiting'],
};
const PROJECT_SORTS = [
  ['customer', 'Customer'],
  ['status', 'Status'],
  ['due', 'Due date'],
  ['newest', 'Newest first'],
  ['oldest', 'Oldest first'],
  ['changed', 'Recently changed'],
  ['title', 'Title A–Z'],
];

/** Status group of a value: from the settings (NEON_PROJECTS), else a few common words, else not started. */
function projectKind(v) {
  const k = NEON_PROJECTS.kinds[String(v == null ? '' : v).trim().toLowerCase()];
  if (k) return k;
  const s = String(v || '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (/^(done|closed|resolved|completed?|cancell?ed)$/.test(s)) return 'done';
  if (/^(in-?progress|doing|active|wip|started|ongoing)$/.test(s)) return 'in-progress';
  if (/^(waiting|blocked|on-?hold|paused|pending)$/.test(s)) return 'waiting';
  return 'open'; // draft, init, new, planned… and anything else: not started
}
/**
 * How a project stands, for Planning and the Projects timeline (pure, 1.13.0): 'notStarted', 'active', 'hold',
 * 'blocked' (an on-hold value spelt "blocked": drawn blocked, planned as on hold), 'done' or 'cancelled' (a closed
 * value that is the Cancelled setting, or "cancelled"). No project: 'active' (a plan in a note that isn't one).
 */
function projectStage(t, cfg = NEON_PROJECTS) {
  if (!t) return 'active';
  const raw = String(t.statusRaw || '').trim().toLowerCase();
  if (t.status === 'done') return (cfg.cancelled && raw === String(cfg.cancelled).toLowerCase()) || /^cancell?ed$/.test(raw) ? 'cancelled' : 'done';
  if (t.status === 'waiting') return raw === 'blocked' ? 'blocked' : 'hold';
  return t.status === 'in-progress' ? 'active' : 'notStarted';
}
const daysFromToday = (m) => m.clone().startOf('day').diff(moment().startOf('day'), 'days');
/** Short due text for a project row. */
function projectDueText(t) {
  if (t.status === 'done') return t.completed ? `${t.statusRaw || 'closed'} ${t.completed.format('D MMM')}` : t.statusRaw || 'closed';
  if (!t.due) return 'no date';
  const d = t.daysLeft;
  if (d < -1) return `${-d}d late`;
  if (d === -1) return '1d late';
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d < 14) return `in ${d}d`;
  return `in ${Math.round(d / 7)}w`;
}
/** Default order: open first, then by due date (none last), then title. */
function projectSort(a, b) {
  return (a.status === 'done') - (b.status === 'done') || (a.due ? a.due.valueOf() : Infinity) - (b.due ? b.due.valueOf() : Infinity) || a.title.localeCompare(b.title);
}
const byTitle = (a, b) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' });
/** Projects in sections for a sort mode: [[key, label, projects]]. */
function projectGroups(items, mode) {
  if (mode === 'customer') {
    const names = [...new Set(items.map((t) => t.customer || ''))].sort((a, b) => (!a - !b) || a.localeCompare(b, undefined, { sensitivity: 'base' }));
    return names.map((c) => [`customer-${c || 'none'}`, c || `No ${groupWord(false, true)}`, items.filter((t) => (t.customer || '') === c).sort(projectSort)]);
  }
  if (mode === 'status') {
    return PROJECT_KINDS.map((k) => [`status-${k}`, PROJECT_KIND_LABEL[k], items.filter((t) => t.status === k).sort(projectSort)]);
  }
  const flat = {
    newest: ['Newest first', (a, b) => b.created.valueOf() - a.created.valueOf()],
    oldest: ['Oldest first', (a, b) => a.created.valueOf() - b.created.valueOf()],
    changed: ['Recently changed', (a, b) => b.file.stat.mtime - a.file.stat.mtime],
    title: ['Title A–Z', byTitle],
  }[mode];
  if (flat) return [['flat', flat[0], items.slice().sort(flat[1])]];
  return PROJECT_BUCKETS.map(([bucket, l]) => {
    const g = items.filter((t) => t.bucket === bucket);
    g.sort(bucket === 'done' ? (a, b) => (b.completed ? b.completed.valueOf() : 0) - (a.completed ? a.completed.valueOf() : 0) : projectSort);
    return [bucket, l, g];
  });
}
