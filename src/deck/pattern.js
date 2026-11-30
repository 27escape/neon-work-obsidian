/* ---- Pattern background (fork 1.6) -----------------------------------------------------------------------------
 * One still layer behind a view: the pattern's tile (pattern-tiles.js) repeated by CSS as a mask over the palette's
 * pattern colour (styles-dashboard.css). The cards are solid in the middle, so the pattern shows round them and,
 * faintly, at their edges. Nothing moves and nothing is drawn per frame: the layer only changes with the look.
 * Same interface as before (new PatternLayer(plugin, host, scroller, cardSel), destroy()), so the views that mount it
 * (dashboard, card explorer, Tasks, Research, notes) are unchanged. */

class PatternLayer {
  /** host: the element that does not scroll (position: relative); scroller and cardSel are kept for the callers. */
  constructor(plugin, host, scroller, cardSel) {
    this.plugin = plugin;
    this.host = host;
    // the class name stays: the views' CSS places .nd-pattern-canvas behind their content
    this.canvas = host.createDiv({ cls: 'nd-pattern-canvas nd-pattern-tile' });
    host.prepend(this.canvas);
    this.unsub = plugin.onLook(() => this.draw());
    this.draw();
  }
  draw() {
    if (!this.canvas) return;
    const tile = patternTile(this.plugin.activePattern());
    this.canvas.toggleClass('is-hidden', !tile);
    this.host.toggleClass('nd-has-pattern', !!tile);
    if (!tile) return;
    this.canvas.style.setProperty('--nd-pattern-img', `url("${tile.url}")`);
    this.canvas.style.setProperty('--nd-pattern-size', `${tile.w}px ${tile.h}px`);
  }
  destroy() {
    if (this.unsub) this.unsub();
    this.unsub = null;
    if (this.canvas) this.canvas.remove();
    this.canvas = null;
    if (this.host) this.host.removeClass('nd-has-pattern');
  }
}
