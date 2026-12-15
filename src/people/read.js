/* ---- People (1.16): reading people from the vault, and Spoke today ------------------------------------------------
 * People come from the note index (notes with the person tag); contact-folder notes from their folders. Texts are kept
 * until the note's modified time changes. peopleBuild (collect.js) does the rest. */

Object.assign(NeonPeople.prototype, {
  /** The folders setting as a list ([] = the whole vault). */
  peopleFolders() {
    return String(this.settings.folders || '').split(',').map((x) => normalizePath(x.trim())).filter((x) => x && x !== '/');
  },
  /** Left out by the Dashboard: templates folders, archive folders and the excluded folders (as everywhere else). */
  excluded(file) {
    const deck = neonPlugin(this.app, 'neon-deck');
    return !!(deck && deck.isExcluded && deck.isExcluded(file));
  },
  /** A person note: the person tag in its tags property, inside the chosen folders, not in a left-out folder. */
  isPerson(file, fm) {
    const tag = String(this.settings.personTag || '').replace(/^#/, '').trim().toLowerCase();
    if (!tag || !file || file.extension !== 'md') return false;
    if (this.excluded(file)) return false;
    const folders = this.peopleFolders();
    if (folders.length && !folders.some((d) => file.path.startsWith(d + '/'))) return false;
    if (fm === undefined) fm = (this.app.metadataCache.getFileCache(file) || {}).frontmatter;
    return fmTags(fm).map((t) => t.replace(/^#/, '').toLowerCase()).includes(tag);
  },
  /** The contact folder a path is in ({ path, rule }) or null. */
  contactFolderOf(path) {
    return this.settings.contactFolders.find((c) => c && c.path && path.startsWith(normalizePath(c.path) + '/')) || null;
  },
  /** A change worth rebuilding for: a person, a contact-folder note or a Holidays note. */
  relevant(f, oldPath) {
    if (!f || !f.path) return false;
    const known = this.known || new Set(); // the people in the last build: a note that stopped being one still counts
    return known.has(f.path) || (!!oldPath && known.has(oldPath)) || !!(this.isPerson(f) || this.contactFolderOf(f.path) || (oldPath && this.contactFolderOf(oldPath)) || f.basename === NEON_PLAN.holidayName);
  },
  async readText(f) {
    const was = this.texts.get(f.path);
    if (was && was.mtime === f.stat.mtime) return was.text;
    const text = await this.app.vault.cachedRead(f);
    this.texts.set(f.path, { mtime: f.stat.mtime, text });
    return text;
  },
  /** Everyone, with their status (collect.js); one read at a time, kept until something changes. */
  people() {
    if (!this.peopleJob) this.peopleJob = this.readPeople().catch((e) => (console.error(`${appName()} – People`, e), []));
    return this.peopleJob;
  },
  async readPeople() {
    const app = this.app;
    const people = [];
    for (const e of noteIndex(app).entries()) if (this.isPerson(e.file, e.fm)) people.push({ path: e.file.path, basename: e.file.basename, fm: e.fm || {}, text: await this.readText(e.file) });
    const notes = [];
    for (const f of app.vault.getMarkdownFiles()) {
      const c = this.contactFolderOf(f.path);
      if (!c) continue;
      notes.push({ path: f.path, basename: f.basename, fm: (app.metadataCache.getFileCache(f) || {}).frontmatter || {}, text: await this.readText(f), rule: c.rule === 'attendees' ? 'attendees' : 'all' });
    }
    const resolve = (target, from) => {
      const f = app.metadataCache.getFirstLinkpathDest(target, from);
      return f ? f.path : null;
    };
    this.known = new Set(people.map((p) => p.path));
    return peopleBuild({ people, notes, settings: this.settings, today: moment().format('YYYY-MM-DD'), me: NEON_PLAN.me || '', resolve });
  },
  /** Spoke today: last_contact = today on the person's note (refused, with a notice, while read-only is on). */
  async spokeToday(path) {
    const f = this.app.vault.getAbstractFileByPath(path);
    if (!(f instanceof TFile)) return false;
    try {
      await this.app.fileManager.processFrontMatter(f, (fm) => {
        fm[this.settings.lastProp || 'last_contact'] = moment().format('YYYY-MM-DD');
      });
      this.emitSoon();
      return true;
    } catch (e) {
      return false; // read-only: the guard has said so
    }
  },
});
