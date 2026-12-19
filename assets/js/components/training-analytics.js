'use strict';

function analyticsPeriod(range) {
  const today = dateKey(new Date()), month = monthKey(selectedMonth);
  const lastDay = dateKey(new Date(selectedMonth.getFullYear(), selectedMonth.getMonth()+1, 0));
  const end = lastDay < today ? lastDay : today;
  const start = dateKey(new Date(selectedMonth.getFullYear(), selectedMonth.getMonth()-Number(range)+1, 1));
  const weekStart = parseDate(end);
  weekStart.setDate(weekStart.getDate()-6);
  return {start, end, monthStart: month+'-01', weekStart: dateKey(weekStart), future: month > today.slice(0,7)};
}
function currentAnalyticsCatalog(records) {
  const plans = TRAINING_PLAN.splits.flatMap(split => TRAINING_PLAN.phases.flatMap(phase =>
    getExercises(split.id, phase.id).map(exercise => ({splitId: split.id, phaseId: phase.id, exercise}))));
  return analyticsCatalog(records, plans);
}
function analyticsExerciseOptions(catalog) {
  return catalog.map(item => ({value: item.key, label: item.name+' · '+getSplit(item.splitId).name}));
}
function refreshTrainingAnalytics() {
  byId('progress').dispatchEvent(new CustomEvent('training-analytics-refresh'));
}

document.addEventListener('alpine:init', () => {
  Alpine.data('trainingAnalytics', () => ({
    exerciseKey: '',
    phaseId: 'MK',
    range: '3',
    protocolKey: '',
    records: [],
    catalog: [],
    series: [],
    defaults: TRAINING_PLAN.splits.flatMap(split => split.exercises),
    phases: TRAINING_PLAN.phases.map(phase => ({value: phase.id, label: phase.name})),
    exerciseOptions: [],
    protocolOptions: [],
    chart: null,
    emptyTitle: '',
    emptyDescription: '',
    frequencyPeriod: '',
    frequencies: [],
    musclePeriod: '',
    muscleRows: [],
    unassignedLabel: '',
    testMonthLabel: '',
    testRows: [],
    testStatus: '',
    historyBars: [],
    sessionEntries: [],
    sessionPreviewSize: 3,
    showAllSessions: false,

    get visibleSessions() {
      return this.showAllSessions ? this.sessionEntries : this.sessionEntries.slice(0, this.sessionPreviewSize);
    },
    get sessionListLabel() {
      return this.showAllSessions ? 'Nur letzte ' + this.sessionPreviewSize : 'Alle ' + this.sessionEntries.length + ' anzeigen';
    },
    toggleSessionList() { this.showAllSessions = !this.showAllSessions; },
    get hasProtocols() { return this.protocolOptions.length > 0; },
    get hasChart() { return this.chart !== null; },
    get hasUnassigned() { return this.unassignedLabel !== ''; },
    init() { this.refresh(); },
    refresh() {
      const history = completedSessions();
      this.records = analyticsRecords(history);
      this.catalog = currentAnalyticsCatalog(this.records);
      this.exerciseOptions = analyticsExerciseOptions(this.catalog);
      const preferred = this.exerciseKey || this.records.at(-1)?.key;
      this.exerciseKey = this.exerciseOptions.some(option => option.value === preferred) ? preferred : this.exerciseOptions[0]?.value ?? '';
      this.refreshPerformance();
      this.refreshFrequency(history);
      this.refreshMuscles();
      this.refreshProgress(history);
    },
    previousMonth() { selectMonth(-1); },
    nextMonth() { selectMonth(1); },
    currentMonth() { showCurrentMonth(); },
    changeExercise(event) { this.exerciseKey = event.target.value; this.protocolKey = ''; this.refreshPerformance(); },
    changePhase(event) { this.phaseId = event.target.value; this.protocolKey = ''; this.refreshPerformance(); },
    changeRange(event) { this.range = event.target.value; this.protocolKey = ''; this.refreshPerformance(); },
    changeProtocol(event) { this.protocolKey = event.target.value; this.refreshChart(); },
    refreshPerformance() {
      const period = analyticsPeriod(this.range);
      this.series = [
        ...documentedSeries(this.records, this.exerciseKey, this.phaseId, period),
        ...analyticsSeries(this.records, this.exerciseKey, this.phaseId)
      ];
      const visibleSeries = this.series.filter(series => !period.future && series.points.some(point => point.date >= period.start && point.date <= period.end));
      this.protocolOptions = visibleSeries.map(series => ({value: series.key, label: series.label}));
      if (!this.protocolOptions.some(option => option.value === this.protocolKey)) this.protocolKey = this.protocolOptions[0]?.value ?? '';
      this.refreshChart();
    },
    refreshChart() {
      const period = analyticsPeriod(this.range);
      const series = this.series.find(item => item.key === this.protocolKey);
      const points = series && !period.future ? series.points.filter(point => point.date >= period.start && point.date <= period.end) : [];
      if (points.length) {
        this.chart = analyticsChartModel(points, series, this.phaseId);
        return;
      }
      this.chart = null;
      const selectedRecords = this.records.filter(record => record.key === this.exerciseKey && record.phaseId === this.phaseId);
      const explosive = selectedRecords.some(analyticsExplosive) || (this.phaseId === 'EK' && this.catalog.some(item => item.key === this.exerciseKey && analyticsExplosive({...item, phaseId: this.phaseId})));
      const inPeriod = !period.future && selectedRecords.some(record => record.date >= period.start && record.date <= period.end);
      this.emptyTitle = explosive ? 'Explosivkraft ist nicht aus Wiederholungen messbar.' : 'Keine Messwerte für diese Auswahl.';
      this.emptyDescription = explosive ? 'Für eine echte Leistungsentwicklung fehlen Messwerte zur Geschwindigkeit oder Bewegungshöhe.' : inPeriod
        ? 'Für die Summe fehlen Werte in den Plansätzen. Zusatzsätze ersetzen keine leeren Plansätze.'
        : 'Für diese Übung und Kraftart sind im Zeitraum keine abgeschlossenen Einheiten mit erfassten Arbeitssätzen vorhanden.';
    },
    refreshFrequency(history) {
      const period = analyticsPeriod(this.range);
      this.frequencyPeriod = MONTH_FORMATTER.format(selectedMonth)+' · nur abgeschlossene Einheiten';
      this.frequencies = analyticsFrequency(history,period.monthStart,period.end,TRAINING_PLAN.splits).map(item => ({
        ...item, progress: Math.min(item.goal,item.count), countLabel: item.count+' / '+item.goal, label: item.name+': '+item.count+' von '+item.goal
      }));
    },
    refreshMuscles() {
      const period = analyticsPeriod(this.range);
      const data = analyticsMuscleVolume(this.records,period.future?'9999-12-31':period.weekStart,period.end,state.settings.muscleAssignments,this.defaults);
      this.musclePeriod = period.future ? 'Zukünftiger Monat – keine Messwerte.' : analyticsDateLabel(period.weekStart)+' – '+analyticsDateLabel(period.end)+' · '+data.totalSets+' dokumentierte Arbeitssätze';
      const max = Math.max(1,...data.muscles.flatMap(muscle => [muscle.primary,muscle.secondary]));
      this.muscleRows = data.muscles.map(muscle => ({...muscle,
        primaryStyle: {width: muscle.primary/max*100+'%'},
        secondaryStyle: {width: muscle.secondary/max*100+'%'},
        countLabel: muscle.primary+' / '+muscle.secondary,
        label: muscle.primary+' Haupt- und '+muscle.secondary+' Nebensätze'
      }));
      this.unassignedLabel = data.unknown.length ? 'Nicht zugeordnet: '+data.unknown.map(item => item.name+' ('+item.count+')').join(', ')+'.' : '';
    },
    refreshProgress(history) {
      const key = monthKey(selectedMonth);
      const monthLabel = MONTH_FORMATTER.format(selectedMonth);
      if (this.testMonthLabel !== monthLabel) this.showAllSessions = false;
      this.testMonthLabel = monthLabel;
      this.testStatus = '';
      this.testRows = TRAINING_PLAN.baseline.map(([id,name,baseline]) => ({id,name,baseline,label:name+', Monatstest',value:state.tests[key]?.[id]??''}));
      const months = Array.from({length:6},(_,index) => {
        const date = new Date(selectedMonth.getFullYear(),selectedMonth.getMonth()+index-5,1);
        return {key:monthKey(date),label:new Intl.DateTimeFormat('de-DE',{month:'short'}).format(date),count:monthEntries(date).filter(([,session])=>session.status==='done').length};
      });
      const scale = Math.max(16,...months.map(month=>month.count));
      this.historyBars = months.map(month => ({...month,style:{height:Math.round(month.count/scale*130)+'px'}}));
      this.sessionEntries = history.filter(([date])=>date.startsWith(key+'-')).slice().reverse().map(([date,session])=>({
        date, title:getSplit(session.split).name+' · '+getPhase(session.phase).name,
        description:new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit'}).format(parseDate(date))+' · '+(Object.values(session.exercises).some(record=>record.sets.some(set=>set.repetitions!==''||set.weight!==''||set.rir!==''))?'Leistungswerte vorhanden':'Abgehakt')
      }));
    },
    saveTest(row,event) {
      const input=event.target;
      if(!input.reportValidity())return;
      const key=monthKey(selectedMonth);
      state.tests[key]??={};
      const value=monthlyTestText(input.value);
      if(value==='')delete state.tests[key][row.id];else state.tests[key][row.id]=value;
      input.value=value;
      row.value=value;
      persistState();
      this.testStatus=storageWarning?'Nicht dauerhaft gespeichert.':'Monatstest gespeichert.';
    },
    openLoggedSession(date) { openSession(date); },
    openMuscleEditor() { byId('analytics-muscle-editor').dispatchEvent(new CustomEvent('training-muscle-open')); }
  }));

  Alpine.data('analyticsMuscleEditor', () => ({
    selectedKey: '',
    catalog: [],
    options: [],
    muscles: [],
    defaults: TRAINING_PLAN.splits.flatMap(split=>split.exercises),
    get hasOptions() { return this.options.length>0; },
    open() {
      const dialog=byId('analytics-muscle-editor');
      if(dialog.open)return;
      this.catalog=currentAnalyticsCatalog(analyticsRecords(completedSessions()));
      this.options=analyticsExerciseOptions(this.catalog);
      if(!this.options.some(option=>option.value===this.selectedKey))this.selectedKey=this.options[0]?.value??'';
      this.loadAssignment();
      this.$nextTick(()=>openManagedDialog(dialog));
    },
    close() { byId('analytics-muscle-editor').close(); },
    selectExercise(event) { this.selectedKey=event.target.value;this.loadAssignment(); },
    loadAssignment() {
      const item=this.catalog.find(entry=>entry.key===this.selectedKey);
      if(!item){this.muscles=[];return;}
      const assignment=analyticsMuscleAssignment(item,state.settings.muscleAssignments,this.defaults)??{primary:[],secondary:[]};
      this.muscles=MUSCLE_GROUPS.map(name=>({name,role:assignment.primary.includes(name)?'primary':assignment.secondary.includes(name)?'secondary':'none'}));
    },
    save() {
      const item=this.catalog.find(entry=>entry.key===this.selectedKey);
      if(!item)return;
      const primary=this.muscles.filter(muscle=>muscle.role==='primary').map(muscle=>muscle.name);
      const secondary=this.muscles.filter(muscle=>muscle.role==='secondary').map(muscle=>muscle.name);
      state.settings.muscleAssignments[catalogMuscleKey(item.exercise,item.variant)]={primary,secondary};
      persistState();
      refreshTrainingAnalytics();
      this.close();
    },
    reset() {
      const item=this.catalog.find(entry=>entry.key===this.selectedKey);
      if(!item)return;
      delete state.settings.muscleAssignments[catalogMuscleKey(item.exercise,item.variant)];
      delete state.settings.muscleAssignments[this.selectedKey];
      persistState();
      refreshTrainingAnalytics();
      this.loadAssignment();
    }
  }));
});
