'use strict';
// Training UI: plan editing, theme, training recommendation and progression.
function applyTheme(){
  document.documentElement.dataset.theme=state.settings.theme;
  byId('theme-setting').value=state.settings.theme;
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
  byId('plan-detail').addEventListener('click',handlePlanEditorClick);
  byId('plan-editor-dialog').addEventListener('click',handlePlanEditorClick);
  byId('plan-editor-dialog').addEventListener('submit',savePlanEditor);
  byId('plan-editor-dialog').addEventListener('close',()=>{if(!byId('plan-editor-dialog').open)planEditorRows=null;});
  byId('session-exercises').addEventListener('change',event=>{
    if(!event.target.matches('[data-variant]'))return;
    const element=event.target.closest('[data-exercise]');
    const exercise=getDraftExercises().find(item=>item.id===element.dataset.exercise);
    element.querySelector('[data-session-coaching]').innerHTML=sessionAdviceMarkup(exercise,event.target.value);
  });
}
function renderRecommendation(){
  const today=dateKey(new Date()), readiness=state.readiness[today]??'unknown';
  const rankings=rankTrainingOptions(TRAINING_PLAN.splits,completedSessions(today),today,readiness);
  const existing=state.sessions[today], recommended=rankings[0];
  const pause=readiness==='pain'||readiness==='tired'||!recommended.eligible;
  const split=getSplit(recommended.splitId),phase=getPhase(nextPhase(split.id,today));
  const title=existing?.status==='done'?'Heute bereits trainiert':pause?(readiness==='pain'?'Betroffene Übungen auslassen':readiness==='tired'?'Erholung oder leichtes Training':'Regeneration einplanen'):existing?'Heute geplant: '+getSplit(existing.split).name+' · '+getPhase(existing.phase).name:split.name+' · '+phase.name;
  const reasons=[recommended.days===null?'Keine frühere Einheit dieses Splits erfasst.':`Letztes ${split.name}-Training vor ${recommended.days} Kalendertagen.`,`${recommended.monthCount} von ${recommended.goal} Monatseinheiten vor heute abgeschlossen.`,`${recommended.workSets} dokumentierte Arbeitssätze in den letzten 7 Tagen (fehlende Einträge sind unbekannt).`,`Nächste Kraftart: ${phase.name}.`];
  byId('recommendation-card').innerHTML=`<div class="recommendation-top"><div><p class="eyebrow">EMPFEHLUNG FÜR HEUTE · ${escapeHtml(today)}</p><h3>${escapeHtml(title)}</h3></div><label>Trainingsbereitschaft<select id="training-readiness"><option value="unknown" ${readiness==='unknown'?'selected':''}>Nicht angegeben</option><option value="fit" ${readiness==='fit'?'selected':''}>Fit und schmerzfrei</option><option value="tired" ${readiness==='tired'?'selected':''}>Müde / nicht erholt</option><option value="pain" ${readiness==='pain'?'selected':''}>Schmerzen</option></select></label></div>${existing?.status==='done'?'<p class="muted small">Dein bestehender Eintrag bleibt erhalten.</p>':pause?'<p class="muted small">Keine schwere oder explosive Einheit erzwingen. Bei Schmerzen betroffene Bewegungen stoppen; anhaltende Beschwerden abklären.</p>':existing?'<p class="small muted">Deine Planung hat Vorrang. Die Rotation kannst du im Eintrag ändern.</p>':`<ul class="reason-list">${reasons.map(reason=>`<li>${escapeHtml(reason)}</li>`).join('')}</ul>`}<details><summary>Alle Splits vergleichen</summary><div class="recommendation-comparison">${rankings.map(option=>`<div><strong>${getSplit(option.splitId).name}</strong><span>${option.days===null?'Noch nie':option.days+' Tage Abstand'} · ${option.monthCount}/${option.goal} · ${option.workSets} Sätze/7 Tage</span></div>`).join('')}</div><p class="small muted">Heuristik: Abstand und offenes Monatsziel priorisieren, viele erfasste Sätze leicht abwerten. Unter zwei Kalendertagen gleicher Split zurückstellen. Keine Messung der tatsächlichen Regeneration; Überschneidungen und Schlaf werden nicht modelliert.</p></details>${!pause&&existing?.status!=='done'?`<button class="primary-button" data-recommended-split="${existing?.split??split.id}">${existing?'Geplante Einheit öffnen':'Training eintragen'}</button>`:''}`;
}
function renderEditor(){
  const split=getSplit(selectedSplitId),phase=getPhase(selectedPhaseId);
  const editorDialog=byId('plan-editor-dialog'),scrollPosition=editorDialog.querySelector('.dialog-body')?.scrollTop??0;
  editorDialog.innerHTML=`<form id="plan-editor-form"><div class="dialog-header"><div><p class="eyebrow">TRAININGSPLAN BEARBEITEN</p><h2 id="plan-editor-title">${split.name} · ${phase.name}</h2></div><button type="button" class="icon-button" data-editor-action="cancel" aria-label="Schließen">×</button></div><div class="dialog-body"><p class="small muted">Änderungen gelten für neue Einheiten. Gespeicherte Einheiten behalten ihre damaligen Vorgaben.</p><p class="small muted">Übungsnamen und Muskelgruppen bearbeitest du zentral im Übungskatalog. Hier änderst du nur die Trainingsvorgaben.</p><div id="editor-rows">${planEditorRows.map((exercise,index)=>`<fieldset class="editor-row" data-editor-id="${exercise.id}"><legend><strong>${escapeHtml(exercise.name)}</strong></legend><div class="editor-fields"><label>Sätze<input data-field="sets" type="number" min="1" max="30" step="1" required value="${exercise.sets}"></label><label>Wdh. / Bereich<input data-field="repetitions" required maxlength="11" placeholder="10–12" value="${escapeHtml(exercise.repetitions)}"></label><label>Einheit<select data-field="unit">${['Wdh.','m','s'].map(unit=>`<option ${unit===exercise.unit?'selected':''}>${unit}</option>`).join('')}</select></label><label>Pause<input data-field="rest" required maxlength="60" value="${escapeHtml(exercise.rest)}"></label></div><label>Ausführung / Hinweis<input data-field="guidance" maxlength="300" value="${escapeHtml(exercise.guidance)}"></label><div class="button-row editor-row-actions"><button type="button" class="small-button" data-editor-action="up" ${index===0?'disabled':''} aria-label="Übung ${index+1} nach oben">↑ Nach oben</button><button type="button" class="small-button" data-editor-action="down" ${index===planEditorRows.length-1?'disabled':''} aria-label="Übung ${index+1} nach unten">↓ Nach unten</button><button type="button" class="text-button" data-editor-action="remove">Entfernen</button></div></fieldset>`).join('')}</div><label>Vorhandene Übung hinzufügen<select id="editor-add-exercise"><option value="">Übung wählen</option>${Object.values(state.exerciseCatalog).filter(entry=>!entry.archived&&!planEditorRows.some(exercise=>exercise.id===entry.id)).sort((first,second)=>first.name.localeCompare(second.name,'de')).map(entry=>`<option value="${escapeHtml(entry.id)}">${escapeHtml(entry.name)}</option>`).join('')}</select></label><button type="button" class="secondary-button" data-editor-action="add">+ Aus Katalog hinzufügen</button><p class="small muted">Neue Übungen und Muskelzuordnungen legst du im Übungskatalog an.</p><label class="editor-scope">Änderungen übernehmen für<select id="editor-scope"><option value="current">Nur ${phase.name}</option><option value="all">Alle Kraftarten von ${split.name}</option></select></label><p class="small muted">Bei „alle Kraftarten“ werden nur geänderte Felder übertragen. Kraftartspezifische Vorgaben und Übungen bleiben ansonsten erhalten.</p><p id="editor-error" class="warning small" role="alert"></p></div><div class="dialog-footer"><button type="button" class="text-button" data-editor-action="reset">Standard wiederherstellen</button><div class="button-row"><button type="button" class="secondary-button" data-editor-action="cancel">Abbrechen</button><button class="primary-button" type="submit">Speichern</button></div></div></form>`;
  byId('editor-scope').value=planEditorScope;editorDialog.querySelector('.dialog-body').scrollTop=scrollPosition;
}
let planEditorScope='current';
function collectEditorRows(){
  planEditorScope=byId('editor-scope').value;
  return [...byId('editor-rows').querySelectorAll('[data-editor-id]')].map(row=>{
    const value=field=>row.querySelector(`[data-field="${field}"]`).value;
    const exercise=planEditorRows.find(item=>item.id===row.dataset.editorId);
    return {id:exercise.id,name:exercise.name,sets:Number(value('sets')),repetitions:value('repetitions'),unit:value('unit'),rest:value('rest'),guidance:value('guidance')};
  });
}
function handlePlanEditorClick(event){
  if(event.target.closest('#edit-plan')){planEditorRows=planSnapshot(getExercises(selectedSplitId,selectedPhaseId));planEditorScope='current';renderEditor();openManagedDialog(byId('plan-editor-dialog'));return;}
  const button=event.target.closest('[data-editor-action]');if(!button)return;
  const action=button.dataset.editorAction;
  if(action==='cancel'){byId('plan-editor-dialog').close();planEditorRows=null;return;}
  planEditorRows=collectEditorRows();
  if(action==='reset'){
    if(!confirm('Standard für den ausgewählten Geltungsbereich wiederherstellen? Gespeicherte Einheiten bleiben erhalten.'))return;
    for(const phase of TRAINING_PLAN.phases)if(planEditorScope==='all'||phase.id===selectedPhaseId)delete state.planOverrides[PLAN_KEY(selectedSplitId,phase.id)];
    finishPlanEdit();return;
  }
  if(action==='add'){
    if(planEditorRows.length>=50)return;
    const entry=state.exerciseCatalog[byId('editor-add-exercise').value];if(!entry||entry.archived||planEditorRows.some(exercise=>exercise.id===entry.id))return;
    planEditorRows.push({id:entry.id,name:entry.name,sets:3,repetitions:'10–12',rest:'2 min',unit:entry.unit,guidance:''});
  }else{
    const index=planEditorRows.findIndex(exercise=>exercise.id===button.closest('[data-editor-id]').dataset.editorId);
    if(action==='remove')planEditorRows.splice(index,1);
    if(action==='up'&&index>0)[planEditorRows[index-1],planEditorRows[index]]=[planEditorRows[index],planEditorRows[index-1]];
    if(action==='down'&&index<planEditorRows.length-1)[planEditorRows[index+1],planEditorRows[index]]=[planEditorRows[index],planEditorRows[index+1]];
  }
  renderEditor();if(action==='add')byId('editor-rows').lastElementChild.querySelector('[data-field="sets"]').focus();
}
function savePlanEditor(event){
  event.preventDefault();
  try{
    const edited=validateExerciseList(collectEditorRows());
    const original=planSnapshot(getExercises(selectedSplitId,selectedPhaseId));
    const updates={};
    for(const phase of TRAINING_PLAN.phases){
      if(phase.id===selectedPhaseId)updates[PLAN_KEY(selectedSplitId,phase.id)]=edited;
      else if(planEditorScope==='all')updates[PLAN_KEY(selectedSplitId,phase.id)]=validateExerciseList(applySharedEdits(original,edited,planSnapshot(getExercises(selectedSplitId,phase.id))));
    }
    Object.assign(state.planOverrides,updates);finishPlanEdit();
  }catch(error){byId('editor-error').textContent=error.message;}
}
function finishPlanEdit(){if(byId('plan-editor-dialog').open)byId('plan-editor-dialog').close();planEditorRows=null;persistState();renderPlan();renderPrintPlan();renderAll();}
function setPerformanceText(sets,unit){
  return sets.map(set=>`${set.repetitions} ${unit}${set.weight!==''?' · '+Number(set.weight).toLocaleString('de-DE')+' kg':''}${set.rir!==''?' · RIR '+set.rir:''}`).join(' / ');
}
function adviceMarkup(history,exercise,phaseId){
  const advice=progressionAdvice(history,exercise,phaseId);
  return `${advice.previous?`<p class="small previous-performance"><strong>${escapeHtml(advice.previous.date)}:</strong> ${escapeHtml(setPerformanceText(advice.previous.sets,exercise.unit))}</p>`:''}<p class="small muted">${escapeHtml(advice.message)}</p>${advice.record?'<p class="small"><strong>Neuer dokumentierter Wiederholungsrekord bei gleicher Last und Satzanzahl.</strong></p>':''}`;
}
function sessionAdviceMarkup(exercise,variant){
  const history=comparableExerciseHistory(completedSessions(editingDate),draft.split,draft.phase,exercise,variant);
  return adviceMarkup(history,exercise.id==='decline'&&variant==='dips'&&exercise.repetitions==='5–6'?{...exercise,repetitions:'5–7'}:exercise,draft.phase);
}
function renderPlanProgression(){
  const history=completedSessions(dateKey(new Date(new Date().getFullYear(),new Date().getMonth(),new Date().getDate()+1)));
  const exercises=getExercises(selectedSplitId,selectedPhaseId);
  byId('plan-progression').innerHTML=`<details class="plan-card progression-details"><summary>Leistungsvergleich · ${getSplit(selectedSplitId).name} · ${getPhase(selectedPhaseId).name}</summary><p class="small muted">Nur dokumentierte Arbeitssätze. Empfehlungen vergleichen dieselbe Übung, Variante und Kraftart. Technik und tatsächliche Reserve selbst prüfen.</p>${exercises.map(exercise=>exercise.id==='decline'?['decline','dips'].map(variant=>`<div class="progression-item"><strong>${variant==='dips'?'Dips':'Erhöhte Liegestütze'}</strong>${adviceMarkup(comparableExerciseHistory(history,selectedSplitId,selectedPhaseId,exercise,variant),variant==='dips'&&exercise.repetitions==='5–6'?{...exercise,repetitions:'5–7'}:exercise,selectedPhaseId)}</div>`).join(''):`<div class="progression-item"><strong>${escapeHtml(exercise.name)}</strong>${adviceMarkup(comparableExerciseHistory(history,selectedSplitId,selectedPhaseId,exercise,'decline'),exercise,selectedPhaseId)}</div>`).join('')}</details>`;
}
