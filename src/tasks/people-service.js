/* ---- People's service from Tasks (1.16) ---------------------------------------------------------------------------
 * peopleTasks(path): open tasks (as the Tasks section counts them, project tasks included) in the person's own note
 * or linking to it. Offered as a Deck API service by hookDeck; People hides the part when Tasks is off. */
Object.assign(NeonTasks.prototype, {
  async peopleTasks(path) {
    const all = await this.collectTasks({ projects: true });
    const mc = this.app.metadataCache;
    return all.filter((t) => t.file.path === path || peopleLinkTargets(t.raw).some((x) => { const f = mc.getFirstLinkpathDest(x, t.file.path); return f && f.path === path; }));
  },
});

/** Wiki-link targets in a task's text (no embeds). */
function peopleLinkTargets(text) {
  const out = [];
  const re = /(!?)\[\[([^\]|#]+)/g;
  let m;
  while ((m = re.exec(String(text || '')))) if (!m[1]) out.push(m[2].trim().replace(/\\$/, '').trim());
  return out;
}
