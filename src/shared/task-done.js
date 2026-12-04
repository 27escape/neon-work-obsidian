/* ---- completing a task line (1.12.0, review R4.2 / R4.3) ------------------------------------------------------
 * Shared by the Tasks card and Planning. A ✅ or ❌ date goes before a block id at the end of the line (^abc), so
 * links to that line keep working, as the Tasks plugin does. A recurring task (🔁) is completed by the Tasks plugin
 * itself when it is on (its public API), so it adds the next one exactly as ticking it in a note would; without it,
 * the line is ticked as before and the caller says the next one was not added. */

/** The text with `add` put before a trailing block id (" ^abc"), else at the end (pure). '' adds nothing. */
function beforeBlockId(text, add) {
  const s = String(text || '');
  if (!add) return s;
  const m = s.match(/\s+\^[\w-]+\s*$/u);
  return m ? `${s.slice(0, m.index)} ${add}${s.slice(m.index)}` : `${s} ${add}`;
}
/** Does a task line repeat (🔁)? */
const taskRecurs = (line) => /🔁/u.test(String(line || ''));
/** The Tasks plugin's API, when the plugin is on and offers task completion; else null. */
function tasksApi(app) {
  const p = app && app.plugins && app.plugins.plugins ? app.plugins.plugins['obsidian-tasks-plugin'] : null;
  const api = p && p.apiV1;
  return api && typeof api.executeToggleTaskDoneCommand === 'function' ? api : null;
}
/**
 * A recurring task line (open) completed by the Tasks plugin: the lines that replace it (the next occurrence and the
 * done task, in the order the plugin's setting gives), or null when it isn't recurring, the plugin is off, or the
 * plugin left the line as it was. line: without its line break; path: the note's path.
 */
function tasksCompleteRecurring(app, line, path) {
  if (!taskRecurs(line)) return null;
  const api = tasksApi(app);
  if (!api) return null;
  try {
    const out = api.executeToggleTaskDoneCommand(line, path);
    if (typeof out !== 'string' || out === line) return null;
    const lines = out.replace(/\r/g, '').split('\n').filter((l) => l !== '');
    return lines.length ? lines : null;
  } catch (e) {
    console.error(`${appName()}: the Tasks plugin could not complete a recurring task`, e);
    return null;
  }
}
/** The notice when a recurring task was ticked without the Tasks plugin. */
const TASK_RECUR_NOTE = 'Ticked. It repeats (🔁), but the next one is only added while the Tasks plugin is on.';
