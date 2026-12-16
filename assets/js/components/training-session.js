'use strict';

document.addEventListener('alpine:init', () => {
  Alpine.data('trainingSession', () => ({
    date: '',
    splitId: '',
    phaseId: '',
    notes: '',
    existingStatus: '',
    splits: TRAINING_PLAN.splits.map(({id, name}) => ({id, name})),
    phases: TRAINING_PLAN.phases.map(({id, name}) => ({id, label: name + ' (' + id + ')'})),
    exercises: [],
    draftRecords: {},
    draftSnapshots: {},
    nextSetId: 0,
    get title() { return this.date ? DATE_FORMATTER.format(parseDate(this.date)) : ''; },
    get hasExisting() { return this.existingStatus !== ''; },
    get isCompleted() { return this.existingStatus === 'done'; },
    get recommendation() {
      if (!this.date || !this.splitId) return '';
      return 'Rotation: empfohlen ' + getPhase(nextPhase(this.splitId, this.date, this.date > dateKey(new Date()))).name + '. Du kannst den Schwerpunkt bei Bedarf ändern.';
    },
    get snapshotNote() {
      return this.draftSnapshots[PLAN_KEY(this.splitId, this.phaseId)] ? 'Gespeicherte Trainingsvorgabe dieser Einheit – unabhängig von späteren Planänderungen.' : '';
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
      this.$nextTick(() => openManagedDialog(dialog));
    },
    close() { byId('session-dialog').close(); },
    clear() {
      if (byId('session-dialog').open) return;
      this.exercises = [];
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
    loadExercises() {
      const saved = this.draftRecords[PLAN_KEY(this.splitId, this.phaseId)] ?? {};
      this.exercises = this.currentPlan().map(exercise => {
        const record = saved[exercise.id];
        const variant = record?.variant ?? 'decline';
        return {
          ...exercise,
          prescribedSets: exercise.sets,
          variant,
          setRecords: (record?.sets ?? Array.from({length: exercise.sets}, () => emptySet())).map(set => this.makeSet(set)),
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
      if (advice.best) performances.push(this.performanceRow(advice.best, exercise.unit, strength ? 'Wiederholungsbestwert' : 'Persönliche Bestleistung'));
      if (advice.previous) performances.push(this.performanceRow(advice.previous, exercise.unit, 'Letzte Trainingsleistung'));
      return {
        performances, plan, message: advice.message, target: advice.target ?? '', comparison: advice.comparison ?? '',
        record: advice.record ? (strength ? 'Neuer Wiederholungsbestwert bei gleicher Last' : 'Neuer Bestwert in der letzten Einheit') : ''
      };
    },
    performanceRow(session, unit, label) {
      const total = session.sets.reduce((sum, set) => sum + Number(set.repetitions), 0);
      const load = uniformLoad(session.sets);
      const weight = load === null ? '' : ' · ' + load.toLocaleString('de-DE') + ' kg';
      return {
        label,
        date: session.date.split('-').reverse().join('.'),
        summary: total + ' ' + unit + weight,
        extra: extraSetSummary(session.extraSets),
        sequence: session.sets.map(set => set.repetitions).join(' / '),
        details: [
          ...session.sets.map((set, index) => 'Satz ' + (session.positions?.[index] ?? index + 1) + ' · ' + setPerformanceText([set], unit)),
          ...(session.extraSets ?? []).map((set, index) => 'Zusatzsatz ' + (index + 1) + ' · ' + setPerformanceText([set], unit))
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
    setLabel(exercise, setIndex) {
      const set = exercise.setRecords[setIndex];
      if (!set) return '';
      const ordinal = exercise.setRecords.slice(0, setIndex + 1).filter(record => record.type === set.type).length;
      return set.type === 'warmup' ? 'Aufwärmsatz ' + ordinal : 'Arbeitssatz ' + ordinal + (ordinal > exercise.prescribedSets ? ' · zusätzlich' : '');
    },
    removeLabel(exercise, setIndex) { return this.setLabel(exercise, setIndex) + ' entfernen'; },
    setSummary(exercise) {
      const completed = exercise.setRecords.filter(set => set.repetitions !== '' && Number.isInteger(Number(set.repetitions)) && Number(set.repetitions) >= 0 && Number(set.repetitions) <= 99999);
      const work = completed.filter(set => set.type === 'work');
      const warmup = completed.length - work.length;
      if (isStrengthExercise(this.phaseId, exercise)) {
        const {sets, extraSets} = strengthSetGroups(exercise.setRecords, exercise.prescribedSets);
        const repetitions = sets.reduce((sum, set) => sum + Number(set.repetitions), 0);
        const planned = sets.length + '/' + exercise.prescribedSets + ' Arbeitssätze erfasst · ' + repetitions + ' Wdh.';
        const warmupText = warmup ? warmup + (warmup === 1 ? ' Aufwärmsatz' : ' Aufwärmsätze') : '';
        return [planned, extraSetSummary(extraSets), warmupText].filter(Boolean).join(' · ');
      }
      const total = work.reduce((sum, set) => sum + Number(set.repetitions), 0);
      const difference = work.length - exercise.prescribedSets;
      return work.length + '/' + exercise.prescribedSets + ' Arbeitssätze erfasst · ' + total + ' ' + exercise.unit + ' gesamt' + (difference > 0 ? ' · +' + difference + ' über Plan' : '') + (warmup ? ' · ' + warmup + ' ' + (warmup === 1 ? 'Aufwärmsatz' : 'Aufwärmsätze') : '');
    },
    addSet(exercise, type) {
      const set = this.makeSet(emptySet(type));
      const firstWork = exercise.setRecords.findIndex(record => record.type === 'work');
      if (type === 'warmup' && firstWork >= 0) exercise.setRecords.splice(firstWork, 0, set);
      else exercise.setRecords.push(set);
      this.$nextTick(() => byId('session-exercises').querySelector('[data-set-id="' + set.id + '"] [data-set]')?.focus());
    },
    removeSet(exercise, setIndex) {
      const record = exercise.setRecords[setIndex];
      if (!record) return;
      if ((record.repetitions !== '' || record.weight !== '' || record.rir !== '') && !confirm('Diesen erfassten Satz entfernen?')) return;
      exercise.setRecords.splice(setIndex, 1);
      this.$nextTick(() => byId('session-exercises').querySelector('[data-exercise="' + exercise.id + '"] [data-add-set="work"]')?.focus());
    },
    save(status) {
      if (!byId('session-form').reportValidity()) return;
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
