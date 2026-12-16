/* ---- Theme (module neon-write): settings ---------------------------------------------------------------------------
 * Write's own items, for the Theme page's "In notes" group (the kernel's themePage in src/kernel/settings-page.js adds
 * the Use switch above them and the Dashboard's palette and pattern in the group before). Keys are local to neon-write.
 * What the old tab explained at length is in the README's Theme section, which the Help for Theme row opens. */

Object.assign(NeonWrite.prototype, {
  settingItems() {
    return [
      { name: 'Lifted writing window', desc: 'The note sits on a rounded, slightly raised card, with the pattern around it.', control: { type: 'toggle', key: 'liftedWindow' } },
      { name: 'Theme fonts in notes', desc: 'Body text, headings and code use the fonts of your palette.', control: { type: 'toggle', key: 'themeFonts' } },
      { name: 'Styled tables', desc: 'Tables get a rounded card, a tinted header and soft row lines in the palette colours.', control: { type: 'toggle', key: 'styledTables' } },
      { name: 'Lime dividers', desc: 'A --- line is drawn as a thin lime line that fades out at both ends.', control: { type: 'toggle', key: 'limeDividers' } },
      { name: 'Pattern behind notes', desc: 'The dashboard pattern, dimmed right down, behind the note you write; needs Dashboard on.', control: { type: 'toggle', key: 'notePattern' } },
      { name: 'Pattern strength behind notes', desc: 'Percent of the dashboard pattern; low values are barely visible.', control: { type: 'slider', key: 'patternOpacity', min: 5, max: 100, step: 5 } },
    ];
  },
  /** A setting changed on the page (already stored and saved): what the old tab did on change. */
  async onSettingChanged(key, value) {
    switch (key) {
      case 'liftedWindow':
      case 'themeFonts':
      case 'styledTables':
      case 'limeDividers':
        this.applyLook();
        break;
      case 'notePattern':
        this.mountNotePattern();
        break;
      case 'patternOpacity': {
        const n = Number(value);
        if (!Number.isFinite(n) || n < 5 || n > 100) {
          this.settings.patternOpacity = Math.min(100, Math.max(5, Number.isFinite(n) ? n : NW_DEFAULTS.patternOpacity));
          await this.saveSettings();
        }
        this.applyPatternOpacity();
        break;
      }
      default:
        break;
    }
  },
});
