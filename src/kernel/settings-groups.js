/* ---- fork 1.6: the settings page's groups, levels and search -------------------------------------------------------
 * Each module still draws its own settings (its settings tab), with a heading over each part. The page splits that into
 * folding groups at the headings, and puts each group on one of three levels: Basic (what most people set once),
 * Customize (making it yours) and Advanced (paths and conventions in detail). A search box finds any setting on any
 * level. A group's key is "<module id>:<heading>" ("<module id>:" for settings before the first heading); a group
 * missing from the map lands in Customize (a test checks every heading is listed). */

const SETTINGS_LEVELS = [
  ['basic', 'Basic', 'The few things most people set once. Everything else works from your notes as they are.'],
  ['more', 'Customize', 'Make it yours: the dashboard, tasks, projects, research, time and writing.'],
  ['adv', 'Advanced', 'Paths, conventions and start-up. You rarely need these.'],
];
// [level, icon, summary]
const SETTINGS_GROUPS = {
  'kernel:Modules': ['basic', 'blocks', 'Switch the parts you use on and off'],
  'kernel:Start-up and safe mode': ['adv', 'life-buoy', 'Safe mode and start-up details for this device'],
  'neon-deck:Look': ['basic', 'palette', 'Palette, pattern, your name, startup'],
  'neon-deck:Locations': ['adv', 'folder-tree', 'Where the dashboard keeps its own notes'],
  'neon-deck:Inbox': ['more', 'inbox', 'Inbox folder, card, tag, status and template'],
  'neon-deck:Left out': ['more', 'eye-off', 'Folders and tags left out of stats and lists'],
  'neon-deck:Areas card': ['more', 'layout-grid', 'Projects, tasks and notes per area'],
  'neon-deck:Claude card': ['more', 'sparkles', 'Notes waiting for Claude, and ones to review'],
  'neon-deck:Daily notes': ['adv', 'calendar-days', 'Daily notes while the core plugin is off'],
  'neon-deck:Card explorer': ['more', 'folder-open', 'Folders and notes as cards'],
  'neon-deck:Graph': ['adv', 'waypoints', 'How many notes the graph draws'],
  'neon-tasks:Tasks': ['more', 'check-square', 'Task tags, carry-over, completion dates, timeline'],
  'neon-tasks:Todo': ['more', 'list-todo', 'The Todo note'],
  'neon-tasks:New notes': ['more', 'file-plus', 'Note kinds, folders and templates for New note'],
  'neon-tickets:Projects': ['basic', 'briefcase', 'Which notes are projects'],
  'neon-tickets:Groups': ['adv', 'users', 'Customers or Areas: their name, property and folder'],
  'neon-tickets:Project folders and template': ['adv', 'folder-kanban', 'Project folders, where new projects go, template'],
  'neon-tickets:Planning': ['more', 'layout-dashboard', 'Reports, holidays, you, plan problems'],
  'neon-tickets:Status values': ['adv', 'list-ordered', 'The status values a project moves through'],
  'neon-tickets:Dashboard and reminders': ['more', 'bell', 'Projects card, timeline and due reminders'],
  'neon-research:': ['more', 'library', 'The research sections'],
  'neon-research:Status': ['adv', 'tag', 'The status property and its done values'],
  'neon-research:New notes': ['more', 'file-plus', 'Template, status and tags for new research'],
  'neon-research:Other': ['more', 'settings-2', 'Work time and link suggestions'],
  'neon-time:Tracking': ['more', 'timer', 'Automatic tracking, idle time, workday'],
  'neon-time:Log notes': ['adv', 'notebook', 'A log note per day, and where it goes'],
  'neon-people:Who is a person': ['basic', 'users', 'The person tag, and folders to look in'],
  'neon-people:Keeping in touch': ['basic', 'message-circle', 'How often, and which notes count as contact'],
  'neon-people:What to show': ['more', 'id-card', 'Properties and dates on a person'],
  'neon-people:Property names': ['adv', 'tag', 'The properties People reads and writes'],
  'neon-write:': ['more', 'pen-line', 'Writing window, fonts, tables, dividers, pattern'],
};
const settingsGroupInfo = (key) => SETTINGS_GROUPS[key] || ['more', 'sliders-horizontal', ''];

/** Does a setting's text match the search (every word, in any order, case ignored)? Pure. */
function settingsMatch(text, query) {
  const t = String(text || '').toLowerCase();
  return String(query || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => t.includes(w));
}

/**
 * Split what a module drew into groups at its headings: [{ title, nodes }] (title '' for what comes before the first
 * heading). The heading rows themselves are dropped: the group's own header replaces them.
 */
function settingsSplit(box) {
  const out = [];
  let cur = null;
  for (const node of [...box.children]) {
    if (node.classList.contains('setting-item-heading')) {
      cur = { title: (node.querySelector('.setting-item-name') || node).textContent.trim(), nodes: [] };
      out.push(cur);
      continue;
    }
    if (!cur) out.push((cur = { title: '', nodes: [] }));
    cur.nodes.push(node);
  }
  return out.filter((g) => g.nodes.length);
}
