/* ---- Templater hand-off ------------------------------------------------
 * Fork addition (27escape). applyTemplate fills only the simplest Templater commands
 * (tp.file.title, tp.date.now("format")). When the Templater plugin is on, a note the plugin has
 * just made from a template is handed to it, so the rest (offsets, tp.file.*, <%* … %> scripts)
 * run as they do for a note Templater made itself. Templater's own "trigger on file creation"
 * skips notes that already have text when "only trigger for matching files" is on, so it can't be
 * left to that. Without Templater the note is left as applyTemplate wrote it. */
function templaterOf(app) {
  const p = app && app.plugins && app.plugins.plugins ? app.plugins.plugins['templater-obsidian'] : null;
  const t = p && p.templater;
  return t && typeof t.overwrite_file_commands === 'function' ? t : null;
}
/** Run Templater over a note that was just created, when it still has <% … %> in it. Returns the file. */
async function runTemplater(app, file) {
  const t = templaterOf(app);
  if (!t || !file) return file;
  try {
    if (/<%/.test(await app.vault.read(file))) await t.overwrite_file_commands(file);
  } catch (e) {
    console.error(`${appName()}: Templater could not fill in ${file.path}`, e);
  }
  return file;
}
