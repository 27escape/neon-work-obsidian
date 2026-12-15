/* ------------------------------------------------------------------ */
/* Dashboard: constants                                                */
/* ------------------------------------------------------------------ */
const VIEW_DASH = 'neon-deck-dashboard';
const VIEW_CARDS = 'neon-deck-cards';
const VIEW_GRAPH = 'neon-deck-graph';
const VIEW_INBOX = 'neon-inbox-view'; // fork: the Inbox tab
const VIEW_WEEK = 'neon-week'; // 1.8: This week (week-view.js)
/** Neon views that live in the main pane (folded into one pane once, see foldNeonTabs). */
const MAIN_VIEWS = [VIEW_DASH, VIEW_CARDS, VIEW_GRAPH, 'neon-deck-tickets', 'neon-time', 'neon-tasks-view', 'neon-research', VIEW_INBOX, VIEW_WEEK]; // fork: + Tasks, Research, Inbox, This week

const PALETTE = ['#c6e651', '#e5506a', '#7fb3c9', '#d9c56a', '#e4e6ea', '#b9a0d6', '#5fcf96', '#e08a5a', '#8f86b8', '#8f95a0'];
const IMG_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif']);

/** Folder icon colours: theme colours first (they follow the theme), then fixed ones; a picker allows any #rrggbb. */
const FOLDER_COLORS = ['var(--nd-accent)', 'var(--nd-go)', 'var(--nd-info)', 'var(--nd-warn)', '#e5506a', '#f59e0b', '#84cc16', '#14b8a6', '#3b82f6', '#a855f7', '#ec4899', '#94a3b8'];
const FOLDER_COLOR_RE = /^(#[0-9a-f]{6}|var\(--nd-[a-z0-9-]+\))$/i;
// fork: Neon Work's own palettes (tools/palettes.mjs makes their colours; a test checks these lists match it)
const THEMES = ['harbour', 'ember', 'moss', 'sandstone', 'dusk', 'terminal', 'glacier', 'orchard', 'neon'];
const THEME_LABEL = {
  harbour: 'Harbour', ember: 'Ember', moss: 'Moss', sandstone: 'Sandstone', dusk: 'Dusk', terminal: 'Terminal', glacier: 'Glacier', orchard: 'Orchard', neon: 'Neon',
};
const THEME_PATTERN = {
  harbour: 'hex', ember: 'graph', moss: 'contours', sandstone: 'contours', dusk: 'waves', terminal: 'dots', glacier: 'iso', orchard: 'dots', neon: 'stripes',
};
// the themes before 1.6 (from Neon Deck), and the palette a saved choice moves to
const OLD_THEMES = { marathon: 'ember', cyberpunk: 'neon', calm: 'moss', paper: 'sandstone', night: 'dusk', phosphor: 'terminal', blueprint: 'harbour', strawberry: 'orchard', blackice: 'glacier' };

/** Short lines Claude wrote for the ticker; roughly one in ten items. */
const SIGNOFFS = [
  'Signal clean, deck quiet, go',
  'One thing at a time',
  'Breaks are part of the work',
  'Ship it, then polish',
  'Log it and let it go',
  'Fewer tabs, more done',
  'Your future self says thanks',
  'Pattern stable, operator steady',
  'Small steps still move projects',
  'Write it down, clear the cache',
  'Good work today — C.',
  'Drink some water',
];

const DEFAULT_SETTINGS = {
  name: '',
  openDashboardOnStartup: true,
  notesSeen: '', // 1.16: the last version whose release notes were opened (the Release notes button's dot)
  mobileButtons: 'icons', // 1.15.1: the dashboard's top buttons on phones and tablets: 'icons' (icons only) or 'short' (short labels)
  theme: 'harbour',
  pattern: 'auto',
  settingsVersion: 3,
  pinnedFolders: [],
  folderColors: {}, // folder path -> icon colour chosen by hand (beats the category colour)
  // fork: no Core folder. Every location is its own setting; nothing is created until a feature that needs it is used.
  coreFolder: '', // unused (kept so older data files load)
  coreTidied: true, // unused: the move into Core was removed
  // fork: '' = the default name inside the base folder (Neon Work → Base folder)
  reviewFolder: '',
  reviewTemplate: '', // unused since 1.8 (the weekly review note became the This week view); kept so older data loads
  inboxPath: '', // unused
  inboxFolder: '', // fork: inbox notes go here ('' = <base folder>/Inbox)
  inboxTag: 'inbox', // fork: tag on every inbox note
  inboxStatus: 'waiting', // fork: status on every inbox note
  inboxCard: true, // fork: Inbox card on the dashboard
  inboxDone: 'completed, cancelled, stopped, done, closed, processed, filed', // fork: inbox notes with these statuses are dealt with
  inboxTemplate: '', // fork: template for those notes
  pinBoardPath: '',
  pinnedFolder: '', // files dropped onto the pin board from outside Obsidian
  bridgeFolder: '',
  excludeFolders: '',
  excludeUnderscore: true, // fork: folders whose name starts with "_" (e.g. _claude) count as excluded
  excludeTags: '', // fork: notes with one of these tags (properties) are ignored, e.g. vault_index
  excludeTemplates: true,
  // fork: the Claude card — notes by their claude property
  claudeCard: true,
  dashLayout: null, // fork 1.6: the dashboard's grid of card areas (dash-layout.js); read as rows since 1.8, then cleared
  dashRows: null, // 1.8: the dashboard's rows (dash-layout.js); null = the standard ones (the desktop's since 1.11)
  dashByKind: { tablet: null, phone: null }, // 1.11: the tablet's and phone's own layouts, { rows } (device.js)
  lookByKind: { tablet: null, phone: null }, // 1.11: the tablet's and phone's own look, { theme, pattern } (device.js)
  dashHidden: [], // fork 1.6: cards hidden with Edit layout
  areasCard: false, // fork: an Areas card (groups) in the Claude card's place
  claudeProperty: 'claude',
  claudeWaiting: 'process, refine',
  claudeReview: 'updated',
  excludeArchive: true, // fork: also ignore top-level folders with “archive” in their name (e.g. 4.Archive) // fork: also ignore the templates folder(s) of the core Templates plugin and Templater
  // fork: daily notes when Obsidian's core Daily notes plugin is off (otherwise its own settings are used)
  dailyFolder: '',
  dailyFormat: 'YYYY-MM-DD',
  dailyTemplate: '',
  dailySeeded: false, // fork: the three above were filled in once from the core Daily notes plugin
  cardsInSidebar: true,
  replaceFileExplorer: true,
  // showCapture (the Quick capture card) was removed in 1.5.5: the quick capture panel does it; an old value is ignored
  cardSort: 'created-prop',
  cardMode: 'cards',
  seen: {},
  graphMaxNodes: 120,
  graphWindow: 4,
  extraStopwords: '',
  weaveIgnore: [], // 1.7: Weave pairs set aside, 'path → path'
  weaveSkip: '', // 1.9: folders the Weave leaves out (comma-separated), e.g. 2.Resources/Logs
};
/** Upstream 1.2 keys that moved to the Tickets module (now Projects) or were removed; dropped after migration. */
const OLD_KEYS = ['glass', 'intensity', 'styleVersion', 'stampDone', 'revisitDays']; // revisitDays: Revisit, removed

function countWords(text) {
  const m = stripFrontmatter(text).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
  return m ? m.length : 0;
}
/** Tiny inline sparkline (7 values). */
function sparkline(parent, values) {
  const w = 54;
  const h = 18;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`).join(' ');
  const svg = parent.createSvg('svg', { cls: 'nd-spark', attr: { viewBox: `0 0 ${w} ${h}`, width: w, height: h } });
  // pathLength 1: the line can be drawn in with CSS (stroke-dashoffset 1 -> 0)
  svg.createSvg('polyline', { attr: { points: pts, pathLength: '1', fill: 'none', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } });
  return svg;
}

