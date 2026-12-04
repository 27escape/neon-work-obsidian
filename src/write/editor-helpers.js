/* ---- editor helpers ------------------------------------------------------ */
/** Empty Markdown table: the first of `rows` rows is the header. */
function tableMarkdown(rows, cols) {
  const line = (cells) => `| ${cells.join(' | ')} |`;
  const blank = Array(cols).fill('   ');
  return [line(blank), line(Array(cols).fill('---')), ...Array(Math.max(0, rows - 1)).fill(line(blank))].join('\n');
}
/** Insert a table on its own lines (blank line around it) and put the cursor in the first cell. */
function insertTable(editor, rows, cols) {
  const cur = editor.getCursor();
  const text = editor.getLine(cur.line);
  let at;
  let prefix = '';
  if (text.trim()) {
    at = { line: cur.line, ch: text.length };
    prefix = '\n\n';
  } else {
    at = { line: cur.line, ch: 0 };
    if (cur.line > 0 && editor.getLine(cur.line - 1).trim()) prefix = '\n';
  }
  const next = at.line + 1 < editor.lineCount() ? editor.getLine(at.line + 1) : '';
  const suffix = next.trim() ? '\n\n' : '\n';
  editor.replaceRange(prefix + tableMarkdown(rows, cols) + suffix, at, text.trim() ? at : { line: cur.line, ch: text.length });
  editor.setCursor({ line: at.line + prefix.split('\n').length - 1, ch: 2 });
  editor.focus();
}
/** Is this line inside a ``` code block? */
function inCodeBlock(editor, line) {
  let open = false;
  for (let i = 0; i < line; i++) if (/^\s*(```|~~~)/.test(editor.getLine(i))) open = !open;
  return open;
}
/** Where the caret is on screen (for placing popovers), or null. */
function caretRect(editor) {
  try {
    const cm = editor.cm;
    if (cm && cm.coordsAtPos) {
      const r = cm.coordsAtPos(cm.state.selection.main.head);
      if (r) return r;
    }
  } catch (e) {
    /* fall through */
  }
  return null;
}
/** A --- divider on its own line, with a blank line above so the text above can't turn into a heading. */
function insertDivider(ed) {
  const l = ed.getCursor().line;
  const cur = ed.getLine(l).trim() ? ed.getLine(l) + '\n\n' : ''; // a line with text stays, the divider goes below it
  const pre = !cur && l > 0 && ed.getLine(l - 1).trim() ? '\n' : '';
  const post = l + 1 <= ed.lastLine() && !ed.getLine(l + 1).trim() ? '' : '\n'; // no extra blank line when one follows
  ed.setLine(l, `${pre}${cur}---${post}`);
  ed.setCursor({ line: l + (pre ? 1 : 0) + (cur ? 2 : 0) + 1, ch: 0 });
}
/**
 * Typing --- under a line of text makes Markdown turn that text into a heading (setext).
 * After Enter on such a ---, put a blank line above it so it stays a divider (Ctrl+Z undoes it).
 */
function keepDivider(ed) {
  const c = ed.getCursor();
  const at = c.line - 1; // the --- line, with the cursor on the new empty line below
  if (at < 1 || ed.getLine(c.line).trim() || ed.getLine(at).trim() !== '---') return;
  const above = ed.getLine(at - 1);
  if (!above.trim() || /^\s*(\||---|```|~~~)/.test(above) || inCodeBlock(ed, at)) return;
  // the closing --- of the frontmatter
  if (ed.getLine(0).trim() === '---') {
    let close = -1;
    for (let i = 1; i < at; i++) if (ed.getLine(i).trim() === '---') (close = i), (i = at);
    if (close === -1) return;
  }
  ed.replaceRange('\n', { line: at, ch: 0 });
}
/** Small sub-title: the line becomes #### (any other heading level is replaced); again turns it back into text. */
function toggleSubtitle(ed) {
  const l = ed.getCursor('from').line;
  const text = ed.getLine(l);
  const m = text.match(/^(#{1,6})\s+/);
  const body = m ? text.slice(m[0].length) : text;
  ed.setLine(l, m && m[1] === '####' ? body : `#### ${body}`);
}
/** Page break for Export to PDF: the next content starts on a new page (inline style, so it works without the plugin too). */
function insertPageBreak(ed) {
  const l = ed.getCursor().line;
  const cur = ed.getLine(l).trim() ? ed.getLine(l) + '\n\n' : '';
  const pre = !cur && l > 0 && ed.getLine(l - 1).trim() ? '\n' : '';
  const post = l + 1 <= ed.lastLine() && !ed.getLine(l + 1).trim() ? '' : '\n\n';
  ed.setLine(l, `${pre}${cur}<div class="nw-pagebreak" style="break-after: page; page-break-after: always;"></div>${post}`);
  ed.setCursor({ line: l + (pre ? 1 : 0) + (cur ? 2 : 0) + 2, ch: 0 });
}
