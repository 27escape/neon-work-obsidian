/* ---- Time (2.0): a week's ring and its day bars, for the Time tab and for This week -------------------------------
 * The Time tab draws its week strip with weekStrip; This week (the Dashboard) reads the timeWeek service: the week's
 * summary (timeWeekSum, pure, tested), the ring and legend the Time tab draws for a day, and the day bars, each day
 * opening the Time tab on that day (openDay). Kevin, 16 Dec. */

/** Seven day summaries joined into one (pure): minutes by category, worked, untracked and target added up; over is
 * the week's; no breaks and no work timer (they belong to a day). */
function timeWeekSum(sums) {
  const by = Object.fromEntries(timeCats().map((k) => [k, 0]));
  let tracked = 0;
  let untracked = 0;
  let total = 0;
  let target = 0;
  for (const s of sums) {
    for (const k of timeCats()) by[k] += (s.by && s.by[k]) || 0;
    tracked += s.tracked || 0;
    untracked += Math.max(0, s.untracked || 0);
    total += s.total || 0;
    target += s.target || 0;
  }
  return { key: '', by, tracked, untracked, breaks: 0, total, target, over: Math.max(0, total - target), work: 'none' };
}

Object.assign(NeonTime.prototype, {
  /** The week from start (a Monday): its seven days and their summaries. */
  weekDays(start) {
    const ws = moment(start).clone().startOf('isoWeek');
    const days = [...Array(7)].map((_, i) => ws.clone().add(i, 'days'));
    return days.map((d) => ({ d, s: this.summary(d.format('YYYY-MM-DD'), d.isSame(moment(), 'day')) }));
  },
  /** The week's summary, for the ring and legend. */
  weekSummary(start) {
    return timeWeekSum(this.weekDays(start).map((x) => x.s));
  },
  /** The day bars of a week into el (a .tm-week body); cursorKey marks a day; onDay(moment) when one is clicked. */
  weekStrip(el, start, cursorKey, onDay) {
    const all = this.weekDays(start);
    // scale to the weekday target (not today's, which is 0 on weekends) so the target line stays inside the bar
    const max = Math.max(Math.round(this.settings.dayHours * 60), ...all.map((x) => x.s.total)) || 1;
    for (const { d, s } of all) {
      const col = el.createDiv('tm-col' + (cursorKey && d.format('YYYY-MM-DD') === cursorKey ? ' is-cursor' : ''));
      const bar = col.createDiv('tm-col-bar');
      if (s.target) bar.createDiv('tm-col-target').style.bottom = `${(s.target / max) * 100}%`;
      for (const k of timeCats()) {
        if (!s.by[k]) continue;
        const seg = bar.createDiv('tm-col-seg');
        seg.style.height = `${(s.by[k] / max) * 100}%`;
        seg.style.background = catColor(k);
      }
      // workday time not covered by an entry (issue 54)
      if (s.untracked > 0) {
        const seg = bar.createDiv('tm-col-seg');
        seg.style.height = `${(s.untracked / max) * 100}%`;
        seg.style.background = 'var(--nd-cat-untracked, var(--text-faint))';
      }
      col.createDiv({ cls: 'tm-col-v', text: s.total ? fmtMin(s.total) : '·' });
      col.createDiv({ cls: 'tm-col-d', text: d.format('dd D') });
      tip(col, `${d.format('ddd D MMM')} · ${fmtMin(s.total)}${s.over ? ` · +${fmtMin(s.over)} over` : ''}`);
      clickable(col).addEventListener('click', () => onDay(d.clone()));
    }
  },
  /** The Time tab on a day (YYYY-MM-DD). */
  async openDay(key) {
    await this.openTab();
    const v = this.app.workspace.getActiveViewOfType(TimeView);
    if (v) {
      v.cursor = moment(key, 'YYYY-MM-DD').startOf('day');
      v.render();
    }
  },
  /** For This week: the week's summary, ring, legend and day bars (deckApi service timeWeek). */
  provideWeek(api) {
    api.provide('timeWeek', {
      sum: (start) => this.weekSummary(start),
      ring: (el, sum, size) => this.donut(el, sum, size),
      legend: (el, sum) => this.legend(el, sum),
      strip: (el, start) => this.weekStrip(el, start, '', (d) => this.openDay(d.format('YYYY-MM-DD'))),
    });
  },
});
