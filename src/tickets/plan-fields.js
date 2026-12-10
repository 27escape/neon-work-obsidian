/* ---- Project plans (fork, 1.13.3): planning fields shaded in project notes ---------------------------------------
 * In a project note, a task's planning fields ([duration:: …], [owner:: …], [starts-with:: …], [ends-with:: …], the
 * 🆔 id and the ⛔ list) get a light grey background, so they read as planning information rather than as part of the
 * task's text. Project notes only, and only the display: nothing is written. In the editor (source and Live Preview)
 * an editor mark shades the text; what Dataview and the Tasks plugin draw in its place is shaded through a class on
 * the note's view (np-project-note, set by syncPlanButtons). Setting: "Shade planning fields in project notes". */

const PLAN_FIELD_RES = [/\[(?:duration|owner|starts-with|ends-with)::(?:\[\[[^\]]*\]\]|[^\]\[])*\]/giu, /🆔\s*[\w-]+/gu, /⛔️?\s*[\w-]+(?:\s*,\s*[\w-]+)*/gu];

/** Where a task line's planning fields are: [{ from, to }] (offsets in the line), in order; [] for other lines. Pure. */
function planFieldRanges(line) {
  const text = String(line || '');
  if (!PLAN_BOX_RE.test(text)) return [];
  const out = [];
  for (const re of PLAN_FIELD_RES) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) out.push({ from: m.index, to: m.index + m[0].length });
  }
  return out.sort((a, b) => a.from - b.from);
}

Object.assign(NeonProjects.prototype, {
  hookPlanFields() {
    if (!planCmView || !this.registerEditorExtension) return;
    this.fieldGen = 0;
    const plugin = this;
    const { ViewPlugin, Decoration } = planCmView;
    const mark = Decoration.mark({ class: 'np-plan-field' });
    const ext = ViewPlugin.fromClass(
      class {
        constructor(view) {
          this.gen = -1;
          this.decorations = Decoration.none;
          this.build(view);
        }
        update(u) {
          if (u.docChanged || u.viewportChanged || this.gen !== plugin.fieldGen) this.build(u.view);
        }
        build(view) {
          this.gen = plugin.fieldGen;
          this.decorations = Decoration.none;
          try {
            if (plugin.settings.planFieldShade === false) return;
            const info = obsidian.editorInfoField ? view.state.field(obsidian.editorInfoField, false) : null;
            if (!info || !info.file || !planScopeOf(plugin.app, info.file)) return;
            // only the lines on screen: cheap however long the note is
            const ranges = [];
            const doc = view.state.doc;
            for (const { from, to } of view.visibleRanges) {
              for (let pos = from; pos <= to; ) {
                const line = doc.lineAt(pos);
                if (line.text.includes('[') || line.text.includes('🆔') || line.text.includes('⛔')) for (const r of planFieldRanges(line.text)) ranges.push(mark.range(line.from + r.from, line.from + r.to));
                pos = line.to + 1;
              }
            }
            this.decorations = Decoration.set(ranges, true);
          } catch (e) {
            console.error(`${appName()} – Projects: planning fields`, e);
          }
        }
      },
      { decorations: (v) => v.decorations },
    );
    this.registerEditorExtension(ext);
  },
  /** Redraw the shading (the setting changed). */
  planFieldsRefresh() {
    this.fieldGen++;
    this.app.workspace.updateOptions();
    this.syncPlanButtons();
  },
});
