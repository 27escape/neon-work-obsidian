/* ---- New note, by group and type (fork) ----------------------------------------
 * When the vault has a groups folder (customers: 1.Customers/<customer>/…; PARA: 2.Areas/<area>), the New note
 * card asks for a name, a group and a type, and puts the note in the type's folder from its template. */
/* The kinds of note New note offers are a list in the settings (noteTypes). A type has a name, a folder
 * ({group} = <groups folder>/<group>), a template, a tag for notes made without a template, and person
 * behaviour (@Name, aliases). Projects always go through New project. Older settings become this list once. */

/** The New note types from the settings, or built from the older per-kind settings (pure). */
function noteTypesFrom(s) {
  if (Array.isArray(s.noteTypes) && s.noteTypes.length) return s.noteTypes;
  const sub = (f) => (f ? `{group}/${f}` : '{group}');
  return [
    { name: 'Note', folder: '{group}', template: s.noteTemplate || '', tag: '', person: false },
    { name: 'Meeting', folder: sub(s.meetingsFolder || 'Meetings'), template: s.meetingTemplate || '', tag: 'meeting', person: false },
    { name: 'Person', folder: sub(s.peopleFolder || 'People'), template: s.personTemplate || '', tag: 'person', person: true },
    { name: 'Research', folder: sub(s.researchFolder || 'Research'), template: s.researchTemplate || '', tag: 'research', person: false },
  ];
}
/** Does a type's folder depend on the group? */
const typeUsesGroup = (type) => /\{group\}/i.test(type.folder || '');
/**
 * Where a new note of a type goes (pure). {group} needs a group; without one the note goes in the fallback
 * folder ('' = vault root). People notes get an @ in front of the name. With `here` (a folder path, '/' = vault
 * root) the note goes there instead, whatever the type's folder says.
 */
function newNotePath(type, groupsFolder, group, name, fallback, here = null) {
  let folder;
  if (here != null) folder = here || '/';
  else if (typeUsesGroup(type)) folder = group ? (type.folder || '').replace(/\{group\}/gi, `${groupsFolder}/${group}`) : fallback || '/';
  else folder = type.folder || fallback || '/';
  folder = normalizePath(folder.replace(/^\/+|\/+$/g, '') || '/');
  const file = type.person && !name.startsWith('@') ? `@${name}` : name;
  return { folder: !folder || folder === '.' ? '/' : folder, file };
}
/** Properties for a new note without a template (pure). */
function newNoteFrontmatter(type, title, day, group) {
  const lines = ['---', `title: ${JSON.stringify(title)}`, `created: ${day}`, `modified: ${day}`];
  if (type.person) {
    const plain = title.replace(/^@/, '');
    const first = plain.split(/\s+/)[0];
    lines.push('aliases:', `  - ${JSON.stringify(plain)}`);
    if (first && first !== plain) lines.push(`  - ${JSON.stringify(first)}`);
  }
  if (group) lines.push(`${groupProps()[0] || 'customer'}: ${JSON.stringify(group.toLowerCase())}`); // fork: the first group property
  const tag = String(type.tag || '').trim().replace(/^#/, '');
  if (tag) lines.push('tags:', `  - ${tag}`);
  lines.push('---', '');
  return lines.join('\n');
}

/** fork: where inbox notes go, for the dialog's hint. */
function inboxWhere(p) {
  const deck = neonPlugin(p.app, 'neon-deck');
  return deck && deck.inboxFolder ? deck.inboxFolder() : 'the inbox folder';
}
/** fork: New note's Inbox button: make the inbox note, drop an empty note New note was asked about, open it. */
async function openNewInbox(p, file, title) {
  const f = await p.inboxService()(title, '');
  if (file && file !== f && !(await p.app.vault.read(file)).trim()) await p.app.fileManager.trashFile(file);
  await openNewNote(p.app, f);
}

/**
 * Where New note will put a note called name in folder: { path, taken }. placeholder: the empty note Obsidian just made
 * (a link, Ctrl+N), which New note fills in when it has the same path, so it doesn't count as taken. taken: another
 * note has the name, so a number is added (the hint shows it).
 */
function newNoteHint(app, folder, name, placeholder = null) {
  const path = notePathIn(folder, name);
  const other = app.vault.getAbstractFileByPath(path);
  const taken = !!other && !(placeholder && other.path === placeholder.path);
  return { path: taken ? uniquePath(app, folder, name) : path, taken };
}
class CustomerNoteModal extends Modal {
  /** opts: { folder, file (an existing empty note), name } */
  constructor(plugin, opts = {}) {
    super(plugin.app);
    this.plugin = plugin;
    this.opts = opts;
  }
  onOpen() {
    const p = this.plugin;
    const s = p.settings;
    const { file } = this.opts;
    this.modalEl.addClass('nd-modal', 'nt-newnote');
    this.titleEl.setText('New note');
    const c = this.contentEl;
    const field = (label, hint) => {
      const f = c.createDiv('nt-field');
      const l = f.createDiv('nt-label');
      l.createSpan({ text: label });
      if (hint) l.createSpan({ cls: 'nt-hint', text: hint });
      return f;
    };
    const name = field('Name').createEl('input', { cls: 'nd-input', attr: { type: 'text', placeholder: 'Untitled' } });
    name.value = file ? file.basename : this.opts.name || '';
    this.types = noteTypesFrom(s);
    const kinds = this.types.map((t, i) => [String(i), t.name || 'Note']);
    if (p.inboxService()) kinds.push(['inbox', 'Inbox']); // fork
    if (p.ticketService()) kinds.push(['project', 'Project']);
    this.kind = pills(field('Kind'), kinds, '0', () => sync());
    const customers = CATS.map((k) => [k, CAT_LABEL[k] || k]);
    const here = this.opts.folder || (file && file.parent ? file.parent.path : '');
    const guess = pathCustomer(`${here}/x.md`) || '';
    // fork: "Put it in this folder": the folder New note was opened from, instead of the group and type folders
    const hereField = field('Folder');
    const hereLabel = hereField.createEl('label', { cls: 'nt-here' });
    const hereBox = hereLabel.createEl('input', { attr: { type: 'checkbox' } });
    hereLabel.createSpan({ text: `Put it in ${here && here !== '/' ? here : 'the vault root'}` });
    hereBox.checked = !!s.newNoteHere;
    this.here = () => (hereBox.checked && !['project', 'inbox'].includes(this.kind.get()) ? here || '/' : null);
    const groupField = field(groupWord());
    const sel = groupField.createEl('select', { cls: 'dropdown' });
    for (const [k, l] of customers) sel.createEl('option', { value: k, text: l });
    sel.createEl('option', { value: '', text: `No ${groupWord(false, true)} (${s.noCustomerFolder || 'vault root'})` });
    sel.value = guess;
    const where = c.createDiv({ cls: 'nt-note' });
    const row = c.createDiv('nd-modal-row');
    row.createDiv({ cls: 'nt-keys', text: 'Enter creates · Esc cancels' });
    button(row, { text: 'Cancel', onClick: () => this.close() });
    const go = button(row, { text: 'Create', cls: 'mod-cta', onClick: () => this.submit(name.value, sel.value) });
    const label = (k) => CAT_LABEL[k] || k;
    const sync = () => {
      const kind = this.kind.get();
      if (kind === 'project') where.setText(`Opens New project with this name and ${groupWord(false, true)}.`);
      else if (kind === 'inbox') where.setText(`Creates an inbox note in ${inboxWhere(p)}, tagged and marked to deal with later.`);
      else {
        const type = this.types[Number(kind)] || this.types[0];
        const { folder, file: fname } = newNotePath(type, NEON_CATS.customersFolder, sel.value ? label(sel.value) : '', safeName(name.value) || 'Untitled', s.noCustomerFolder, this.here());
        const { path, taken } = newNoteHint(this.app, folder, fname, file);
        where.setText(`Creates ${path}${(type.template || '').trim() ? ` from ${type.template.trim()}` : ''}${taken ? ` (a note called ${fname} is already there)` : ''}`);
      }
      go.querySelector('.nd-btn-label').setText(kind === 'project' ? 'Continue' : 'Create');
      hereField.toggle(kind !== 'project' && kind !== 'inbox');
      groupField.toggle(this.here() == null);
    };
    hereBox.addEventListener('change', () => {
      s.newNoteHere = hereBox.checked;
      p.saveSettings();
      sync();
    });
    sel.addEventListener('change', sync);
    name.addEventListener('input', sync);
    c.addEventListener('keydown', (e) => {
      const inFooter = e.target instanceof HTMLElement && e.target.closest('.nd-modal-row');
      if (e.key === 'Enter' && !e.isComposing && !inFooter) {
        e.preventDefault();
        this.submit(name.value, sel.value);
      }
    });
    sync();
    window.setTimeout(() => (name.focus(), name.select()), 20);
  }
  async submit(nameRaw, customerKey) {
    const p = this.plugin;
    const kind = this.kind.get();
    const title = safeName(nameRaw) || 'Untitled';
    const here = this.here();
    // fork: in this folder, the group comes from the folder (if it is inside one), not the hidden dropdown
    const key = here != null ? pathCustomer(`${here}/x.md`) || '' : customerKey;
    const customer = key ? CAT_LABEL[key] || key : '';
    this.close();
    try {
      const { file } = this.opts;
      if (kind === 'project') {
        if (file && !(await this.app.vault.read(file)).trim()) await this.app.fileManager.trashFile(file);
        return p.ticketService()({ title, customer });
      }
      if (kind === 'inbox') return void (await openNewInbox(p, file, title));
      const type = this.types[Number(kind)] || this.types[0];
      const { folder, file: fname } = newNotePath(type, NEON_CATS.customersFolder, customer, title, p.settings.noCustomerFolder, here);
      const day = moment();
      const tpl = await p.templateText(type.template, fname, day);
      const body = tpl != null ? tpl : newNoteFrontmatter(type, fname, day.format('YYYY-MM-DD'), customer);
      p.selfCreated.add('pending');
      let target;
      try {
        // the empty note Obsidian made (a link, Ctrl+N) already has this name and folder: fill it in, rather than make
        // a second note that gets " 1" (and bin the first)
        const fill = file && notePathIn(folder, fname) === file.path && !(await this.app.vault.read(file)).trim();
        if (fill) {
          await this.app.vault.process(file, () => body);
          target = tpl != null ? await runTemplater(this.app, file) : file;
        } else target = await createUnique(this.app, folder, fname, body, { templater: tpl != null });
      } finally {
        p.selfCreated.delete('pending');
      }
      if (file && file !== target && !(await this.app.vault.read(file)).trim()) await this.app.fileManager.trashFile(file);
      await openNewNote(this.app, target);
    } catch (e) {
      if (!(e && e.neonReadOnly)) {
        console.error(`${appName()} – Tasks: could not create the note`, e);
        new Notice('Could not create the note');
      }
    }
  }
  onClose() {
    this.contentEl.empty();
  }
}

Object.assign(NeonTasks.prototype, {
  /** A template note's text with {{title}}, {{date}}, {{time}} filled in, or null without one. */
  async templateText(path, title, day) {
    path = String(path || '').trim();
    if (!path) return null;
    const tf = this.app.metadataCache.getFirstLinkpathDest(path.replace(/\.md$/, ''), '') || this.app.vault.getAbstractFileByPath(normalizePath(path));
    if (!(tf instanceof TFile)) {
      new Notice(`Template “${path}” not found: using standard properties`);
      return null;
    }
    return applyTemplate(await this.app.vault.read(tf), day, title);
  },
});
