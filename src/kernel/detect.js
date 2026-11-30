/* ---- fork 1.6: Detect settings from my vault -------------------------------------------------------------------------
 * Looks through the vault (folders, note properties and tags, task lines) for the conventions the plugin's settings ask
 * about, and lists what it found next to what is set now. Nothing changes until you tick a row and press Apply, and
 * then only the plugin's settings change, never your notes. detectConventions is pure (tested); detectSnapshot reads
 * the vault; DetectModal shows the list. */

const detectBase = (p) => String(p).split("/").pop();
/** The most common key of a count object, with its count: [key, n] or [null, 0] (pure). */
function detectTop(counts) {
  let best = [null, 0];
  for (const [k, n] of Object.entries(counts || {})) if (n > best[1]) best = [k, n];
  return best;
}

/**
 * What the vault suggests (pure). snap: { folders: [path], notes: [{ path, tags: [tag], fm: {…} }], taskTags: { tag: n },
 * taskLines: n, templateFolder } (tags without #); cur: the settings now ({ tickets, tasks, deck, kernel }).
 * Returns rows: { id, module, key, label, value, current, why }.
 */
function detectConventions(snap, cur) {
  const rows = [];
  const add = (module, key, label, value, why) => value != null && value !== '' && rows.push({ id: `${module}:${key}`, module, key, label, value: String(value), current: String((cur[module] || {})[key] ?? ''), why });
  const folders = snap.folders || [];
  const notes = snap.notes || [];
  const tops = folders.filter((f) => !f.includes('/'));
  // groups: a top folder named for customers, clients or areas, or whose folders hold Projects folders
  const named = tops.find((f) => /customer|client|areas?\b/i.test(f));
  const holding = tops.find((f) => folders.filter((x) => x.startsWith(f + '/') && x.split('/').length === 3 && /^projects$/i.test(detectBase(x))).length >= 2);
  const groups = named || holding;
  if (groups) {
    add('tickets', 'customersFolder', 'Groups folder', groups, `Each folder inside ${groups} is a group.`);
    const word = /area/i.test(groups) ? 'Area' : /client/i.test(groups) ? 'Client' : 'Customer';
    add('tickets', 'groupLabel', 'Group name', word, `From the folder name ${groups}.`);
  }
  // the property naming a note's group: the commonest of customer, client and area
  const props = {};
  for (const n of notes) for (const k of ['customer', 'client', 'area']) if (n.fm && n.fm[k] != null && n.fm[k] !== '') props[k] = (props[k] || 0) + 1;
  const [prop, pn] = detectTop(props);
  if (prop) add('tickets', 'groupProperty', 'Group properties', prop, `${pn} notes have a ${prop} property.`);
  // the project tag: the commonest of project / projects on notes that have a status
  const ptags = {};
  for (const n of notes) if (n.fm && n.fm.status != null) for (const t of n.tags || []) if (/^projects?$/i.test(t)) ptags[t] = (ptags[t] || 0) + 1;
  const [ptag, ptn] = detectTop(ptags);
  if (ptag) add('tickets', 'projectTag', 'Project tag', ptag, `${ptn} notes with a status are tagged ${ptag}.`);
  // PARA project folders: a top folder called Projects (1.Projects)
  const pf = tops.find((f) => /^\d*\.?\s*projects$/i.test(f));
  if (pf && pf !== groups) add('tickets', 'projectFolders', 'Project folders', pf, `Each folder in ${pf} is a project.`);
  // the task tag: tags on task lines, those on at least a fifth of them
  if (snap.taskLines) {
    const common = Object.entries(snap.taskTags || {})
      .filter(([t, n]) => n >= snap.taskLines / 5 && /^(task|tasks|todo)$/i.test(t))
      .sort((a, b) => b[1] - a[1])
      .map(([t]) => `#${t}`);
    if (common.length) add('tasks', 'taskTag', 'Task tags', common.join(', '), `On ${common.map((t) => snap.taskTags[t.slice(1)]).join(' and ')} of ${snap.taskLines} task lines.`);
  }
  // templates: in the templates folder, a project note and an inbox note
  const tf = snap.templateFolder || (folders.find((f) => /templates?$/i.test(detectBase(f))) || '');
  if (tf) {
    const tpl = notes.filter((n) => n.path.startsWith(tf + '/'));
    // a project template: "project_template" before other notes with project in the name
    const proj = tpl.find((n) => /project.?template/i.test(detectBase(n.path))) || tpl.find((n) => /project/i.test(detectBase(n.path)));
    if (proj) add('tickets', 'projectTemplate', 'Project template', proj.path, `In ${tf}.`);
    const inbox = tpl.find((n) => /inbox/i.test(detectBase(n.path)));
    if (inbox) add('deck', 'inboxTemplate', 'Inbox template', inbox.path, `In ${tf}.`);
  }
  // the inbox folder, the base folder (PARA Resources) and an archive to leave out
  const inbox = folders.filter((f) => /^inbox$/i.test(detectBase(f))).sort((a, b) => a.length - b.length)[0];
  if (inbox) add('deck', 'inboxFolder', 'Inbox folder', inbox, 'A folder called Inbox.');
  const res = tops.find((f) => /^\d*\.?\s*resources$/i.test(f));
  if (res) add('kernel', 'baseFolder', 'Base folder', res, 'Where the plugin keeps its own notes (Todo, reviews, pin board…).');
  const arch = tops.find((f) => /archive/i.test(f));
  if (arch && !(cur.deck && cur.deck.excludeFolders)) add('deck', 'excludeFolders', 'Excluded folders', arch, 'Left out of stats and lists.');
  // an empty location means <base folder>/<name>: the same as finding exactly that
  const baseF = ((cur.kernel || {}).baseFolder || '').replace(/\/+$/, '');
  const fallback = { 'deck:inboxFolder': baseF ? `${baseF}/Inbox` : 'Inbox' };
  const same = (r) => [r.current, !r.current && fallback[r.id]].some((c) => c && r.value.trim().toLowerCase() === String(c).trim().toLowerCase());
  return rows.map((r) => Object.assign(r, { same: same(r) }));
}

/** The vault, as detectConventions reads it. */
function detectSnapshot(app) {
  const folders = [];
  const notes = [];
  const taskTags = {};
  let taskLines = 0;
  for (const f of app.vault.getAllLoadedFiles()) if (f instanceof TFolder && f.path !== '/') folders.push(f.path);
  for (const f of app.vault.getMarkdownFiles()) {
    const c = app.metadataCache.getFileCache(f) || {};
    const fm = c.frontmatter || {};
    const tags = (getAllTags(c) || []).map((t) => t.replace(/^#/, ''));
    notes.push({ path: f.path, tags, fm });
    const tasks = (c.listItems || []).filter((li) => li.task !== undefined).map((li) => li.position.start.line);
    if (!tasks.length) continue;
    taskLines += tasks.length;
    const lines = new Set(tasks);
    for (const t of c.tags || []) if (lines.has(t.position.start.line)) taskTags[t.tag.replace(/^#/, '')] = (taskTags[t.tag.replace(/^#/, '')] || 0) + 1;
  }
  const tp = app.internalPlugins && app.internalPlugins.getPluginById && app.internalPlugins.getPluginById('templates');
  const templateFolder = (tp && tp.enabled && tp.instance && tp.instance.options && tp.instance.options.folder) || '';
  return { folders, notes, taskTags, taskLines, templateFolder: templateFolder.replace(/\/+$/, '') };
}

class DetectModal extends Modal {
  /** mother: the kernel plugin; onDone: redraw the settings page */
  constructor(mother, onDone) {
    super(mother.app);
    this.mother = mother;
    this.onDone = onDone;
  }
  onOpen() {
    const m = this.mother;
    this.modalEl.addClass('nd-modal', 'nd-detect');
    this.titleEl.setText(`What ${appName()} found in your vault`);
    const c = this.contentEl;
    c.createEl('p', { cls: 'setting-item-description', text: 'Tick what you want to use. This only changes the plugin’s settings, never your notes. Rows that match what is set now are marked Already set.' });
    const cur = { kernel: { baseFolder: m.state.baseFolder || '' } };
    for (const [k, id] of [['tickets', 'neon-tickets'], ['tasks', 'neon-tasks'], ['deck', 'neon-deck']]) cur[k] = (m.modules.get(id) || {}).settings || {};
    const rows = detectConventions(detectSnapshot(this.app), cur).filter((r) => r.module === 'kernel' || cur[r.module] !== undefined);
    if (!rows.length) c.createEl('p', { text: 'Nothing to suggest: the settings already match what is in your vault, or the vault has none of the usual folders and tags yet.' });
    this.picked = new Set();
    for (const r of rows) {
      const row = c.createEl('label', { cls: 'nd-detect-row' + (r.same ? ' is-same' : '') });
      const box = row.createEl('input', { attr: { type: 'checkbox' } });
      box.disabled = r.same;
      box.addEventListener('change', () => (box.checked ? this.picked.add(r) : this.picked.delete(r)));
      const text = row.createDiv('nd-detect-text');
      text.createDiv({ cls: 'nd-detect-name', text: r.label });
      text.createDiv({ cls: 'nd-detect-value', text: r.value });
      text.createDiv({ cls: 'nd-detect-why', text: r.same ? 'Already set' : `${r.why}${r.current ? ` Now: ${r.current}.` : ''}` });
    }
    const bar = c.createDiv('modal-button-container');
    button(bar, { text: 'Cancel', onClick: () => this.close() });
    button(bar, { text: 'Apply', cls: 'mod-cta', onClick: () => this.apply() });
  }
  async apply() {
    const m = this.mother;
    const by = { tickets: 'neon-tickets', tasks: 'neon-tasks', deck: 'neon-deck' };
    for (const r of this.picked) {
      if (r.module === 'kernel') {
        await m.setBaseFolder(r.value);
        continue;
      }
      const mod = m.modules.get(by[r.module]);
      if (!mod) continue;
      mod.settings[r.key] = r.value;
      if (r.module === 'tasks' && r.key === 'taskTag') NEON_PLAN.taskTag = r.value;
      if (r.module === 'tickets' && mod.applyProjectSettings) mod.applyProjectSettings();
      await mod.saveSettings();
      if (mod.emitSoon) mod.emitSoon();
      else if (mod.emit) mod.emit();
    }
    if (this.picked.size) new Notice(`${appName()}: ${this.picked.size} setting${this.picked.size === 1 ? '' : 's'} updated`);
    this.close();
    if (this.onDone) this.onDone();
  }
  onClose() {
    this.contentEl.empty();
  }
}
