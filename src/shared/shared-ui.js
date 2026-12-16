/* ---- shared UI helpers: modals, path suggestions, long press (split from shared.js) ---- */

/* ---- modals --------------------------------------------------------- */
class PromptModal extends Modal {
  constructor(app, { title, value = '', placeholder = '', cta = 'OK', onSubmit }) {
    super(app);
    Object.assign(this, { title, value, placeholder, cta, onSubmit });
  }
  onOpen() {
    this.modalEl.addClass('nd-modal');
    this.titleEl.setText(this.title);
    const input = this.contentEl.createEl('input', { cls: 'nd-input', attr: { type: 'text', placeholder: this.placeholder } });
    input.value = this.value;
    const submit = () => {
      const v = input.value.trim();
      this.close();
      this.onSubmit(v);
    };
    const row = this.contentEl.createDiv('nd-modal-row');
    button(row, { text: 'Cancel', onClick: () => this.close() });
    button(row, { text: this.cta, cls: 'mod-cta', onClick: submit });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        submit();
      }
    });
    window.setTimeout(() => {
      input.focus();
      input.select();
    }, 10);
  }
  onClose() {
    this.contentEl.empty();
  }
}
class ConfirmModal extends Modal {
  constructor(app, { title, text, cta = 'Confirm', warning = true, onConfirm }) {
    super(app);
    Object.assign(this, { title, text, cta, warning, onConfirm });
  }
  onOpen() {
    this.modalEl.addClass('nd-modal');
    this.titleEl.setText(this.title);
    this.contentEl.createEl('p', { text: this.text });
    const row = this.contentEl.createDiv('nd-modal-row');
    button(row, { text: 'Cancel', onClick: () => this.close() });
    button(row, {
      text: this.cta,
      cls: this.warning ? 'mod-warning' : 'mod-cta',
      onClick: () => {
        this.close();
        this.onConfirm();
      },
    });
  }
  onClose() {
    this.contentEl.empty();
  }
}

/* ---- path suggestions (fork) ----------------------------------------------
 * As you type in a folder or file setting, matching vault paths drop down (Obsidian's own suggest UI). */
const PathSuggestBase = obsidian.AbstractInputSuggest || null;
class PathSuggest extends (PathSuggestBase || class {}) {
  /** kind: 'folder' | 'file' (markdown notes) */
  constructor(app, inputEl, kind, onPick) {
    super(app, inputEl);
    this.inputEl = inputEl;
    this.kind = kind;
    this.onPick = onPick;
  }
  getSuggestions(q) {
    const t = String(q || '').trim().toLowerCase();
    const all = this.kind === 'folder' ? this.app.vault.getAllLoadedFiles().filter((f) => f instanceof TFolder && f.path !== '/') : this.app.vault.getMarkdownFiles();
    return all
      .filter((f) => f.path.toLowerCase().includes(t))
      .sort((a, b) => a.path.length - b.path.length || a.path.localeCompare(b.path))
      .slice(0, 50);
  }
  renderSuggestion(f, el) {
    el.setText(f.path);
  }
  selectSuggestion(f) {
    this.inputEl.value = f.path;
    this.inputEl.dispatchEvent(new Event('input'));
    if (this.onPick) this.onPick(f.path);
    this.close();
  }
}
/** Attach folder/file suggestions to a Setting text field (no-op on Obsidian versions without the API). */
function suggestPaths(app, text, kind) {
  if (PathSuggestBase && text && text.inputEl) new PathSuggest(app, text.inputEl, kind);
  return text;
}

/* ---- long press = right-click on phones and tablets (fork) ------------------------------
 * Inside Neon Work's own views, holding a finger still for half a second sends the same
 * "contextmenu" event a right-click does, so every row menu works by touch. The tap that
 * ends the press is swallowed, and a native long-press menu (Android) is not shown twice. */
const LONG_PRESS_MS = 500;
function installLongPress(plugin) {
  let timer = null;
  let start = null;
  let firedAt = 0;
  const inNeon = (el) => !!(el && el.closest && el.closest('.workspace-leaf-content[data-type^="neon"], .nd-island'));
  const cancel = () => {
    if (timer) window.clearTimeout(timer);
    timer = null;
  };
  plugin.registerDomEvent(document, 'pointerdown', (e) => {
    cancel();
    if (e.pointerType !== 'touch' || !inNeon(e.target)) return;
    if (e.target.closest('.nd-row-bar, .nd-edit-panel, .nd-edit-bar')) return; // 1.11: Edit layout (drag a row's height)
    start = { x: e.clientX, y: e.clientY, target: e.target };
    timer = window.setTimeout(() => {
      timer = null;
      firedAt = Date.now();
      start.target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: start.x, clientY: start.y, view: window }));
    }, LONG_PRESS_MS);
  }, true);
  plugin.registerDomEvent(document, 'pointermove', (e) => {
    if (timer && start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) cancel();
  }, true);
  for (const ev of ['pointerup', 'pointercancel']) plugin.registerDomEvent(document, ev, cancel, true);
  const recent = () => Date.now() - firedAt < 800;
  // the tap that ends a long press must not also open the row
  plugin.registerDomEvent(document, 'click', (e) => {
    if (recent() && inNeon(e.target)) (e.preventDefault(), e.stopPropagation());
  }, true);
  // Android also sends its own contextmenu on a long press: one menu is enough
  plugin.registerDomEvent(document, 'contextmenu', (e) => {
    if (e.isTrusted && recent() && inNeon(e.target)) (e.preventDefault(), e.stopPropagation());
  }, true);
  plugin.register(cancel);
}

/**
 * A search box with Obsidian's clear (×) button, shown only while something is typed (2.0, Kevin 16 Dec).
 * Clicking × or pressing Escape empties it; onChange gets the raw text each time. Returns the input.
 */
function searchBox(parent, placeholder, onChange) {
  const wrap = parent.createDiv({ cls: 'search-input-container nd-searchbox' });
  const input = wrap.createEl('input', { attr: { type: 'text', placeholder, spellcheck: 'false', enterkeyhint: 'search' } });
  const clear = wrap.createDiv({ cls: 'search-input-clear-button', attr: { 'aria-label': 'Clear' } });
  const sync = () => clear.toggleClass('is-hidden', !input.value);
  const empty = () => {
    input.value = '';
    sync();
    onChange('');
    input.focus();
  };
  input.addEventListener('input', () => (sync(), onChange(input.value)));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && input.value) (e.preventDefault(), empty());
  });
  clear.addEventListener('click', empty);
  sync();
  return input;
}
