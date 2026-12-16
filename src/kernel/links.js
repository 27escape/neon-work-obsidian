/* ---- links to the plugin's tabs (fork) ---------------------------------------------------------------------------
 * A note can link to a tab with an Obsidian URL, as a Markdown link: [Projects](obsidian://neon-work?open=projects).
 *   open: dashboard, projects, tasks, research, time, inbox, cards, graph, week, planning (with &project=<note path or
 *         name>, and &mode=gantt, board, graph or list), or people (2.0; with &person=<name or note path> for one person);
 *         week (This week) and time can add &week=GGGG-WW (2.0; as a weekly note's title, 2026-51 or 2026-W51)
 * The command "Copy a link to this tab" puts such a link for the tab in front on the clipboard, ready to paste.
 * neonLinkFor / neonLinkParams / neonPersonMatch / neonWeekKey are pure (tested). */

// the tabs a link can open: name → [module id, view type]
const NEON_LINK_TABS = {
  dashboard: ['neon-deck', 'neon-deck-dashboard'],
  inbox: ['neon-deck', 'neon-inbox-view'],
  cards: ['neon-deck', 'neon-deck-cards'],
  graph: ['neon-deck', 'neon-deck-graph'],
  projects: ['neon-tickets', 'neon-deck-tickets'],
  planning: ['neon-tickets', 'neon-plan'],
  tasks: ['neon-tasks', 'neon-tasks-view'],
  research: ['neon-research', 'neon-research'],
  time: ['neon-time', 'neon-time'],
  week: ['neon-deck', 'neon-week'], // 1.8: This week
  people: ['neon-people', 'neon-people'], // 2.0: People (&person= for one person)
};
const NEON_LINK_MODES = ['gantt', 'board', 'graph', 'list'];

/** The link to a tab (pure): view type and, for Planning, the plan's path and mode; '' for a tab no link opens. */
function neonLinkFor(type, state = {}) {
  const name = Object.keys(NEON_LINK_TABS).find((k) => NEON_LINK_TABS[k][1] === type);
  if (!name) return '';
  let url = `obsidian://neon-work?open=${name}`;
  if (name === 'planning') {
    if (!state.path) return '';
    url += `&project=${encodeURIComponent(state.path)}`;
    if (NEON_LINK_MODES.includes(state.mode) && state.mode !== 'gantt') url += `&mode=${state.mode}`;
  }
  if ((name === 'time' || name === 'week') && neonWeekKey(state.week)) url += `&week=${neonWeekKey(state.week)}`;
  if (name === 'people' && state.person) url += `&person=${encodeURIComponent(neonPersonName(state.person))}`;
  return url;
}
/** An ISO week as GGGG-WW from 2026-51, 2026-W51 or 2026w51 (pure); '' when it isn't one (weeks 1–53). */
function neonWeekKey(text) {
  const m = /^(\d{4})-?[Ww]?(\d{1,2})$/.exec(String(text || '').trim());
  if (!m) return '';
  const wk = parseInt(m[2], 10);
  return wk >= 1 && wk <= 53 ? `${m[1]}-${String(wk).padStart(2, '0')}` : '';
}
/** A person's name from their note's path: the file name without .md and a leading @ (as People names them). */
function neonPersonName(path) {
  return String(path || '').split('/').pop().replace(/\.md$/i, '').replace(/^@/, '').trim();
}
/** The person a link names (pure): by name (any case, with or without @) or by note path (with or without .md); null if none. */
function neonPersonMatch(people, q) {
  const key = String(q || '').trim().toLowerCase();
  if (!key) return null;
  const path = key.endsWith('.md') ? key : `${key}.md`;
  const bare = key.replace(/^@/, '');
  return (people || []).find((p) => p.path.toLowerCase() === path) || (people || []).find((p) => String(p.name).toLowerCase() === bare || neonPersonName(p.path).toLowerCase() === bare) || null;
}
/** What a link asks for (pure): { name, tab: [module, view] | null, project, mode, person }. */
function neonLinkParams(params) {
  const name = String((params && (params.open || params.view)) || 'dashboard').trim().toLowerCase();
  return { name, tab: NEON_LINK_TABS[name] || null, project: String((params && params.project) || '').trim(), mode: NEON_LINK_MODES.includes(params && params.mode) ? params.mode : 'gantt', person: String((params && params.person) || '').trim(), week: neonWeekKey(params && params.week) };
}

Object.assign(NeonMother.prototype, {
  /** The obsidian://neon-work handler and the "Copy a link to this tab" command. */
  registerLinks() {
    this.registerObsidianProtocolHandler('neon-work', (params) => this.openFromLink(params).catch((e) => console.error(`${appName()}: link`, e)));
    this.addCommand({
      id: 'copy-tab-link',
      name: 'Copy a link to this tab',
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(ItemView);
        const state = view ? view.plan || (view.linkState && view.linkState()) || {} : {};
        const url = view ? neonLinkFor(view.getViewType(), state) : '';
        if (!url) return false;
        if (!checking) {
          const md = `[${state.person ? neonPersonName(state.person) : view.getDisplayText()}](${url})`;
          navigator.clipboard.writeText(md).then(
            () => new Notice(`Copied: ${md}`),
            () => new Notice(`Couldn't copy. The link is: ${md}`, 10000),
          );
        }
        return true;
      },
    });
  },
  /** Open the tab a link asks for. */
  async openFromLink(params) {
    const { name, tab, project, mode, person, week } = neonLinkParams(params);
    if (!tab) return void new Notice(`${appName()}: no tab called "${name}". Links can open ${Object.keys(NEON_LINK_TABS).join(', ')}.`);
    const [id, type] = tab;
    const mod = this.modules.get(id);
    if (!mod) return void new Notice(`${appName()}: ${SECTION_LABEL[id] || id} is switched off (Settings → ${appName()}).`);
    if (name === 'people') return this.openPersonLink(mod, type, person);
    if ((name === 'time' || name === 'week') && week) {
      await activateView(this.app, type, 'tab');
      const view = this.app.workspace.getActiveViewOfType(ItemView);
      if (view && view.getViewType() === type && view.showWeek) view.showWeek(week);
      return;
    }
    if (name !== 'planning') return void (await activateView(this.app, type, 'tab'));
    const f = project ? this.app.metadataCache.getFirstLinkpathDest(project.replace(/\.md$/i, ''), '') || this.app.vault.getAbstractFileByPath(normalizePath(project)) : null;
    const scope = f ? planScopeOf(this.app, f) || (f instanceof TFolder ? { kind: 'folder', path: f.path } : null) : null;
    if (!scope) return void new Notice(`${appName()}: no project "${project || '?'}" to plan. Use &project= with the project note's name or path.`);
    if (mod.openPlan) await mod.openPlan(scope, mode);
  },
  /** People: the page, then the person a link names (2.0); a notice when no one matches. */
  async openPersonLink(mod, type, person) {
    const p = person ? neonPersonMatch(await mod.people(), person) : null;
    if (person && !p) new Notice(`${appName()}: no person "${person}". Use &person= with their name or note path.`);
    await activateView(this.app, type, 'tab');
    const view = this.app.workspace.getActiveViewOfType(ItemView); // the People tab activateView just brought forward
    if (view && view.getViewType() === type && view.showPerson) view.showPerson(p ? p.path : null);
  },
});
