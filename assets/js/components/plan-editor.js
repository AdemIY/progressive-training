'use strict';

document.addEventListener('alpine:init', () => {
  Alpine.data('planEditor', () => ({
    exercises: [],
    catalogEntries: [],
    splitId: '',
    phaseId: '',
    splitName: '',
    phaseName: '',
    scope: 'current',
    selectedExerciseId: '',
    errorMessage: '',

    get title() { return this.splitName + ' · ' + this.phaseName; },
    get currentScopeLabel() { return 'Nur ' + this.phaseName; },
    get allScopeLabel() { return 'Alle Kraftarten von ' + this.splitName; },
    get availableExercises() {
      return this.catalogEntries.filter(entry => !this.exercises.some(exercise => exercise.id === entry.id));
    },
    open() {
      const dialog = byId('plan-editor-dialog');
      if (dialog.open) return;
      this.splitId = selectedSplitId;
      this.phaseId = selectedPhaseId;
      this.splitName = getSplit(this.splitId).name;
      this.phaseName = getPhase(this.phaseId).name;
      this.exercises = planSnapshot(getExercises(this.splitId, this.phaseId));
      this.catalogEntries = Object.values(state.exerciseCatalog)
        .filter(entry => !entry.archived)
        .map(({id, name, unit}) => ({id, name, unit}))
        .sort((first, second) => first.name.localeCompare(second.name, 'de'));
      this.scope = 'current';
      this.selectedExerciseId = '';
      this.errorMessage = '';
      this.$nextTick(() => openManagedDialog(dialog));
    },
    close() { byId('plan-editor-dialog').close(); },
    clear() {
      if (byId('plan-editor-dialog').open) return;
      this.exercises = [];
      this.catalogEntries = [];
      this.selectedExerciseId = '';
      this.errorMessage = '';
    },
    jumpToExercise(event) {
      const exerciseId = event.target.value;
      if (!exerciseId) return;
      const target = Array.from(byId('editor-rows').children).find(row => row.dataset.editorId === exerciseId);
      event.target.value = '';
      target?.scrollIntoView({block:'start'});
      target?.focus({preventScroll:true});
    },
    addExercise() {
      if (this.exercises.length >= 50) return;
      const entry = this.availableExercises.find(exercise => exercise.id === this.selectedExerciseId);
      if (!entry) return;
      this.exercises.push({
        id: entry.id, name: entry.name, unit: entry.unit,
        sets: 3, repetitions: '10–12', rest: '2 min', guidance: ''
      });
      this.selectedExerciseId = '';
      this.$nextTick(() => byId('editor-rows').lastElementChild?.querySelector('[data-field="sets"]')?.focus());
    },
    moveExercise(exerciseIndex, offset) {
      const targetIndex = exerciseIndex + offset;
      if (targetIndex < 0 || targetIndex >= this.exercises.length) return;
      const [exercise] = this.exercises.splice(exerciseIndex, 1);
      this.exercises.splice(targetIndex, 0, exercise);
    },
    removeExercise(exerciseIndex) { this.exercises.splice(exerciseIndex, 1); },
    reset() {
      if (!confirm('Standard für den ausgewählten Geltungsbereich wiederherstellen? Gespeicherte Einheiten bleiben erhalten.')) return;
      for (const phase of TRAINING_PLAN.phases) {
        if (this.scope === 'all' || phase.id === this.phaseId) delete state.planOverrides[PLAN_KEY(this.splitId, phase.id)];
      }
      this.finish();
    },
    save() {
      try {
        const edited = validateExerciseList(planSnapshot(this.exercises));
        const original = planSnapshot(getExercises(this.splitId, this.phaseId));
        const updates = {};
        for (const phase of TRAINING_PLAN.phases) {
          const key = PLAN_KEY(this.splitId, phase.id);
          if (phase.id === this.phaseId) updates[key] = edited;
          else if (this.scope === 'all') {
            updates[key] = validateExerciseList(applySharedEdits(original, edited, planSnapshot(getExercises(this.splitId, phase.id))));
          }
        }
        Object.assign(state.planOverrides, updates);
        this.finish();
      } catch (error) { this.errorMessage = error.message; }
    },
    finish() {
      this.close();
      persistState();
      renderPlan();
      renderPrintPlan();
      renderAll();
    }
  }));
});
