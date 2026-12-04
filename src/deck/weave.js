/* ---- Weave (1.7): notes that mention each other without linking ----------------------------------------------------
 * In the Graph tab's panel. For the notes in the graph's scope, finds where one note names another (its file name or
 * an alias) in plain text but has no link to it. Link turns that first mention into a link (only when you click it);
 * Ignore sets the pair aside (setting weaveIgnore). Frontmatter, code, comments, links and web addresses are skipped.
 * Folders in the setting weaveSkip (1.9) are left out, as mentioners and as notes mentioned (Skip folder adds one).
 * Names that make poor matches are left out: shorter than 4 letters, dates and times, single common words, and
 * person notes (@Name). A one-word name keeps its capitals: CLAUDE.md isn't named by every "Claude". */

const WEAVE_STOP = new Set(STOPWORDS);
const WEAVE_GAP = /^[ \t\-–—_.,&'’]*$/; // what may sit between the words of a name ("Q4 plan – draft")

/** The folders in a weaveSkip setting: '2.Resources/Logs, Daily' → ['2.Resources/Logs', 'Daily'] (pure). */
const weaveFolders = (setting) => String(setting || '').split(',').map((x) => x.trim().replace(/^\/+|\/+$/g, '')).filter(Boolean);
/** Is a note in one of those folders (or below)? (pure) */
const weaveSkipped = (path, folders) => folders.some((d) => path === d || path.startsWith(`${d}/`));

/** The text with everything that isn't plain prose blanked out (same length, so positions still match). */
function weaveMask(text) {
  const blank = (m) => m.replace(/[^\n]/g, ' ');
  return String(text || '')
    .replace(/^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/, blank)
    .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, blank)
    .replace(/%%[\s\S]*?%%/g, blank)
    .replace(/`[^`\n]*`/g, blank)
    .replace(/!?\[\[[^\]\n]*\]\]/g, blank)
    .replace(/!?\[[^\]\n]*\]\([^)\n]*\)/g, blank)
    .replace(/\b(?:https?|obsidian|file):\/\/\S+/g, blank)
    .replace(/\S+@\S+\.\S+/g, blank)
    .replace(/<[^>\n]+>/g, blank)
    .replace(/(^|\s)#[^\s#]+/g, blank);
}
/** A one-word name keeps its own capitals: Kubernetes (or kubernetes) matches "Kubernetes"; CLAUDE doesn't match "Claude"; nothing matches "ideas". */
const weaveOneWord = (tok, raw) => /^\p{Lu}/u.test(tok) && tok.slice(1) === raw.slice(1);
const weaveWords = (s) => [...String(s).matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ w: m[0], at: m.index }));

/** Can this name be looked for? Returns its words, or null. */
function weaveName(name) {
  const n = String(name || '').trim();
  if (n.replace(/[^\p{L}\p{N}]/gu, '').length < 4) return null;
  if (/^[\d\s_.:\-–/]+$/.test(n)) return null; // 2026-11-30, 20261119_093015
  const words = weaveWords(n).map((x) => x.w.toLowerCase());
  if (!words.length) return null;
  if (words.length === 1 && (WEAVE_STOP.has(words[0]) || words[0].length < 5 || /^\d+$/.test(words[0]))) return null;
  if (words.every((w) => WEAVE_STOP.has(w) || /^\d+$/.test(w))) return null;
  return words;
}

/**
 * docs: [{ path, text }]; notes: [{ path, names: [file name, ...aliases] }]; linked(a, b): a already links to b.
 * → [{ from, to, name, count, snippet, mutual }] by pair, mutual pairs first, then the most mentions. In one go (the
 * tests); the Graph view runs the same steps itself, pausing between notes (weaveFor).
 */
function weaveFind(docs, notes, linked = () => false, ignore = []) {
  const w = weaveStart(notes, linked, ignore);
  for (const d of docs) weaveScan(w, d);
  return weaveResult(w);
}
/** The names to look for, indexed (pure; the first step of weaveFind, split so the view can pause between notes). */
function weaveStart(notes, linked = () => false, ignore = []) {
  // a name more than one note answers to (three README notes) says nothing about which one is meant
  const owners = new Map();
  for (const n of notes) for (const name of new Set(n.names.map((x) => String(x).trim().toLowerCase()))) owners.set(name, (owners.get(name) || 0) + 1);
  // 1.11.2 (review R5.1): names are looked up by their first two words ("meeting budget"), one-word names by that word,
  // so a common first word ("Meeting …", "Project …") finds only the few names that fit, not hundreds
  const first = new Map(); // "first second" (or "only") → [{ to, words, name }]
  const seenName = new Set();
  for (const n of notes)
    for (const name of /^@/.test(n.names[0] || '') ? [] : n.names) { // person notes (@Name) are Planning's owners, not the Weave's
      const words = weaveName(name);
      if (!words || owners.get(String(name).trim().toLowerCase()) > 1) continue;
      const id = `${n.path}\u0001${words.join(' ')}`;
      if (seenName.has(id)) continue;
      seenName.add(id);
      const key = words.slice(0, 2).join(' ');
      (first.get(key) || first.set(key, []).get(key)).push({ to: n.path, words, name, raw: weaveWords(name)[0].w });
    }
  return { first, linked, skip: new Set(ignore), found: new Map() }; // found: 'from\u0001to' → { from, to, name, count, at, text }
}
/** Look for the names in one note (adds to w.found). */
function weaveScan(w, d) {
  const { first, found, skip, linked } = w;
  const masked = weaveMask(d.text);
  const toks = weaveWords(masked);
  const low = toks.map((t) => t.w.toLowerCase());
  for (let i = 0; i < toks.length; i++) {
    const one = first.get(low[i]);
    const two = i + 1 < toks.length ? first.get(`${low[i]} ${low[i + 1]}`) : null;
    if (!one && !two) continue;
    for (const c of one && two ? [...one, ...two] : one || two) {
      if (c.to === d.path) continue;
      let ok = i + c.words.length <= toks.length;
      for (let k = 1; ok && k < c.words.length; k++) {
        const a = toks[i + k - 1];
        ok = low[i + k] === c.words[k] && WEAVE_GAP.test(masked.slice(a.at + a.w.length, toks[i + k].at));
      }
      if (!ok) continue;
      if (c.words.length === 1 && !weaveOneWord(toks[i].w, c.raw)) continue; // a one-word name: as written, capitalised
      const last = toks[i + c.words.length - 1];
      const end = last.at + last.w.length;
      if (/[\p{L}\p{N}]/u.test(masked[end] || '')) continue;
      const key = `${d.path}\u0001${c.to}`;
      const hit = found.get(key);
      if (hit) hit.count++;
      else if (!skip.has(`${d.path} → ${c.to}`) && !linked(d.path, c.to)) found.set(key, { from: d.path, to: c.to, name: c.name, count: 1, at: toks[i].at, end, text: d.text });
    }
  }
}
/** The pairs found, mutual ones joined (pure). */
function weaveResult(w) {
  const out = [];
  const done = new Set();
  for (const [key, h] of w.found) {
    if (done.has(key)) continue;
    const back = w.found.get(`${h.to}\u0001${h.from}`);
    done.add(key);
    if (back) done.add(`${h.to}\u0001${h.from}`);
    out.push({ from: h.from, to: h.to, name: h.name, count: h.count + (back ? back.count : 0), snippet: weaveSnippet(h.text, h.at, h.end), mutual: !!back });
  }
  return out.sort((a, b) => b.mutual - a.mutual || b.count - a.count || a.from.localeCompare(b.from));
}

/** About 90 characters of the line around a mention, markdown marks taken out. */
function weaveSnippet(text, at, end) {
  const s = text.lastIndexOf('\n', at - 1) + 1;
  let e = text.indexOf('\n', end);
  if (e < 0) e = text.length;
  const from = Math.max(s, at - 40);
  const to = Math.min(e, end + 50);
  const clean = (x) => x.replace(/^\s*(?:[-*+]\s+(?:\[.\]\s+)?|#+\s+|>\s*|\d+\.\s+)/, '').replace(/[*_]{1,3}|==/g, '');
  return `${from > s ? '…' : ''}${clean(text.slice(from, to)).trim()}${to < e ? '…' : ''}`;
}

/** The note with its first plain mention of a name made into a link: [[link]] or [[link|as written]]. */
/** Is offset `at` on a table row (pure)? A line with a | that starts with one, or sits in a block with a |---| row. */
const WEAVE_TABLE_RULE = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
function weaveInTable(text, at) {
  const lines = String(text || '').split('\n');
  const n = String(text || '').slice(0, at).split('\n').length - 1;
  const row = (lines[n] || '').replace(/\r$/, '');
  if (!row.includes('|')) return false;
  if (/^\s*\|/.test(row)) return true;
  const isRule = (l) => WEAVE_TABLE_RULE.test(l.replace(/\r$/, '')) && l.includes('-') && l.includes('|');
  for (let k = n; k >= 0 && lines[k].trim() && lines[k].includes('|'); k--) if (isRule(lines[k])) return true;
  for (let k = n + 1; k < lines.length && lines[k].trim() && lines[k].includes('|'); k++) if (isRule(lines[k])) return true;
  return false;
}
function weaveLink(text, name, link) {
  const words = weaveName(name);
  if (!words) return text;
  const masked = weaveMask(text);
  const toks = weaveWords(masked);
  for (let i = 0; i + words.length <= toks.length; i++) {
    let ok = true;
    for (let k = 0; ok && k < words.length; k++) ok = toks[i + k].w.toLowerCase() === words[k] && (k === 0 || WEAVE_GAP.test(masked.slice(toks[i + k - 1].at + toks[i + k - 1].w.length, toks[i + k].at)));
    if (!ok || (words.length === 1 && !weaveOneWord(toks[i].w, weaveWords(name)[0].w))) continue;
    const last = toks[i + words.length - 1];
    const at = toks[i].at;
    const end = last.at + last.w.length;
    if (/[\p{L}\p{N}]/u.test(masked[end] || '')) continue;
    const as = text.slice(at, end);
    const pipe = weaveInTable(text, at) ? '\\|' : '|'; // 1.11.2 (review R2.3): a bare | would split a table cell
    return `${text.slice(0, at)}[[${as === link ? link : `${link}${pipe}${as}`}]]${text.slice(end)}`;
  }
  return text;
}

Object.assign(GraphView.prototype, {
  /** The Weave for this build of the graph: read once, then kept until the next rebuild. */
  async weaveFor(token) {
    if (this.weave && this.weave.token === token) return this.weave.list;
    const skip = weaveFolders(this.plugin.settings.weaveSkip);
    const files = this.scopeFiles().filter((f) => !weaveSkipped(f.path, skip)).slice(0, 1500);
    const texts = await Promise.all(files.map((f) => this.app.vault.cachedRead(f).catch(() => '')));
    const mc = this.app.metadataCache;
    const notes = files.map((f) => {
      const fm = (mc.getFileCache(f) || {}).frontmatter || {};
      const al = fm.aliases || fm.alias || [];
      return { path: f.path, names: [f.basename, ...(Array.isArray(al) ? al : [al]).filter((x) => typeof x === 'string')] };
    });
    const rl = mc.resolvedLinks;
    const w = weaveStart(notes, (a, b) => !!(rl[a] && rl[a][b]), this.plugin.settings.weaveIgnore || []);
    for (let i = 0; i < files.length; i++) {
      weaveScan(w, { path: files[i].path, text: texts[i] });
      // 1.11.2 (review R5.1): a breath every 100 notes, so Obsidian stays responsive in a large vault
      if (i % 100 === 99) {
        await new Promise((res) => window.setTimeout(res, 0));
        if (token !== this.buildToken) return [];
      }
    }
    const list = weaveResult(w);
    this.weave = { token, list };
    return list;
  },
  async renderWeave() {
    const sec = this.weaveEl;
    if (!sec) return;
    const token = this.buildToken;
    const box = sec.createDiv({ cls: 'nd-weave', text: 'Looking for unlinked mentions…' });
    let list;
    try {
      list = await this.weaveFor(token);
    } catch (e) {
      console.error(`${appName()} – Dashboard: weave`, e);
      box.setText('Could not read the notes.');
      return;
    }
    if (token !== this.buildToken || !box.isConnected) return;
    this.setCount(sec, list.length);
    box.empty();
    if (!list.length) {
      box.createDiv({ cls: 'nd-muted', text: 'No unlinked mentions here: where notes name each other, they’re linked.' });
      return;
    }
    box.createDiv({ cls: 'nd-muted', text: `${list.length} pair${list.length === 1 ? '' : 's'} of notes name each other without a link.` });
    const shown = this.weaveAll ? list : list.slice(0, 10);
    for (const w of shown) this.weaveRow(box, w);
    if (list.length > shown.length) {
      const more = button(box, { text: `Show all ${list.length}`, cls: 'nd-small', onClick: () => ((this.weaveAll = true), this.redrawWeave()) });
      more.addClass('nd-weave-more');
    }
  },
  redrawWeave() {
    if (!this.weaveEl) return;
    this.weaveEl.querySelectorAll('.nd-weave').forEach((x) => x.remove());
    this.renderWeave();
  },
  weaveRow(box, w) {
    const file = (p) => this.app.vault.getAbstractFileByPath(p);
    const a = file(w.from);
    const b = file(w.to);
    if (!(a instanceof TFile) || !(b instanceof TFile)) return;
    const card = box.createDiv('nd-gap nd-weave-pair');
    const line = card.createDiv('nd-gap-line');
    const na = line.createSpan({ cls: 'nd-weave-note', text: a.basename });
    line.createSpan({ cls: 'nd-gap-x', text: w.mutual ? '⟷' : '→' });
    const nb = line.createSpan({ cls: 'nd-weave-note', text: b.basename });
    this.plugin.bindFileMouse(na, a, this);
    this.plugin.bindFileMouse(nb, b, this);
    card.createDiv({ cls: 'nd-gap-q', text: w.snippet });
    card.createDiv({ cls: 'nd-gap-meta', text: `${w.mutual ? 'they name each other' : `“${w.name}” named`} · ${w.count} mention${w.count === 1 ? '' : 's'}, no link` });
    const row = card.createDiv('nd-gap-actions');
    button(row, { icon: 'link', text: w.mutual ? 'Link both' : 'Link', cls: 'mod-cta nd-small', onClick: () => this.weaveApply(w, a, b) });
    button(row, { icon: 'eye-off', text: 'Ignore', cls: 'nd-small', title: 'Set this pair aside', onClick: () => this.weaveIgnore(w) });
    const folder = a.parent && a.parent.path !== '/' ? a.parent.path : '';
    if (folder) button(row, { icon: 'folder-x', text: 'Skip folder', cls: 'nd-small', title: `Leave out ${folder} (its notes and those below it): Settings → Dashboard → Graph`, onClick: () => this.weaveSkipFolder(folder) });
  },
  /** Link the first mention in each note that names the other (both ways for a mutual pair). */
  async weaveApply(w, a, b) {
    const one = async (src, dst) => {
      const names = [dst.basename, ...(() => {
        const fm = (this.app.metadataCache.getFileCache(dst) || {}).frontmatter || {};
        const al = fm.aliases || fm.alias || [];
        return (Array.isArray(al) ? al : [al]).filter((x) => typeof x === 'string');
      })()];
      const link = this.app.metadataCache.fileToLinktext(dst, src.path, true);
      let done = false;
      await writeNote(this.app, src, (text) => {
        for (const n of names) {
          const next = weaveLink(text, n, link);
          if (next !== text) {
            done = true;
            return next;
          }
        }
        return text;
      });
      return done;
    };
    try {
      const n = (await one(a, b)) + (w.mutual ? await one(b, a) : 0);
      new Notice(n ? `Linked ${n === 2 ? 'both notes' : `${a.basename} to ${b.basename}`}` : 'The mention has changed since: rebuild the graph');
      this.weave = null;
      this.redrawWeave();
    } catch (e) {
      if (!(e && e.neonReadOnly)) {
        console.error(`${appName()} – Dashboard: weave link`, e);
        new Notice('Could not add the link');
      }
    }
  },
  /** Skip folder: the folder joins the setting, and the Weave is worked out again without it. */
  async weaveSkipFolder(folder) {
    const s = this.plugin.settings;
    s.weaveSkip = [...new Set([...weaveFolders(s.weaveSkip), folder])].join(', ');
    await this.plugin.saveSettings();
    new Notice(`The Weave leaves out ${folder} (Settings → Dashboard → Graph)`);
    this.weave = null;
    this.redrawWeave();
  },
  async weaveIgnore(w) {
    const s = this.plugin.settings;
    const keys = [`${w.from} → ${w.to}`, ...(w.mutual ? [`${w.to} → ${w.from}`] : [])];
    s.weaveIgnore = [...new Set([...(s.weaveIgnore || []), ...keys])];
    await this.plugin.saveSettings();
    if (this.weave) this.weave.list = this.weave.list.filter((x) => x !== w);
    this.redrawWeave();
  },
});
