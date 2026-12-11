/* ---- Inbox tab (fork) ----------------------------------------------------------------
 * The Inbox card full size in the main pane, listed in the sidebar with Dashboard, Tasks, Projects… */
class InboxView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.navigation = true; // part of the main pane's Back / Forward history
    this.plugin = plugin;
  }
  /** Back / Forward lead here (navHistory, src/shared/shared-notes.js). */
  async setState(state, result) {
    navHistory(result);
    await super.setState(state, result);
  }
  getViewType() {
    return VIEW_INBOX;
  }
  getDisplayText() {
    return 'Inbox';
  }
  getIcon() {
    return 'inbox';
  }
  async onOpen() {
    addHelpAction(this, 'dashboard'); // fork: the ? button in the header (src/shared/help.js)
    const p = this.plugin;
    const root = this.contentEl;
    root.empty();
    root.addClass('nd-root', 'nd-inbox-view');
    const inner = root.createDiv('nd-inbox-view-inner');
    const card = widget(inner, 'nd-inbox-page', 'Inbox', 'inbox', p.inboxFolder());
    p.mountInbox(card, this);
  }
  async onClose() {
    this.contentEl.empty();
  }
}
