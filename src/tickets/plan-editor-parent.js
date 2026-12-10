/* ---- Project plans (fork, 1.14.0): the task editor's Parent field and Add subtask ----------------------------------
 * Parent: the task this one sits under, or none (the top level). Saving moves it, with everything under it, to the
 * end of the chosen task's block, one level in (plan-move.js); the phase follows the parent's. The task itself and the
 * tasks under it can't be chosen. Add subtask (on an existing task) opens a new task with that task as its parent.
 * Split from plan-editor.js. */
Object.assign(PlanTaskModal.prototype, {
  /** The tasks of the note this one could sit under, in note order: not itself, nor anything under it. */
  parentChoices() {
    const t = this.ctx.task;
    const inside = new Set(t ? [t, ...planDescendants(t)] : []);
    return this.ctx.tasks.filter((x) => !x.external && x.file.path === this.ctx.file.path && !inside.has(x)).sort((a, b) => a.line - b.line);
  },
  /** The Parent row: a list of the note's tasks, indented as in the note. */
  renderParent(row) {
    const sel = row('Parent').createEl('select', { cls: 'dropdown np-ed-parent' });
    const choices = this.parentChoices();
    sel.createEl('option', { text: '(none: a task of its own)', attr: { value: '' } });
    for (const x of choices) sel.createEl('option', { text: `${'  '.repeat(x.depth || 0)}${x.id ? `${x.id} · ` : ''}${planClip(planText(x.raw), 50)}`, attr: { value: planKey(x) } });
    sel.value = this.parent ? planKey(this.parent) : '';
    tip(sel, 'The task this one sits under: it moves there, with its own subtasks and steps, one level in');
    sel.addEventListener('change', () => {
      this.parent = choices.find((x) => planKey(x) === sel.value) || null;
      if (this.parent) this.phase = this.parent.phase || '';
      this.syncParentPhase();
      this.update();
    });
    this.syncParentPhase();
  },
  /** Under a parent, the phase is the parent's: the Phase list shows it and can't be changed. */
  syncParentPhase() {
    if (!this.phaseEl) return;
    this.phaseEl.disabled = !!this.parent;
    if (this.parent) this.phaseEl.value = this.phases.includes(this.phase) ? this.phase : '';
  },
  /** For the save: the parent when it changed (or a new task has one), else undefined (left as it is). */
  parentForSave() {
    if (!this.ctx.task) return this.parent || undefined;
    return this.parent !== this.parent0 ? this.parent : undefined;
  },
  /** What the preview says about the parent. */
  parentNote(el) {
    const t = this.ctx.task;
    if (t && this.parent !== this.parent0) el.createDiv({ text: this.parent ? `Moves under “${planClip(planText(this.parent.raw), 40)}”, with what is under it` : 'Moves out to a task of its own' });
    else if (!t && this.parent) el.createDiv({ text: `Goes under “${planClip(planText(this.parent.raw), 40)}”` });
  },
  /** On an existing task: Add subtask opens a new task under it (once this one is closed). */
  addSubtaskButton(bar) {
    const t = this.ctx.task;
    if (!t || !this.ctx.plugin) return;
    bar.createEl('button', { cls: 'np-ed-subtask', text: 'Add subtask' }).addEventListener('click', () => {
      this.close();
      this.ctx.plugin.openTaskEditor({ scope: this.ctx.scope, file: this.ctx.file, view: this.ctx.view, parentLine: t.line });
    });
  },
});
