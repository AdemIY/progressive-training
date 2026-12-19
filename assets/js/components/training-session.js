'use strict';

document.addEventListener('alpine:init', () => {
  Alpine.data('trainingSession', () => ({
    date: '',
    splitId: '',
    phaseId: '',
    notes: '',
    existingStatus: '',
    splits: TRAINING_PLAN.splits.map(({id, name}) => ({id, name})),
    phases: TRAINING_PLAN.phases.map(({id, name}) => ({id, name})),
    exercises: [],
    activeExerciseIndex: 0,
    showNotes: false,
    showSetHelp: false,
    get isFuture() { return this.date > dateKey(new Date()); },
    get activeExerciseName() { return this.exercises[this.activeExerciseIndex]?.name ?? ''; },
    get exercisePosition() {
      return this.exercises.length ? 'Übung ' + (this.activeExerciseIndex + 1) + ' von ' + this.exercises.length : 'Keine Übungen im Plan';
    },
    get planProgress() {
      let measured = 0;
      let total = 0;
      for (const exercise of this.exercises) {
        measured += this.measuredCount(exercise);
        total += exercise.prescribedSets;
      }
      return measured + '/' + total + ' Plansätze';
    },
    get notesLabel() { return this.notes.trim() ? 'Notiz ansehen' : 'Notizen'; },
    get saveLabel() { return this.isCompleted ? 'Änderungen speichern' : 'Als erledigt speichern'; },
    measuredCount(exercise) {
      return groupWorkSets(exercise.setRecords, exercise.prescribedSets).sets.length;
    },
    exerciseOption(exercise, index) {
      return (index + 1) + '. ' + exercise.name + ' · ' + this.measuredCount(exercise) + '/' + exercise.prescribedSets;
    },
    selectExercise(event) { this.goToExercise(Number(event.target.value)); },
    previousExercise() { this.goToExercise(this.activeExerciseIndex - 1); },
    nextExercise() { this.goToExercise(this.activeExerciseIndex + 1); },
    goToExercise(index) {
      if (!this.exercises[index]) return;
      this.activeExerciseIndex = index;
      this.showNotes = false;
      this.showSetHelp = false;
      this.$nextTick(() => { byId('session-content').scrollTop = 0; });
    },
    toggleNotes() {
      this.showNotes = !this.showNotes;
      if (this.showNotes) this.$nextTick(() => byId('session-notes').focus());
    },
    toggleSetHelp() { this.showSetHelp = !this.showSetHelp; },
    draftRecords: {},
    draftSnapshots: {},
    nextSetId: 0,
    get title() { return this.date ? DATE_FORMATTER.format(parseDate(this.date)) : ''; },
    get hasExisting() { return this.existingStatus !== ''; },
    get isCompleted() { return this.existingStatus === 'done'; },
    get recommendation() {
      if (!this.date || !this.splitId) return '';
      return 'Laut Rotation ist ' + getPhase(nextPhase(this.splitId, this.date, this.isFuture)).name + ' vorgesehen. Du kannst die Kraftart ändern.';
    },
    get snapshotNote() {
      return this.draftSnapshots[PLAN_KEY(this.splitId, this.phaseId)] ? 'Gespeicherte Trainingsvorgabe dieser Einheit. Spätere Planänderungen gelten hier nicht.' : '';
    },
    open(event) {
      const dialog = byId('session-dialog');
      if (dialog.open) return;
      const {key, requestedSplit, requestedPhase} = event.detail;
      const existing = state.sessions[key];
      this.date = key;
      this.splitId = existing?.split ?? requestedSplit ?? chooseDefaultSplit(key);
      this.phaseId = existing?.phase ?? requestedPhase ?? nextPhase(this.splitId, key, key > dateKey(new Date()));
      this.notes = existing?.notes ?? '';
      this.existingStatus = existing?.status ?? '';
      this.draftRecords = {};
      this.draftSnapshots = {};
      this.nextSetId = 0;
      if (existing?.planSnapshot) this.draftSnapshots[PLAN_KEY(existing.split, existing.phase)] = planSnapshot(existing.planSnapshot);
      if (existing) this.draftRecords[PLAN_KEY(existing.split, existing.phase)] = structuredClone(existing.exercises);
      this.loadExercises();
      this.$nextTick(() => {
        openManagedDialog(dialog);
        byId('session-content').scrollTop = 0;
      });
    },
    close() { byId('session-dialog').close(); },
    clear() {
      if (byId('session-dialog').open) return;
      this.exercises = [];
      this.activeExerciseIndex = 0;
      this.draftRecords = {};
      this.draftSnapshots = {};
      this.date = '';
      this.splitId = '';
      this.phaseId = '';
      this.notes = '';
      this.existingStatus = '';
    },
    currentPlan() {
      return this.draftSnapshots[PLAN_KEY(this.splitId, this.phaseId)] ?? getExercises(this.splitId, this.phaseId);
    },
    makeSet(record) {
      return {id: ++this.nextSetId, type: record.type, repetitions: record.repetitions, weight: record.weight, rir: record.rir};
    },
    makeNewSet(exercise, type) {
      const set = this.makeSet(emptySet(type));
      set.weight = initialSetWeight(this.splitId, this.phaseId, exercise, type);
      set.prefilledZero = set.weight === '0';
      return set;
    },
    markWeightEdited(set) { set.prefilledZero = false; },
    loadExercises() {
      this.activeExerciseIndex = 0;
      this.showNotes = false;
      this.showSetHelp = false;
      const planKey = PLAN_KEY(this.splitId, this.phaseId);
      const saved = this.draftRecords[planKey] ?? {};
      const hasSnapshot = Boolean(this.draftSnapshots[planKey]);
      this.exercises = this.currentPlan().map(exercise => {
        const record = saved[exercise.id];
        const variant = record?.variant ?? 'decline';
        return {
          ...exercise,
          prescribedSets: exercise.sets,
          variant,
          setRecords: record?.sets
            ? record.sets.map(set => this.makeSet(set))
            : Array.from({length: exercise.sets}, () => hasSnapshot
              ? this.makeSet(emptySet())
              : this.makeNewSet(exercise, 'work')),
          advice: this.exerciseAdvice(exercise, variant),
          measurementLabel: exercise.unit === 'm' ? 'Distanz (m)' : exercise.unit === 's' ? 'Dauer (s)' : 'Wdh.'
        };
      });
    },
    exerciseAdvice(exercise, variant) {
      const history = comparableExerciseHistory(completedSessions(this.date), this.splitId, this.phaseId, exercise, variant);
      const prescription = exercise.id === 'decline' && variant === 'dips' && exercise.repetitions === '5–6' ? {...exercise, repetitions: '5–7'} : exercise;
      const advice = progressionAdvice(history, prescription, this.phaseId);
      const performances = [];
      const strength = isStrengthExercise(this.phaseId, prescription);
      const plan = strength ? strengthPrescription(prescription) :
        'Vorgabe: ' + prescription.sets + ' × ' + prescription.repetitions + ' ' + prescription.unit + ' · ' + prescription.rest + ' Pause · ' + prescription.guidance;
      if (advice.best) performances.push(this.performanceRow(advice.best, exercise.unit, exercise.unit === 'Wdh.' ? 'Wiederholungsbestwert' : 'Bestwert der Plansätze'));
      if (advice.previous) performances.push(this.performanceRow(advice.previous, exercise.unit, 'Letzte Trainingsleistung'));
      return {
        performances, plan, message: advice.message, target: advice.target ?? '', comparison: advice.comparison ?? '',
        record: advice.record ? (exercise.unit === 'Wdh.' ? 'Neuer Wiederholungsbestwert bei gleicher Last' : 'Neuer Bestwert in den Plansätzen') : ''
      };
    },
    performanceRow(session, unit, label) {
      const total = session.sets.reduce((sum, set) => sum + Number(set.repetitions), 0);
      const load = uniformLoad(session.sets);
      const weight = load === null ? '' : ' · ' + load.toLocaleString('de-DE') + ' kg';
      return {
        label,
        shortLabel: label === 'Letzte Trainingsleistung' ? 'Zuletzt' : 'Bestwert',
        value: total + ' ' + unit + weight,
        date: session.date.split('-').reverse().join('.'),
        summary: (session.extraSets.length ? 'Plan · ' : '') + total + ' ' + unit + weight,
        extra: extraSetSummary(session, unit),
        sequence: session.sets.map(set => set.repetitions).join(' / '),
        details: [
          ...session.sets.map((set, index) => 'Satz ' + (session.positions?.[index] ?? index + 1) + ' · ' + setPerformanceText([set], unit)),
          ...(session.extraSets ?? []).map((set, index) => 'Zusatzsatz ' + session.extraPositions[index] + ' · ' + setPerformanceText([set], unit))
        ]
      };
    },
    updateVariant(exercise, event) {
      exercise.variant = event.target.value;
      exercise.advice = this.exerciseAdvice(exercise, exercise.variant);
    },
    collectRecords() {
      return Object.fromEntries(this.exercises.map(exercise => [
        exercise.id, {
          variant: exercise.id === 'decline' ? exercise.variant : 'decline',
          sets: exercise.setRecords.map(set => normalizeSet({type: set.type, repetitions: set.repetitions, weight: set.weight, rir: set.type === 'work' && exercise.unit === 'Wdh.' ? set.rir : ''}))
        }
      ]));
    },
    storeDraft() { this.draftRecords[PLAN_KEY(this.splitId, this.phaseId)] = this.collectRecords(); },
    changeSplit(event) {
      if (this.isCompleted && !confirm('Split ändern? Die bisherigen Leistungswerte dieser Einheit werden beim Speichern ersetzt.')) {
        event.target.value = this.splitId;
        return;
      }
      this.storeDraft();
      this.splitId = event.target.value;
      this.phaseId = nextPhase(this.splitId, this.date, this.date > dateKey(new Date()));
      this.loadExercises();
    },
    changePhase(event) {
      if (this.isCompleted && !confirm('Kraftart ändern? Die bisherigen Leistungswerte dieser Einheit werden beim Speichern ersetzt.')) {
        event.target.value = this.phaseId;
        return;
      }
      this.storeDraft();
      this.phaseId = event.target.value;
      this.loadExercises();
    },
    setLabel(exercise, setIndex, compact = false) {
      const set = exercise.setRecords[setIndex];
      if (!set) return '';
      const ordinal = exercise.setRecords.slice(0, setIndex + 1).filter(record => record.type === set.type).length;
      if (set.type === 'warmup') return (compact ? 'A' : 'Aufwärmsatz ') + ordinal;
      if (ordinal > exercise.prescribedSets) return (compact ? '+' : 'Zusatzsatz ') + (ordinal - exercise.prescribedSets);
      return (compact ? '' : 'Plansatz ') + ordinal;
    },
    removeLabel(exercise, setIndex) { return this.setLabel(exercise, setIndex) + ' entfernen'; },
    setSummary(exercise) {
      const group = groupWorkSets(exercise.setRecords, exercise.prescribedSets);
      const total = group.sets.reduce((sum, set) => sum + Number(set.repetitions), 0);
      const planned = group.sets.length + '/' + exercise.prescribedSets + ' Plansätze · ' + total + ' ' + exercise.unit;
      const warmup = exercise.setRecords.filter(set => set.type === 'warmup' && set.repetitions !== '' &&
        Number.isInteger(Number(set.repetitions)) && Number(set.repetitions) >= 0 && Number(set.repetitions) <= 99999).length;
      const warmupText = warmup ? warmup + (warmup === 1 ? ' Aufwärmsatz' : ' Aufwärmsätze') : '';
      return [planned, extraSetSummary(group, exercise.unit), warmupText].filter(Boolean).join(' · ');
    },
    addSet(exercise, type) {
      const set = this.makeNewSet(exercise, type);
      const firstWork = exercise.setRecords.findIndex(record => record.type === 'work');
      if (type === 'warmup' && firstWork >= 0) exercise.setRecords.splice(firstWork, 0, set);
      else exercise.setRecords.push(set);
      this.$nextTick(() => byId('session-exercises').querySelector('[data-set-id="' + set.id + '"] [data-set]')?.focus());
    },
    removeSet(exercise, setIndex) {
      const record = exercise.setRecords[setIndex];
      if (!record) return;
      const hasEnteredWeight = record.weight !== '' && !(record.prefilledZero && record.weight === '0');
      if ((record.repetitions !== '' || hasEnteredWeight || record.rir !== '') && !confirm('Diesen erfassten Satz entfernen?')) return;
      exercise.setRecords.splice(setIndex, 1);
      this.$nextTick(() => byId('session-exercises').querySelector('[data-exercise="' + exercise.id + '"] [data-add-set="work"]')?.focus());
    },
    save(status) {
      // A field on another exercise can block submission. Reveal it before native validation.
      const invalid = byId('session-form').querySelector('input:invalid, select:invalid, textarea:invalid');
      if (invalid) {
        const exerciseId = invalid.closest('[data-exercise]')?.dataset.exercise;
        this.goToExercise(this.exercises.findIndex(exercise => exercise.id === exerciseId));
        this.$nextTick(() => invalid.reportValidity());
        return;
      }
      if (status === 'done' && this.date > dateKey(new Date())) {
        alert('Ein zukünftiges Training kannst du planen, aber erst am Trainingstag als erledigt speichern.');
        return;
      }
      state.sessions[this.date] = {split: this.splitId, phase: this.phaseId, status, notes: this.notes.slice(0, 5000), exercises: this.collectRecords(), planSnapshot: planSnapshot(this.currentPlan())};
      this.finish();
    },
    saveDone() { this.save('done'); },
    savePlanned() { this.save('planned'); },
    deleteSession() {
      if (!confirm('Diesen Trainingseintrag löschen?')) return;
      delete state.sessions[this.date];
      this.finish();
    },
    finish() { persistState(); this.close(); renderAll(); }
  }));
});
