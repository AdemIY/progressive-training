'use strict';
// Training UI: plan editing, theme, training recommendation and progression.
function applyTheme(){
  document.documentElement.dataset.theme=state.settings.theme;
  byId('theme-setting').value=state.settings.theme;
}
let statusTimeout;
function showStorageStatus(message, warning = false) {
  const status = byId('storage-status');
  clearTimeout(statusTimeout);
  status.classList.toggle('warning', warning);
  status.textContent = message;
  if (!warning) statusTimeout = setTimeout(() => { status.textContent = ''; }, 2500);
}

function initializeTrainingUI(){
  applyTheme();
  byId('theme-setting').addEventListener('change',event=>{state.settings.theme=event.target.value;applyTheme();persistState();});
  byId('recommendation-card').addEventListener('change',event=>{
    if(event.target.id!=='training-readiness')return;
    const today=dateKey(new Date());
    if(event.target.value==='unknown')delete state.readiness[today];else state.readiness[today]=event.target.value;
    persistState();renderRecommendation();
  });
  byId('recommendation-card').addEventListener('click',event=>{
    const button=event.target.closest('[data-recommended-split]');if(!button)return;
    openSession(dateKey(new Date()),button.dataset.recommendedSplit);
  });
  byId('plan-detail').addEventListener('click',event=>{
    if(event.target.closest('#edit-plan'))byId('plan-editor-dialog').dispatchEvent(new CustomEvent('training-plan-open'));
  });

}
function initializeNavigation() {
  const views = Array.from(document.querySelectorAll('[data-view]'));
  const analyses = Array.from(document.querySelectorAll('[data-analysis]'));
  const viewByName = new Map(views.map(view => [view.dataset.view, view]));
  const navigation = document.querySelectorAll('.main-nav a, .utilities a, .view-switch a');
  const helpTopics = {progress:'BR-019', log:'BR-022', muscles:'BR-021', tests:'BR-022'};

  function showView(moveFocus) {
    const route = location.hash.slice(1);
    const isAnalysis = Object.hasOwn(helpTopics, route);
    const analysis = isAnalysis ? route : 'progress';
    const view = viewByName.get(isAnalysis ? 'progress' : route) ?? viewByName.get('overview');
    for (const section of views) section.hidden = section !== view;
    for (const section of analyses) section.hidden = section.dataset.analysis !== analysis;
    byId('progress').querySelector('[data-help]').dataset.help = helpTopics[analysis];
    for (const link of navigation) {
      const current = link.closest('.view-switch') ? analysis : view.dataset.view;
      if (link.hash === '#' + current) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    const heading = view.querySelector('h1');
    document.title = heading.textContent + ' · Training';
    if (moveFocus) {
      const target = view.id === 'progress' ? view.querySelector('[data-analysis]:not([hidden]) h3') : heading;
      target.tabIndex = -1;
      target.focus({preventScroll:true});
    }
    window.scrollTo({top:0, behavior:'instant'});
  }

  window.addEventListener('hashchange', () => showView(true));
  for (const link of navigation) link.addEventListener('click', event => {
    if (link.hash !== location.hash || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    showView(true);
  });
  showView(false);
}

function renderRecommendation() {
  const today = dateKey(new Date());
  const readiness = state.readiness[today] ?? 'unknown';
  const rankings = rankTrainingOptions(TRAINING_PLAN.splits, completedSessions(today), today, readiness);
  const recommended = rankings[0];
  const existing = state.sessions[today];
  const completed = existing?.status === 'done';
  const pause = !completed && (readiness === 'pain' || readiness === 'tired' || !recommended.eligible);
  const split = getSplit(existing?.split ?? recommended.splitId);
  const phase = getPhase(existing?.phase ?? nextPhase(split.id, today));
  const plan = existing?.planSnapshot ?? getExercises(split.id, phase.id);
  const setCount = plan.reduce((count, exercise) => count + exercise.sets, 0);
  const planLabel = plan.length + (plan.length === 1 ? ' Übung' : ' Übungen') + ' · ' +
    setCount + (setCount === 1 ? ' Plansatz' : ' Plansätze');
  const status = completed ? 'Heute erledigt' : pause ? 'Tagesform' : existing ? 'Heute geplant' : 'Vorschlag für heute';
  const pauseTitle = readiness === 'pain' ? 'Betroffene Übungen auslassen' :
    readiness === 'tired' ? 'Erholung oder leichtes Training' : 'Regeneration einplanen';
  const action = completed ? 'Eintrag ansehen' : existing ? 'Geplante Einheit öffnen' : 'Training starten';
  const choices = {unknown:'Nicht angegeben', fit:'Fit und schmerzfrei', tired:'Müde / nicht erholt', pain:'Schmerzen'};
  const card = byId('recommendation-card');
  const comparing = card.querySelector('details')?.open;
  const restoreFocus = document.activeElement?.id === 'training-readiness';

  card.innerHTML = `
    <div class="workout-banner ${pause ? 'rest-day' : ''}">
      <p class="eyebrow">${status}</p>
      ${pause ? `
        <h2>${pauseTitle}</h2>
        <p>Erzwinge keine schwere oder explosive Einheit. Stoppe schmerzhafte Bewegungen und lass anhaltende Beschwerden abklären.</p>
      ` : `
        <h2>${split.name}<span>${phase.name}</span></h2>
        <p>${planLabel}</p>
      `}
      ${pause && !existing ? '<a href="#month" class="rest-link">Zum Kalender →</a>' : `
        <button type="button" class="primary-button" data-recommended-split="${split.id}">
          ${action}<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>
        </button>`}
    </div>
    <div class="daily-controls">
      <label>Tagesform<select id="training-readiness">
        ${Object.entries(choices).map(([value, name]) =>
          `<option value="${value}" ${readiness === value ? 'selected' : ''}>${name}</option>`).join('')}
      </select></label>
      <details ${comparing ? 'open' : ''}>
        <summary>Alle Splits vergleichen</summary>
        <div class="recommendation-comparison">${rankings.map(option => `
          <div><strong>${getSplit(option.splitId).name}</strong>
            <span>${option.days === null ? 'Noch nie' : option.days === 1 ? 'Gestern' : 'Vor ' + option.days + ' Tagen'} ·
            ${option.monthCount}/${option.goal} im Monat · ${option.workSets} Sätze in 7 Tagen</span>
          </div>`).join('')}
        </div>
        <p class="small muted">Stand vor heute. Der Vorschlag berücksichtigt den Abstand zum letzten Training, das Monatsziel und die erfassten Arbeitssätze. Die App kann deine Erholung nicht messen.</p>
        <button type="button" class="help-link" data-help="BR-010">Wie entsteht die Reihenfolge?</button>
      </details>
    </div>`;
  if (restoreFocus) byId('training-readiness').focus({preventScroll:true});
}

function setPerformanceText(sets,unit){
  return sets.map(set=>`${set.repetitions} ${unit}${set.weight!==''?' · '+Number(set.weight).toLocaleString('de-DE')+' kg':''}${set.rir!==''?' · RIR '+set.rir:''}`).join(' / ');
}
function extraSetSummary(group, unit) {
  if (!group.extraSets?.length) return '';
  const count = group.extraSets.length;
  const additional = group.extraSets.reduce((sum, set) => sum + Number(set.repetitions), 0);
  const overall = group.sets.reduce((sum, set) => sum + Number(set.repetitions), additional);
  return count + (count === 1 ? ' Zusatzsatz' : ' Zusatzsätze') + ' · +' + additional + ' ' + unit + ' · ' + overall + ' ' + unit + ' gesamt';
}

function strengthPrescription(exercise) {
  const warmup = /zusatzgewicht/i.test(exercise.guidance) ? 'Aufwärmen ohne Zusatzgewicht. ' : '';
  return warmup + exercise.sets + ' × ' + exercise.repetitions + ' Wdh. · ' + exercise.rest + ' Pause · ' + exercise.guidance;
}

function adviceMarkup(history, exercise, phaseId) {
  const advice = progressionAdvice(history, exercise, phaseId);
  const previous = advice.previous;
  const lines = [];
  if (previous) {
    lines.push('<p class="small previous-performance"><strong>' + escapeHtml(previous.date) + '</strong> ' +
      escapeHtml(setPerformanceText(previous.sets, exercise.unit)) + '</p>');
    if (previous.extraSets?.length) lines.push('<p class="small">' + escapeHtml(extraSetSummary(previous, exercise.unit)) + '</p>');
  }
  if (advice.record) lines.push('<p class="small"><strong>Neuer Bestwert in den Plansätzen bei gleicher Last.</strong></p>');
  if (isStrengthExercise(phaseId, exercise)) lines.push('<p class="small">' + escapeHtml(strengthPrescription(exercise)) + '</p>');
  for (const text of [advice.comparison, advice.message, advice.target]) {
    if (text) lines.push('<p class="small muted">' + escapeHtml(text) + '</p>');
  }
  return lines.join('');
}
function renderPlanProgression(){
  const history=completedSessions(dateKey(new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()+1)));
  const exercises=getExercises(selectedSplitId,selectedPhaseId);
  byId('plan-progression').innerHTML=`<details class="progression-details"><summary>Leistungsvergleich &amp; Empfehlungen</summary><p class="small muted">Nur dokumentierte Arbeitssätze. Empfehlungen vergleichen dieselbe Übung, Variante und Kraftart. Technik und tatsächliche Reserve selbst prüfen.</p>${exercises.map(exercise=>exercise.id==='decline'?['decline','dips'].map(variant=>`<div class="progression-item"><strong>${variant==='dips'?'Dips':'Erhöhte Liegestütze'}</strong>${adviceMarkup(comparableExerciseHistory(history,selectedSplitId,selectedPhaseId,exercise,variant),variant==='dips'&&exercise.repetitions==='5–6'?{...exercise,repetitions:'5–7'}:exercise,selectedPhaseId)}</div>`).join(''):`<div class="progression-item"><strong>${escapeHtml(exercise.name)}</strong>${adviceMarkup(comparableExerciseHistory(history,selectedSplitId,selectedPhaseId,exercise,'decline'),exercise,selectedPhaseId)}</div>`).join('')}</details>`;
}
