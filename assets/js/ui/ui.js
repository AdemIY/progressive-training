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
  byId('plan-detail').addEventListener('click',event=>{
    if(event.target.closest('#edit-plan'))byId('plan-editor-dialog').dispatchEvent(new CustomEvent('training-plan-open'));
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
  byId('plan-progression').innerHTML=`<details class="plan-card progression-details"><summary>Leistungsvergleich · ${getSplit(selectedSplitId).name} · ${getPhase(selectedPhaseId).name}</summary><p class="small muted">Nur dokumentierte Arbeitssätze. Empfehlungen vergleichen dieselbe Übung, Variante und Kraftart. Technik und tatsächliche Reserve selbst prüfen.</p>${exercises.map(exercise=>exercise.id==='decline'?['decline','dips'].map(variant=>`<div class="progression-item"><strong>${variant==='dips'?'Dips':'Erhöhte Liegestütze'}</strong>${adviceMarkup(comparableExerciseHistory(history,selectedSplitId,selectedPhaseId,exercise,variant),variant==='dips'&&exercise.repetitions==='5–6'?{...exercise,repetitions:'5–7'}:exercise,selectedPhaseId)}</div>`).join(''):`<div class="progression-item"><strong>${escapeHtml(exercise.name)}</strong>${adviceMarkup(comparableExerciseHistory(history,selectedSplitId,selectedPhaseId,exercise,'decline'),exercise,selectedPhaseId)}</div>`).join('')}</details>`;
}
