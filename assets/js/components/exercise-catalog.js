'use strict';

function initializeExerciseCatalogUI() {
  byId('plan-detail').addEventListener('click', event => {
    const mode = event.target.closest('#add-catalog-exercise') ? 'add'
      : event.target.closest('#manage-exercise-catalog') ? 'manage' : '';
    if (mode) byId('exercise-catalog-dialog').dispatchEvent(new CustomEvent('training-catalog-open', {detail: mode}));
  });
}

function catalogCurrentAssignment(exerciseId, variant) {
  const entry = state.exerciseCatalog[exerciseId];
  if (!entry) return {primary: [], secondary: []};
  const key = catalogMuscleKey(entry, variant);
  if (Object.hasOwn(state.settings.muscleAssignments, key)) return state.settings.muscleAssignments[key];
  const legacy = Object.entries(state.settings.muscleAssignments).filter(([oldKey]) => {
    try {
      const parts = JSON.parse(oldKey);
      return parts.length === 4 && parts[1] === entry.id && (entry.id !== 'decline' || parts[3] === variant);
    } catch { return false; }
  });
  if (legacy.length && legacy.every(([, assignment]) => JSON.stringify(assignment) === JSON.stringify(legacy[0][1]))) return legacy[0][1];
  const original = TRAINING_PLAN.splits.flatMap(split => split.exercises).find(exercise => exercise.id === entry.id && (exercise.name === entry.name || entry.renamed));
  const preset = original ? DEFAULT_MUSCLE_ASSIGNMENTS[entry.id === 'decline' && variant === 'dips' ? 'dips' : entry.id] : null;
  return preset ? {primary: preset[0], secondary: preset[1]} : {primary: [], secondary: []};
}

document.addEventListener('alpine:init', () => {
  Alpine.data('exerciseCatalog', () => ({
    mode: 'add',
    entries: [],
    search: '',
    selectedId: '',
    hasDetail: false,
    name: '',
    unit: 'Wdh.',
    archived: false,
    activeVariant: 'decline',
    muscles: [],
    assignmentDraft: {},
    dirtyVariants: [],
    targets: [],
    errorMessage: '',

    get title() { return this.mode === 'add' ? 'Übung hinzufügen' : 'Übungskatalog'; },
    get filteredEntries() {
      const query = catalogNameKey(this.search);
      return this.entries.filter(entry => (this.mode === 'manage' || !entry.archived) && catalogNameKey(entry.name).includes(query));
    },
    get similarMessage() {
      const duplicate = catalogDuplicateName(state.exerciseCatalog, this.name, this.selectedId);
      if (duplicate) return 'Bereits vorhanden: ' + duplicate.name;
      const similar = catalogSimilarNames(state.exerciseCatalog, this.name, this.selectedId);
      return similar.length ? 'Ähnliche Übungen: ' + similar.map(entry => entry.name).join(', ') : '';
    },
    get hasVariants() { return this.selectedId === 'decline'; },
    get archiveLabel() { return this.archived ? 'Übung reaktivieren' : 'Übung archivieren'; },
    open(event) {
      const dialog = byId('exercise-catalog-dialog');
      if (dialog.open) return;
      this.mode = event.detail;
      this.entries = Object.values(state.exerciseCatalog).map(entry => ({...entry, label: entry.name + (entry.archived ? ' · Archiviert' : '')}))
        .sort((first, second) => first.name.localeCompare(second.name, 'de'));
      this.search = '';
      this.clear();
      this.$nextTick(() => openManagedDialog(dialog));
    },
    close() { byId('exercise-catalog-dialog').close(); },
    clear() {
      if (byId('exercise-catalog-dialog').open) return;
      this.selectedId = '';
      this.hasDetail = false;
      this.name = '';
      this.unit = 'Wdh.';
      this.archived = false;
      this.targets = [];
      this.muscles = [];
      this.assignmentDraft = {};
      this.dirtyVariants = [];
      this.errorMessage = '';
    },
    newExercise() {
      this.selectExercise('');
      this.$nextTick(() => byId('catalog-name')?.focus());
    },
    selectExercise(exerciseId) {
      const definition = exerciseId ? state.exerciseCatalog[exerciseId] : {name: '', unit: 'Wdh.', archived: false};
      if (!definition) return;
      this.selectedId = exerciseId;
      this.name = definition.name;
      this.unit = definition.unit;
      this.archived = definition.archived;
      this.assignmentDraft = {};
      this.dirtyVariants = [];
      this.activeVariant = 'decline';
      this.loadMuscles();
      this.targets = this.archived ? [] : TRAINING_PLAN.splits.flatMap(split => TRAINING_PLAN.phases.map(phase => {
        const existing = getExercises(split.id, phase.id).some(exercise => exercise.id === exerciseId);
        return {
          key: PLAN_KEY(split.id, phase.id), splitId: split.id, phaseId: phase.id,
          label: split.name + ' · ' + phase.name + (existing ? ' · Bereits enthalten (im Trainingsplan bearbeiten)' : ''),
          existing, checked: existing || this.mode === 'add' && split.id === selectedSplitId && phase.id === selectedPhaseId,
          sets: 3, repetitions: phase.id === 'MK' ? '3–5' : phase.id === 'EK' ? '3' : '10–12',
          rest: phase.id === 'KA' ? '2 min' : '3 min', guidance: ''
        };
      }));
      this.errorMessage = '';
      this.hasDetail = true;
    },
    loadMuscles() {
      const assignment = this.assignmentDraft[this.activeVariant] ?? catalogCurrentAssignment(this.selectedId, this.activeVariant);
      this.muscles = MUSCLE_GROUPS.map(name => ({
        name, role: assignment.primary.includes(name) ? 'primary' : assignment.secondary.includes(name) ? 'secondary' : 'none'
      }));
    },
    collectMuscles() {
      this.assignmentDraft[this.activeVariant] = {
        primary: this.muscles.filter(muscle => muscle.role === 'primary').map(muscle => muscle.name),
        secondary: this.muscles.filter(muscle => muscle.role === 'secondary').map(muscle => muscle.name)
      };
    },
    markMusclesDirty() {
      if (!this.dirtyVariants.includes(this.activeVariant)) this.dirtyVariants.push(this.activeVariant);
    },
    switchVariant(event) {
      this.collectMuscles();
      this.activeVariant = event.target.value;
      this.loadMuscles();
    },
    save() {
      if (!this.hasDetail) return;
      try {
        const name = this.name.trim(), unit = this.unit;
        if (!name || name.length > 150 || !catalogNameKey(name)) throw Error('Bitte einen gültigen Übungsnamen eingeben.');
        const duplicate = catalogDuplicateName(state.exerciseCatalog, name, this.selectedId);
        if (duplicate) throw Error('Diese Übung existiert bereits: ' + duplicate.name);
        const previous = state.exerciseCatalog[this.selectedId];
        const id = previous?.id ?? ('custom-' + (globalThis.crypto?.randomUUID?.() ?? Date.now() + '-' + Math.random().toString(36).slice(2)));
        const definition = {id, name, unit, archived: previous?.archived ?? false, renamed: Boolean(previous?.renamed || previous && name !== previous.name)};
        const targets = this.targets.filter(target => target.checked && !target.existing)
          .map(({splitId, phaseId, sets, repetitions, rest, guidance}) => ({splitId, phaseId, sets: Number(sets), repetitions, rest, guidance}));
        if (this.mode === 'add' && !targets.length && !previous) throw Error('Bitte mindestens einen Trainingsplan auswählen.');
        const nextOverrides = catalogAddToPlans(state.planOverrides, definition, targets, getExercises);
        this.collectMuscles();
        state.exerciseCatalog[id] = definition;
        state.planOverrides = nextOverrides;
        for (const [variant, assignment] of Object.entries(this.assignmentDraft)) {
          if (!previous || this.dirtyVariants.includes(variant)) {
            state.settings.muscleAssignments[catalogMuscleKey(definition, variant)] = {primary: [...assignment.primary], secondary: [...assignment.secondary]};
          }
        }
        this.finish();
      } catch (error) { this.errorMessage = error.message; }
    },
    archive() {
      const entry = state.exerciseCatalog[this.selectedId];
      if (!entry) return;
      if (!entry.archived) {
        if (!confirm('Aus allen zukünftigen Plänen entfernen und archivieren? Gespeicherte Einheiten bleiben erhalten.')) return;
        state.planOverrides = catalogArchivePlans(state.planOverrides, entry.id, getExercises);
      }
      entry.archived = !entry.archived;
      this.finish();
    },
    finish() {
      persistState();
      this.close();
      renderPlan();
      renderPrintPlan();
      renderAll();
    }
  }));
});
