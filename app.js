'use strict';
const MONTH_FORMATTER = new Intl.DateTimeFormat('de-DE', {month:'long',year:'numeric'});
const DATE_FORMATTER = new Intl.DateTimeFormat('de-DE', {weekday:'long',day:'numeric',month:'long',year:'numeric'});
const byId = id => document.getElementById(id);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const pad = number => String(number).padStart(2,'0');
function dateKey(date) {return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;}
function parseDate(key) { const [year,month,day] = key.split('-').map(Number); return new Date(year,month-1,day); }
function monthKey(date) {return dateKey(date).slice(0,7);}
function daysInMonth(date) {return new Date(date.getFullYear(),date.getMonth()+1,0).getDate();}
function monthDate(day) {return new Date(selectedMonth.getFullYear(),selectedMonth.getMonth(),day);}
function validDate(key) {return /^\d{4}-\d{2}-\d{2}$/.test(key) && dateKey(parseDate(key)) === key;}
function emptyState() {return {version:5,sessions:{},tests:{},planOverrides:{},settings:{theme:'system',muscleAssignments:{}},readiness:{},exerciseCatalog:migrateExerciseCatalog({})};}
// Alte Sicherungen (v1: Wiederholungen als Strings und gemeinsame Last) bleiben importierbar.
function numericText(value,max,decimals=false) {
  const pattern=decimals?/^\d{1,5}(\.\d{1,2})?$/:/^\d{1,5}$/;
  return typeof value==='string' && pattern.test(value) && Number(value)<=max ? value : '';
}
function normalizeSet(savedSet,legacyWeight='') {
  const setRecord=typeof savedSet==='string'?{repetitions:savedSet,weight:legacyWeight}:savedSet??{};
  return {type:setRecord.type==='warmup'?'warmup':'work',repetitions:numericText(setRecord.repetitions,99999),weight:numericText(setRecord.weight,9999,true),rir:numericText(setRecord.rir,10)};
}
function emptySet(type='work') {return {type,repetitions:'',weight:'',rir:''};}
function sanitizeState(candidate) {
  if (!candidate || ![1,2,3,4,5].includes(candidate.version) || !candidate.sessions || !candidate.tests || typeof candidate.sessions !== 'object' || typeof candidate.tests !== 'object') throw new Error('Das Dateiformat wird nicht unterstützt.');
  const sanitized = emptyState();
  if(candidate.version>=3){
    for(const split of TRAINING_PLAN.splits)for(const phase of TRAINING_PLAN.phases){
      const key=PLAN_KEY(split.id,phase.id);
      if(Object.hasOwn(candidate.planOverrides??{},key))sanitized.planOverrides[key]=validateExerciseList(candidate.planOverrides[key]);
    }
    sanitized.settings.muscleAssignments=sanitizeMuscleAssignments(candidate.settings?.muscleAssignments);
    if(['light','dark','system'].includes(candidate.settings?.theme))sanitized.settings.theme=candidate.settings.theme;
    for(const [key,value] of Object.entries(candidate.readiness??{}))if(validDate(key)&&['fit','tired','pain'].includes(value))sanitized.readiness[key]=value;
  }
  for (const [key,session] of Object.entries(candidate.sessions)) {
    if (!validDate(key) || !session || !getSplit(session.split) || !getPhase(session.phase) || !['planned','done'].includes(session.status)) throw new Error('Ein Trainingseintrag ist ungültig.');
    const exercises = {};
    const plan = Array.isArray(session.planSnapshot)?validateExerciseList(session.planSnapshot):planSnapshot(getDefaultExercises(session.split,session.phase));
    for (const exercise of plan) {
      const record = session.exercises?.[exercise.id];
      if (!record) continue;
      const savedSets = Array.isArray(record.sets) ? record.sets : [];
      exercises[exercise.id] = {sets:savedSets.map(savedSet=>normalizeSet(savedSet,record.weight)),variant:record.variant === 'dips'?'dips':'decline'};
    }
    sanitized.sessions[key] = {split:session.split,phase:session.phase,status:session.status,notes:typeof session.notes==='string'?session.notes.slice(0,5000):'',exercises,...(session.status==='done'||session.planSnapshot||Object.keys(exercises).length?{planSnapshot:plan}:{})};
  }
  for (const [key,values] of Object.entries(candidate.tests)) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key) || !values || typeof values !== 'object') continue;
    sanitized.tests[key] = {};
    for (const [id] of TRAINING_PLAN.baseline) if (typeof values[id] === 'string' && /^\d{1,4}$/.test(values[id])) sanitized.tests[key][id] = values[id];
  }
  sanitized.exerciseCatalog=migrateExerciseCatalog({...sanitized,exerciseCatalog:candidate.version===5?candidate.exerciseCatalog:undefined});
  return sanitized;
}
let storageWarning = '';
let storageReadFailed=false;
function loadState(){
  try{const result=readTrainingStorage(localStorage,sanitizeState,emptyState);storageWarning=result.warning;return result.state;}
  catch(error){storageReadFailed=true;storageWarning='Lokale Daten konnten nicht gelesen werden. Keine Daten werden überschrieben. Bitte eine Sicherung importieren.';return emptyState();}
}
let state = loadState();
let selectedMonth = new Date(new Date().getFullYear(),new Date().getMonth(),1);
let selectedSplitId = 'push';
let selectedPhaseId = 'MK';
let editingDate = null;
let draft = null;
let draftVariants = {};
let draftSnapshots = {};
let planEditorRows = null;
function persistState() {try {if(storageReadFailed)throw Error('Import erforderlich');localStorage.setItem(STORAGE_KEY,JSON.stringify(state));storageWarning='';byId('storage-status').textContent='Lokal gespeichert.';byId('storage-status').classList.remove('warning');} catch(error){storageWarning='Speichern nicht möglich. Exportiere deine Daten vor dem Schließen.';byId('storage-status').textContent=storageWarning;byId('storage-status').classList.add('warning');}}
function completedSessions(beforeDate=null) {return Object.entries(state.sessions).filter(([key,session])=>session.status==='done' && (!beforeDate || key<beforeDate)).sort(([first],[second])=>first.localeCompare(second));}
function nextPhase(splitId,beforeDate=null,includePlanned=false) {
  const sessions = includePlanned ? Object.entries(state.sessions).filter(([key])=>!beforeDate || key<beforeDate).sort(([first],[second])=>first.localeCompare(second)) : completedSessions(beforeDate);
  const lastSession = sessions.filter(([,session])=>session.split===splitId).at(-1)?.[1];
  if (!lastSession) return 'MK';
  const phaseIndex = TRAINING_PLAN.phases.findIndex(phase=>phase.id===lastSession.phase);
  return TRAINING_PLAN.phases[(phaseIndex+1)%TRAINING_PLAN.phases.length].id;
}
function monthEntries(month=selectedMonth) {return Object.entries(state.sessions).filter(([key])=>key.startsWith(monthKey(month)+'-')).sort(([first],[second])=>first.localeCompare(second));}
function renderCalendar() {
  const monthTitle = MONTH_FORMATTER.format(selectedMonth); byId('month-title').textContent=monthTitle;
  const startingOffset=(selectedMonth.getDay()+6)%7;
  const days=daysInMonth(selectedMonth);
  const today=dateKey(new Date());
  let content = '<div class="calendar-day outside" aria-hidden="true"></div>'.repeat(startingOffset);
  for(let day=1;day<=days;day++) {
    const key=dateKey(monthDate(day));const session=state.sessions[key];
    const sessionLabel=session ? `${getSplit(session.split).name}, ${getPhase(session.phase).name}, ${session.status==='done'?'erledigt':'geplant'}`:'kein Eintrag';
    content+=`<button class="calendar-day ${session?.status??''} ${key===today?'today':''}" data-date="${key}" aria-label="${escapeHtml(DATE_FORMATTER.format(monthDate(day))+' – '+sessionLabel)}" ${key===today?'aria-current="date"':''}><span class="day-number">${day}</span>${session?`<span class="day-training">${getSplit(session.split).name}<small>${session.phase} ${session.status==='done'?'✓':'○'}</small></span>`:''}</button>`;
  }
  content+='<div class="calendar-day outside" aria-hidden="true"></div>'.repeat((7-(startingOffset+days)%7)%7);byId('calendar').innerHTML=content;
  const completed=monthEntries().filter(([,session])=>session.status==='done');
  const goal=TRAINING_PLAN.splits.reduce((total,split)=>total+split.goal,0);
  byId('total-completed').textContent=completed.length;
  byId('goal-progress').firstElementChild.style.width=`${Math.min(100,completed.length/goal*100)}%`;
  byId('goal-progress').setAttribute('aria-valuenow',Math.min(goal,completed.length));
  byId('goal-progress').setAttribute('aria-valuetext',`${completed.length} von ${goal} Einheiten`);
  byId('split-summary').innerHTML=TRAINING_PLAN.splits.map(split=>{const count=completed.filter(([,session])=>session.split===split.id).length;return `<div class="split-summary-row"><strong>${split.name}</strong><div class="split-boxes" aria-hidden="true">${Array.from({length:split.goal},(_,index)=>`<i class="${index<count?'done':''}"></i>`).join('')}</div><small>${count}/${split.goal}</small></div>`;}).join('');
  renderTracker();
}
function renderTracker() {
  const days=daysInMonth(selectedMonth);
  const headers=Array.from({length:days},(_,index)=>`<th scope="col" class="${[0,6].includes(monthDate(index+1).getDay())?'weekend':''}">${index+1}</th>`).join('');
  const rows=TRAINING_PLAN.splits.flatMap(split=>TRAINING_PLAN.phases.map((phase,index)=>`<tr class="${index===0?'group-start':''}"><th scope="row">${split.name} · ${phase.id}</th>${Array.from({length:days},(_,dayIndex)=>{const key=dateKey(monthDate(dayIndex+1));const session=state.sessions[key];const matches=session?.split===split.id&&session?.phase===phase.id;const status=matches?session.status:'';return `<td class="${[0,6].includes(monthDate(dayIndex+1).getDay())?'weekend':''}"><button class="${status}" data-date="${key}" data-split="${split.id}" data-phase="${phase.id}" aria-label="${dayIndex+1}. ${MONTH_FORMATTER.format(selectedMonth)}, ${split.name} ${phase.name}${matches?', '+(status==='done'?'erledigt':'geplant'):''}">${status==='done'?'✓':status==='planned'?'○':''}</button></td>`;}).join('')}</tr>`)).join('');
  byId('habit-tracker').innerHTML=`<thead><tr><th scope="col">Einheit</th>${headers}</tr></thead><tbody>${rows}</tbody>`;
}
function renderRotation() {
  byId('rotation-cards').innerHTML=TRAINING_PLAN.splits.map(split=>{const phaseId=nextPhase(split.id,dateKey(new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()+1)));return `<article class="rotation-card"><header><h4>${split.name}</h4><span class="small muted">Als Nächstes</span></header><div class="rotation-steps">${TRAINING_PLAN.phases.map(phase=>`<span class="rotation-step ${phase.id===phaseId?'active':''}" title="${phase.name}">${phase.id}</span>`).join('')}</div><p class="small"><strong>${getPhase(phaseId).name}</strong></p><p class="small muted">${split.muscles}</p><button class="small-button" data-start="${split.id}">Heute eintragen</button></article>`;}).join('');
}
function planTable(splitId,phaseId) {
  return `<table class="data-table"><thead><tr><th scope="col">Übung</th><th scope="col">Sätze × ${splitId==='legs'?'Wdh./m':'Wdh.'}</th><th scope="col">Pause</th><th scope="col">Ausführung</th></tr></thead><tbody>${getExercises(splitId,phaseId).map(exercise=>`<tr><td class="exercise-name">${escapeHtml(exercise.name)}<small class="mobile-guidance">${escapeHtml(exercise.guidance)}</small></td><td>${exercise.sets} × ${escapeHtml(exercise.repetitions)}${exercise.unit!=='Wdh.'?' '+escapeHtml(exercise.unit):''}</td><td>${escapeHtml(exercise.rest)}</td><td class="muted">${escapeHtml(exercise.guidance)}</td></tr>`).join('')}</tbody></table>`;
}
function renderPlan() {
  const split=getSplit(selectedSplitId),phase=getPhase(selectedPhaseId);
  byId('plan-splits').innerHTML=TRAINING_PLAN.splits.map(item=>`<button data-plan-split="${item.id}" aria-pressed="${item.id===selectedSplitId}">${item.name}</button>`).join('');
  byId('plan-phases').innerHTML=TRAINING_PLAN.phases.map(item=>`<button data-plan-phase="${item.id}" aria-pressed="${item.id===selectedPhaseId}">${item.name}</button>`).join('');
  byId('plan-detail').innerHTML=`<article class="plan-card"><p class="eyebrow">${split.muscles}</p><h3>${split.name} · ${phase.name}</h3><p class="muted">${phase.description}</p><div class="table-wrap" tabindex="0" aria-label="Übungstabelle">${planTable(split.id,phase.id)}</div><p class="small muted">${split.note}</p><div class="button-row plan-actions"><button class="primary-button" id="add-catalog-exercise">+ Übung hinzufügen</button><button class="secondary-button" id="edit-plan">Trainingsplan bearbeiten</button><button class="secondary-button" id="manage-exercise-catalog">Übungskatalog verwalten</button></div></article>`;
  renderPlanProgression();
}
function renderPrintPlan() {
  byId('plan').querySelector('.print-plan')?.remove();
  const printPlan=document.createElement('div');printPlan.className='print-plan';printPlan.innerHTML=`<h2>Trainingskarten</h2>${TRAINING_PLAN.splits.map(split=>`<article><h3>${split.name} · ${split.muscles}</h3>${TRAINING_PLAN.phases.map(phase=>`<h4 class="phase-heading">${phase.id} · ${phase.name}</h4>${planTable(split.id,phase.id)}`).join('')}<p class="note">${split.note}</p></article>`).join('')}`;byId('plan').append(printPlan);
}
function renderProgress() {
  const key=monthKey(selectedMonth);byId('test-month-label').textContent=MONTH_FORMATTER.format(selectedMonth);byId('test-status').textContent='';
  byId('baseline-table').innerHTML=TRAINING_PLAN.baseline.map(([id,name,baseline])=>`<tr><td>${name}</td><td>${baseline}</td><td><input class="test-input" type="number" min="0" max="9999" step="1" inputmode="numeric" aria-label="${name}, Monatstest" data-test="${id}" value="${escapeHtml(state.tests[key]?.[id]??'')}" placeholder="–"></td></tr>`).join('');
  const history=Array.from({length:6},(_,index)=>{const date=new Date(selectedMonth.getFullYear(),selectedMonth.getMonth()+index-5,1);return {label:new Intl.DateTimeFormat('de-DE',{month:'short'}).format(date),count:monthEntries(date).filter(([,session])=>session.status==='done').length};});
  const scale=Math.max(16,...history.map(month=>month.count));
  byId('history-chart').innerHTML=history.map(month=>`<div class="history-column"><strong>${month.count}</strong><div class="history-bar" style="height:${Math.round(month.count/scale*130)}px" aria-hidden="true"></div><span>${month.label}</span></div>`).join('');
  const entries=monthEntries().filter(([,session])=>session.status==='done').reverse();
  byId('session-log').innerHTML=entries.length?entries.map(([key,session])=>`<button class="log-item" data-date="${key}"><div><strong>${getSplit(session.split).name} · ${getPhase(session.phase).name}</strong><span>${new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit'}).format(parseDate(key))} · ${Object.values(session.exercises).some(record=>record.sets.some(setRecord=>setRecord.repetitions!==''||setRecord.weight!==''||setRecord.rir!==''))?'Leistungswerte vorhanden':'Abgehakt'}</span></div><span aria-hidden="true">›</span></button>`).join(''):'<p class="small muted">Noch keine abgeschlossenen Einheiten in diesem Monat.</p>';
}
function renderAll() {renderCalendar();renderRotation();renderRecommendation();renderProgress();renderAnalytics();renderPlanProgression();}
function selectMonth(offset) {selectedMonth=new Date(selectedMonth.getFullYear(),selectedMonth.getMonth()+offset,1);renderAll();}
function chooseDefaultSplit(key) {
  const ranked=rankTrainingOptions(TRAINING_PLAN.splits,completedSessions(key),key,state.readiness[key]);
  return ranked[0]?.splitId??'pull';
}
function openSession(key,requestedSplit,requestedPhase) {
  const existing=state.sessions[key];editingDate=key;
  const splitId=existing?.split??requestedSplit??chooseDefaultSplit(key);
  const phaseId=existing?.phase??requestedPhase??nextPhase(splitId,key,key>dateKey(new Date()));
  draft={split:splitId,phase:phaseId};draftVariants={};draftSnapshots={};
  if(existing?.planSnapshot)draftSnapshots[PLAN_KEY(existing.split,existing.phase)]=structuredClone(existing.planSnapshot);
  if(existing)draftVariants[`${existing.split}:${existing.phase}`]=structuredClone(existing.exercises);
  byId('dialog-title').textContent=DATE_FORMATTER.format(parseDate(key));
  byId('session-split').innerHTML=TRAINING_PLAN.splits.map(split=>`<option value="${split.id}">${split.name}</option>`).join('');
  byId('session-phase').innerHTML=TRAINING_PLAN.phases.map(phase=>`<option value="${phase.id}">${phase.name} (${phase.id})</option>`).join('');
  byId('session-split').value=splitId;byId('session-phase').value=phaseId;byId('session-notes').value=existing?.notes??'';
  byId('delete-session').hidden=!existing;byId('save-planned').hidden=existing?.status==='done';
  renderSessionExercises();openManagedDialog(byId('session-dialog'));
}
function collectSetRecord(setRow) {
  return {type:setRow.dataset.setType,repetitions:setRow.querySelector('[data-set]').value,weight:setRow.querySelector('[data-weight]').value,rir:setRow.querySelector('[data-rir]')?.value??''};
}
function getDraftExercises(){return draftSnapshots[PLAN_KEY(draft.split,draft.phase)]??getExercises(draft.split,draft.phase);}
function collectExerciseRecords() {
  const records={};
  for(const exercise of getDraftExercises()){
    const element=byId('session-exercises').querySelector(`[data-exercise="${exercise.id}"]`);if(!element)continue;
    records[exercise.id]={sets:[...element.querySelectorAll('[data-set-row]')].map(collectSetRecord),variant:element.querySelector('[data-variant]')?.value??'decline'};
  }return records;
}
function storeDraft() {if(draft)draftVariants[PLAN_KEY(draft.split,draft.phase)]=collectExerciseRecords();}
function setRowMarkup(setRecord,exercise) {
  const isWarmup=setRecord.type==='warmup';
  return `<div class="set-row" data-set-row data-set-type="${isWarmup?'warmup':'work'}">
    <div class="set-row-heading"><span data-set-label></span><button type="button" class="remove-set" data-remove-set aria-label="Satz entfernen">Entfernen</button></div>
    <div class="set-fields">
      <label>${exercise.unit==='m'?'Distanz (m)':exercise.unit==='s'?'Dauer (s)':'Wdh.'}<input class="set-input" data-set type="number" inputmode="numeric" min="0" max="99999" step="1" value="${escapeHtml(setRecord.repetitions)}" placeholder="–"></label>
      <label>Last (kg)<input class="set-input" data-weight type="number" inputmode="decimal" min="0" max="9999" step="0.01" value="${escapeHtml(setRecord.weight)}" placeholder="–"></label>
      ${!isWarmup&&exercise.unit==='Wdh.'?`<label>RIR (optional)<input class="set-input" data-rir type="number" inputmode="numeric" min="0" max="10" step="1" value="${escapeHtml(setRecord.rir)}" placeholder="–"></label>`:''}
    </div></div>`;
}
function updateExerciseSummary(exerciseElement) {
  const exercise=getDraftExercises().find(item=>item.id===exerciseElement.dataset.exercise);
  const rows=[...exerciseElement.querySelectorAll('[data-set-row]')];
  let workIndex=0,warmupIndex=0,completedWorkSets=0,totalRepetitions=0,completedWarmupSets=0;
  for(const row of rows){
    const setRecord=collectSetRecord(row);const isWarmup=setRecord.type==='warmup';
    const label=isWarmup?`Aufwärmsatz ${++warmupIndex}`:`Arbeitssatz ${++workIndex}${workIndex>exercise.sets?' · zusätzlich':''}`;
    row.querySelector('[data-set-label]').textContent=label;
    row.querySelector('[data-remove-set]').setAttribute('aria-label',`${label} entfernen`);
    if(setRecord.repetitions!==''&&row.querySelector('[data-set]').validity.valid){
      if(isWarmup)completedWarmupSets++;else{completedWorkSets++;totalRepetitions+=Number(setRecord.repetitions);}
    }
  }
  const difference=completedWorkSets-exercise.sets;
  exerciseElement.querySelector('[data-set-summary]').textContent=`${completedWorkSets}/${exercise.sets} Arbeitssätze erfasst · ${totalRepetitions} ${exercise.unit} gesamt${difference>0?` · +${difference} über Plan`:''}${completedWarmupSets?` · ${completedWarmupSets} ${completedWarmupSets===1?'Aufwärmsatz':'Aufwärmsätze'}`:''}`;
}
function renderSessionExercises() {
  const recommended=nextPhase(draft.split,editingDate,editingDate>dateKey(new Date()));byId('session-recommendation').textContent=`Rotation: empfohlen ${getPhase(recommended).name}. Du kannst den Schwerpunkt bei Bedarf ändern.`;
  byId('session-snapshot-note').textContent=draftSnapshots[PLAN_KEY(draft.split,draft.phase)]?'Gespeicherte Trainingsvorgabe dieser Einheit – unabhängig von späteren Planänderungen.':'';
  const saved=draftVariants[PLAN_KEY(draft.split,draft.phase)]??{};
  byId('session-exercises').innerHTML=getDraftExercises().map(exercise=>{
    const record=saved[exercise.id]??{};
    const sets=record.sets??Array.from({length:exercise.sets},()=>emptySet());
    return `<article class="session-exercise" data-exercise="${exercise.id}"><h4>${escapeHtml(exercise.name)}</h4><p class="small muted">Vorgabe: ${exercise.sets} × ${escapeHtml(exercise.repetitions)} ${escapeHtml(exercise.unit)} · ${escapeHtml(exercise.rest)} Pause · ${escapeHtml(exercise.guidance)}</p>${exercise.id==='decline'?`<label class="alternative-select">Variante<select data-variant><option value="decline" ${record.variant!=='dips'?'selected':''}>Erhöhte Liegestütze</option><option value="dips" ${record.variant==='dips'?'selected':''}>Dips (5–7 Wdh.)</option></select></label>`:''}<div class="session-coaching" data-session-coaching>${sessionAdviceMarkup(exercise,record.variant??'decline')}</div><div class="set-list">${sets.map(setRecord=>setRowMarkup(setRecord,exercise)).join('')}</div><div class="set-actions"><button type="button" class="small-button" data-add-set="work">+ Arbeitssatz</button><button type="button" class="small-button" data-add-set="warmup">+ Aufwärmsatz</button></div><p class="small muted set-summary" data-set-summary aria-live="polite"></p></article>`;
  }).join('');
  byId('session-exercises').querySelectorAll('[data-exercise]').forEach(updateExerciseSummary);
}
byId('session-exercises').addEventListener('click',event=>{
  const button=event.target.closest('[data-add-set], [data-remove-set]');if(!button)return;
  const exerciseElement=button.closest('[data-exercise]');
  if(button.hasAttribute('data-remove-set')){
    const row=button.closest('[data-set-row]');
    const record=collectSetRecord(row);
    if((record.repetitions!==''||record.weight!==''||record.rir!=='')&&!confirm('Diesen erfassten Satz entfernen?'))return;
    row.remove();exerciseElement.querySelector('[data-add-set="work"]').focus();
  }else{
    const exercise=getDraftExercises().find(item=>item.id===exerciseElement.dataset.exercise);
    const type=button.dataset.addSet;
    const list=exerciseElement.querySelector('.set-list');
    const template=document.createElement('template');template.innerHTML=setRowMarkup(emptySet(type),exercise);
    const newRow=template.content.firstElementChild;
    if(type==='warmup')list.insertBefore(newRow,list.querySelector('[data-set-type="work"]'));else list.append(newRow);
    newRow.querySelector('[data-set]').focus();
  }
  updateExerciseSummary(exerciseElement);
});
byId('session-exercises').addEventListener('input',event=>{const exerciseElement=event.target.closest('[data-exercise]');if(exerciseElement&&event.target.matches('[data-set]'))updateExerciseSummary(exerciseElement);});
function saveSession(status) {
  if(!byId('session-form').reportValidity())return;
  if(status==='done'&&editingDate>dateKey(new Date())){alert('Ein zukünftiges Training kannst du planen, aber erst am Trainingstag als erledigt speichern.');return;}
  state.sessions[editingDate]={split:draft.split,phase:draft.phase,status,notes:byId('session-notes').value.slice(0,5000),exercises:collectExerciseRecords(),planSnapshot:planSnapshot(getDraftExercises())};
  persistState();byId('session-dialog').close();renderAll();
}
// Optionaler Monatsvorschlag: keine Einträge überschreiben, keine vergangenen Tage füllen.
function suggestMonth() {
  const today = dateKey(new Date());
  const goalCounts = Object.fromEntries(TRAINING_PLAN.splits.map(split => [split.id, split.goal]));
  const remainingCounts = {...goalCounts};
  for (const [,session] of monthEntries()) remainingCounts[session.split]--;
  const candidates = [];
  for (let day=1;day<=daysInMonth(selectedMonth);day++) {
    const date=monthDate(day),key=dateKey(date);
    if(key<today || state.sessions[key] || ![0,1,3,5].includes(date.getDay())) continue;
    const weekIndex=Math.floor((day+((selectedMonth.getDay()+6)%7)-1)/7);
    const preferredSplit=({0:'pull',1:'push',3:'legs',5:weekIndex%2===0?'pull':'push'})[date.getDay()];
    if(remainingCounts[preferredSplit]<=0)continue;
    // Vermeide zu kurze Abstände auch zu bestehenden Einträgen.
    const nearbySameSplit=[...Object.entries(state.sessions),...candidates.map(candidate=>[candidate.key,{split:candidate.split}])].some(([otherKey,session])=>session.split===preferredSplit&&Math.abs(Date.UTC(...dateParts(key))-Date.UTC(...dateParts(otherKey)))<2*86400000);
    if(nearbySameSplit)continue;
    candidates.push({key,split:preferredSplit});remainingCounts[preferredSplit]--;
  }
  if(!candidates.length){alert('Keine freien passenden Termine mehr. Du kannst einzelne Tage weiterhin selbst planen.');return;}
  if(!confirm(`${candidates.length} Einheiten als unverbindlichen Vorschlag eintragen? Vorhandene Einträge bleiben unverändert. Weniger als 16 Einheiten sind möglich, wenn der Monat schon begonnen hat.`))return;
  for(const candidate of candidates)state.sessions[candidate.key]={split:candidate.split,phase:nextPhase(candidate.split,candidate.key,true),status:'planned',notes:'',exercises:{}};
  persistState();renderAll();
}
function dateParts(key){const [year,month,day]=key.split('-').map(Number);return [year,month-1,day];}
byId('suggest-month').addEventListener('click',suggestMonth);
byId('previous-month').addEventListener('click',()=>selectMonth(-1));byId('next-month').addEventListener('click',()=>selectMonth(1));byId('current-month').addEventListener('click',()=>{selectedMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);renderAll();});
for(const containerId of ['calendar','habit-tracker','session-log'])byId(containerId).addEventListener('click',event=>{const button=event.target.closest('button[data-date]');if(button)openSession(button.dataset.date,button.dataset.split,button.dataset.phase);});
byId('rotation-cards').addEventListener('click',event=>{const button=event.target.closest('[data-start]');if(!button)return;const today=dateKey(new Date());selectedMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);renderAll();openSession(today,button.dataset.start);});
byId('plan-splits').addEventListener('click',event=>{const button=event.target.closest('[data-plan-split]');if(button&&(!planEditorRows||confirm('Nicht gespeicherte Planänderungen verwerfen?'))){planEditorRows=null;selectedSplitId=button.dataset.planSplit;renderPlan();}});
byId('plan-phases').addEventListener('click',event=>{const button=event.target.closest('[data-plan-phase]');if(button&&(!planEditorRows||confirm('Nicht gespeicherte Planänderungen verwerfen?'))){planEditorRows=null;selectedPhaseId=button.dataset.planPhase;renderPlan();}});
byId('session-split').addEventListener('change',()=>{if(state.sessions[editingDate]?.status==='done'&&!confirm('Split ändern? Die bisherigen Leistungswerte dieser Einheit werden beim Speichern ersetzt.')){byId('session-split').value=draft.split;return;}storeDraft();draft.split=byId('session-split').value;draft.phase=nextPhase(draft.split,editingDate,editingDate>dateKey(new Date()));byId('session-phase').value=draft.phase;renderSessionExercises();});
byId('session-phase').addEventListener('change',()=>{if(state.sessions[editingDate]?.status==='done'&&!confirm('Kraftart ändern? Die bisherigen Leistungswerte dieser Einheit werden beim Speichern ersetzt.')){byId('session-phase').value=draft.phase;return;}storeDraft();draft.phase=byId('session-phase').value;renderSessionExercises();});
byId('close-dialog').addEventListener('click',()=>byId('session-dialog').close());byId('session-dialog').addEventListener('close',()=>{draft=null;});
byId('session-form').addEventListener('submit',event=>{event.preventDefault();saveSession('done');});byId('save-planned').addEventListener('click',()=>saveSession('planned'));
byId('delete-session').addEventListener('click',()=>{if(confirm('Diesen Trainingseintrag löschen?')){delete state.sessions[editingDate];persistState();byId('session-dialog').close();renderAll();}});
byId('baseline-table').addEventListener('change',event=>{const input=event.target.closest('[data-test]');if(!input||!input.reportValidity())return;const key=monthKey(selectedMonth);state.tests[key]??={};if(input.value==='')delete state.tests[key][input.dataset.test];else state.tests[key][input.dataset.test]=input.value;persistState();byId('test-status').textContent=storageWarning?'Nicht dauerhaft gespeichert.':'Monatstest gespeichert.';});
byId('export-data').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=`training-backup-${dateKey(new Date())}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
byId('import-data').addEventListener('click',()=>byId('import-file').click());byId('import-file').addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;try{const imported=sanitizeState(JSON.parse(await file.text()));if(confirm('Alle vorhandenen Trainingsdaten, Pläne und Einstellungen durch diese Sicherung ersetzen?')){state=imported;storageReadFailed=false;planEditorRows=null;persistState();applyTheme();renderPlan();renderPrintPlan();renderAll();byId('storage-status').textContent=storageWarning||'Sicherung importiert.';}}catch(error){byId('storage-status').textContent='Import fehlgeschlagen: '+error.message;byId('storage-status').classList.add('warning');}finally{event.target.value='';}});
byId('print-plan').addEventListener('click',()=>window.print());
initializeTrainingUI();initializeExerciseCatalogUI();initializeAnalytics();renderPlan();renderPrintPlan();renderAll();if(storageWarning){byId('storage-status').textContent=storageWarning;byId('storage-status').classList.add('warning');}
