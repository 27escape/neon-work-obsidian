/* ---- settings on Obsidian's settings API: the pure helpers ------------------------------------------------------
 * A module describes its settings as plain items (settingItems()) with local keys; the kernel's tab prefixes the keys
 * with the module id so one getControlValue / setControlValue can route each key to its owner. */

/** A deep copy of the items with every control key prefixed by `${id}.` (groups, lists and pages are walked). */
function settingsPrefix(items, id) {
  return (items || []).map((it) => {
    const copy = Object.assign({}, it);
    if (it.control) copy.control = Object.assign({}, it.control, { key: `${id}.${it.control.key}` });
    if (Array.isArray(it.items)) copy.items = settingsPrefix(it.items, id);
    return copy;
  });
}

/** 'neon-people.every' -> { owner: 'neon-people', key: 'every' }; a key without a dot -> null. */
function settingsRoute(key) {
  const i = typeof key === 'string' ? key.indexOf('.') : -1;
  return i < 0 ? null : { owner: key.slice(0, i), key: key.slice(i + 1) };
}

/** Every control key in the items, deep. */
function settingsKeys(items) {
  const out = [];
  for (const it of items || []) {
    if (it.control && it.control.key !== undefined) out.push(it.control.key);
    if (Array.isArray(it.items)) out.push(...settingsKeys(it.items));
  }
  return out;
}

const LINT_PROPER = new Set(['Obsidian', 'Neon', 'Work', 'Templater', 'Dataview', 'At', 'People', 'Planning', 'Todo', 'Inbox', 'Areas', 'Claude', 'PARA', 'UK', 'ISO', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Dashboard', 'Tasks', 'Projects', 'Research', 'Time', 'Theme', 'Write']);

/** Problems with the items' wording against the settings guidelines (sentence case, short one-sentence descriptions). */
function settingsLint(items, depth = 0) {
  const problems = [];
  const sentence = (text, where) => {
    const words = String(text).split(/\s+/).filter(Boolean);
    if (/^[a-z]/.test(words[0] || '')) problems.push(`${where}: "${text}" does not start with a capital`);
    else if (words.slice(1).some((w) => /^[A-Z][a-z]/.test(w) && !LINT_PROPER.has(w.replace(/[^A-Za-z]/g, '')))) problems.push(`${where}: "${text}" is not in sentence case`);
  };
  for (const it of items || []) {
    const label = it.heading || it.name;
    if (it.heading) {
      sentence(it.heading, 'heading');
      if (/settings/i.test(it.heading)) problems.push(`heading: "${it.heading}" says "settings"`);
    } else if (it.name) sentence(it.name, 'name');
    if (typeof it.desc === 'string') {
      if (it.desc.length > 120) problems.push(`${label}: desc is ${it.desc.length} characters (max 120)`);
      if (/[.!?]\s+\S/.test(it.desc)) problems.push(`${label}: desc has more than one sentence`);
    }
    if (depth === 0 && it.control && it.control.type === 'textarea') problems.push(`${label}: a textarea on the top level`);
    if (Array.isArray(it.items)) problems.push(...settingsLint(it.items, depth + 1));
  }
  return problems;
}
