'use strict';

function summarizeMonth(completed) {
  return TRAINING_PLAN.splits.map(split => {
    const count = completed.filter(([, session]) => session.split === split.id).length;
    return {
      id: split.id, name: split.name, countLabel: count + '/' + split.goal,
      boxes: Array.from({length: split.goal}, (_, index) => ({index, done: index < count}))
    };
  });
}

document.addEventListener('alpine:init', () => {
  Alpine.data('trainingCalendar', () => ({
    monthTitle: '',
    todayLabel: '',
    currentMonthName: '',
    todaySummaries: [],
    todayCount: 0,
    hasTodayEntry: false,
    showTracker: false,
    get todayGoalStyle() { return {'--completion': Math.min(100, this.todayCount / this.monthlyGoal * 100) + '%'}; },
    get rotationTitle() { return this.hasTodayEntry ? 'Nächste Pläne' : 'Split wählen'; },
    get trackerButton() { return this.showTracker ? 'Tracker ausblenden' : 'Monatstracker'; },
    calendarCells: [],
    monthDays: [],
    trackerRows: [],
    splitSummaries: [],
    rotationCards: [],
    completedCount: 0,
    monthlyGoal: TRAINING_PLAN.splits.reduce((total, split) => total + split.goal, 0),

    get goalProgress() { return Math.min(this.monthlyGoal, this.completedCount); },
    get goalProgressLabel() { return this.completedCount + ' von ' + this.monthlyGoal + ' Einheiten'; },
    get goalProgressStyle() { return {width: Math.min(100, this.completedCount / this.monthlyGoal * 100) + '%'}; },
    get goalDenominator() { return ' / ' + this.monthlyGoal; },
    init() { this.refresh(); },
    refresh() {
      this.monthTitle = MONTH_FORMATTER.format(selectedMonth);
      const now = new Date();
      const today = dateKey(now);
      this.todayLabel = new Intl.DateTimeFormat('de-DE', {weekday:'long', day:'numeric', month:'long'}).format(now);
      this.currentMonthName = new Intl.DateTimeFormat('de-DE', {month:'long'}).format(now);
      this.hasTodayEntry = Boolean(state.sessions[today]);
      const startingOffset = (selectedMonth.getDay() + 6) % 7;
      const numberOfDays = daysInMonth(selectedMonth);
      const days = Array.from({length: numberOfDays}, (_, index) => {
        const day = index + 1;
        const date = monthDate(day);
        const key = dateKey(date);
        const session = state.sessions[key];
        const status = session?.status ?? '';
        const split = session ? getSplit(session.split) : null;
        const phase = session ? getPhase(session.phase) : null;
        const sessionLabel = session ? split.name + ', ' + phase.name + ', ' + (status === 'done' ? 'erledigt' : 'geplant') : 'kein Eintrag';
        return {
          key, day, outside: false, status, today: key === today,
          weekend: [0, 6].includes(date.getDay()),
          splitId: session?.split ?? '', phaseId: session?.phase ?? '',
          splitName: split?.name ?? '', trainingLabel: session ? session.phase + ' ' + (status === 'done' ? '✓' : '○') : '',
          label: DATE_FORMATTER.format(date) + ' – ' + sessionLabel,
          buttonClass: [status, key === today ? 'today' : ''].filter(Boolean).join(' '),
          ariaCurrent: key === today ? 'date' : null
        };
      });
      this.monthDays = days;
      this.calendarCells = [
        ...Array.from({length: startingOffset}, (_, index) => ({key: 'before-' + index, outside: true})),
        ...days,
        ...Array.from({length: (7 - (startingOffset + numberOfDays) % 7) % 7}, (_, index) => ({key: 'after-' + index, outside: true}))
      ];
      const completed = monthEntries().filter(([, session]) => session.status === 'done');
      this.completedCount = completed.length;
      this.splitSummaries = summarizeMonth(completed);
      const current = monthEntries(now).filter(([, session]) => session.status === 'done');
      this.todayCount = current.length;
      this.todaySummaries = summarizeMonth(current);
      this.trackerRows = TRAINING_PLAN.splits.flatMap(split => TRAINING_PLAN.phases.map((phase, index) => ({
        key: PLAN_KEY(split.id, phase.id), splitId: split.id, phaseId: phase.id,
        label: split.name + ' · ' + phase.id, groupStart: index === 0,
        cells: days.map(day => {
          const status = day.splitId === split.id && day.phaseId === phase.id ? day.status : '';
          return {
            key: day.key, weekend: day.weekend, status,
            symbol: status === 'done' ? '✓' : status === 'planned' ? '○' : '',
            label: day.day + '. ' + this.monthTitle + ', ' + split.name + ' ' + phase.name + (status ? ', ' + (status === 'done' ? 'erledigt' : 'geplant') : '')
          };
        })
      })));
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const beforeDate = dateKey(tomorrow);
      this.rotationCards = TRAINING_PLAN.splits.map(split => {
        const phaseId = nextPhase(split.id, beforeDate);
        const phaseName = getPhase(phaseId).name;
        const action = this.hasTodayEntry ? 'Plan ansehen' : 'Heute eintragen';
        return {
          id: split.id, name: split.name, muscles: split.muscles, phaseId, phaseName,
          symbol: {push:'↗', pull:'↙', legs:'↓'}[split.id],
          actionLabel: split.name + ' · ' + phaseName + ' · ' + action
        };
      });
    },
    previousMonth() { selectMonth(-1); },
    nextMonth() { selectMonth(1); },
    currentMonth() { showCurrentMonth(); },
    toggleTracker() {
      this.showTracker = !this.showTracker;
      if (this.showTracker) this.$nextTick(() => {
        const heading = byId('tracker').querySelector('h3');
        heading.focus({preventScroll:true});
        heading.scrollIntoView({block:'start'});
      });
    },
    planMonth() { suggestMonth(); },
    openDay(key) { openSession(key); },
    openTrackerDay(key, splitId, phaseId) { openSession(key, splitId, phaseId); },
    chooseRotation(rotation) {
      if (this.hasTodayEntry) {
        selectedSplitId = rotation.id;
        selectedPhaseId = rotation.phaseId;
        renderPlan();
        location.hash = 'plan';
        return;
      }
      showCurrentMonth();
      openSession(dateKey(new Date()), rotation.id);
    }
  }));
});
