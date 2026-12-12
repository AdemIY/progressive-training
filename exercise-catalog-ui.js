'use strict';
let catalogSelectedId='';
let catalogMode='add';
let catalogAssignmentDraft={};
let catalogActiveVariant='decline';
let catalogDirtyVariants=new Set();
function initializeExerciseCatalogUI(){
  byId('plan-detail').addEventListener('click',event=>{
    if(event.target.closest('#add-catalog-exercise'))openExerciseCatalog('add');
    if(event.target.closest('#manage-exercise-catalog'))openExerciseCatalog('manage');
  });
  const dialog=byId('exercise-catalog-dialog');
  dialog.addEventListener('click',event=>{
    const button=event.target.closest('button[data-catalog-action]');if(!button)return;
    const action=button.dataset.catalogAction;
    if(action==='close'){dialog.close();return;}
    if(action==='new'){catalogSelectedId='';renderCatalogDetail(true);return;}
    if(action==='archive'){archiveCatalogExercise();return;}
    if(action==='select'){catalogSelectedId=button.dataset.id;renderCatalogDetail();return;}
  });
  dialog.addEventListener('input',event=>{
    if(event.target.id==='catalog-search')renderCatalogList();
    if(event.target.id==='catalog-name')renderCatalogSimilar();
  });
  dialog.addEventListener('change',event=>{
    if(event.target.matches('[data-catalog-muscle]'))catalogDirtyVariants.add(catalogActiveVariant);
    if(event.target.id==='catalog-variant'){collectCatalogMuscles();catalogActiveVariant=event.target.value;renderCatalogMuscles();}
    if(event.target.matches('[data-catalog-target]'))setCatalogTargetEnabled(event.target.closest('fieldset'),event.target.checked);
  });
  dialog.addEventListener('submit',saveCatalogExercise);
}
function openExerciseCatalog(mode){
  catalogMode=mode;catalogSelectedId='';
  byId('catalog-search').value='';
  byId('catalog-title').textContent=mode==='add'?'Übung hinzufügen':'Übungskatalog';
  byId('catalog-detail').replaceChildren();
  byId('catalog-save').disabled=true;
  byId('catalog-error').textContent='';
  renderCatalogList();openManagedDialog(byId('exercise-catalog-dialog'));
}
function renderCatalogList(){
  const query=catalogNameKey(byId('catalog-search').value);
  const entries=Object.values(state.exerciseCatalog).filter(entry=>(catalogMode==='manage'||!entry.archived)&&catalogNameKey(entry.name).includes(query)).sort((first,second)=>first.name.localeCompare(second.name,'de'));
  const target=byId('catalog-list');target.replaceChildren();
  for(const entry of entries){
    const button=document.createElement('button');button.type='button';button.className='secondary-button catalog-choice';button.dataset.catalogAction='select';button.dataset.id=entry.id;
    button.textContent=entry.name+(entry.archived?' · Archiviert':'');button.setAttribute('aria-pressed',String(entry.id===catalogSelectedId));target.append(button);
  }
  if(!entries.length)target.textContent='Keine passende Übung gefunden.';
}
function setCatalogTargetEnabled(fieldset,enabled){
  const parameters=fieldset.querySelector('[data-target-parameters]');parameters.hidden=!enabled;
  for(const input of parameters.querySelectorAll('input'))input.disabled=!enabled;
}
function renderCatalogDetail(isNew=false){
  const definition=isNew?{name:'',unit:'Wdh.',archived:false}:state.exerciseCatalog[catalogSelectedId];
  if(!definition)return;
  catalogAssignmentDraft={};catalogActiveVariant='decline';catalogDirtyVariants=new Set();
  byId('catalog-error').textContent='';byId('catalog-save').disabled=false;renderCatalogList();
  const detail=byId('catalog-detail');
  detail.innerHTML='<div class="editor-row"><label>Übungsname<input id="catalog-name" maxlength="150" required></label><p id="catalog-similar" class="small muted"></p><label>Standard-Messgröße<select id="catalog-unit"><option>Wdh.</option><option>m</option><option>s</option></select></label><p class="small muted">Messgröße gilt für neue Planzuordnungen; bestehende Vorgaben bleiben unverändert.</p><div id="catalog-variant-container"></div><div id="catalog-muscle-fields"></div></div><div id="catalog-targets"></div>';
  byId('catalog-name').value=definition.name;byId('catalog-unit').value=definition.unit;
  if(catalogSelectedId==='decline')byId('catalog-variant-container').innerHTML='<label>Muskelzuordnung für Variante<select id="catalog-variant"><option value="decline">Erhöhte Liegestütze</option><option value="dips">Dips</option></select></label>';
  renderCatalogMuscles();
  const targetContainer=byId('catalog-targets');
  if(definition.archived){targetContainer.textContent='Archiviert – zur Verwendung zuerst reaktivieren.';}
  else{
    const heading=document.createElement('h3');heading.textContent='Trainingsplänen hinzufügen';targetContainer.append(heading);
    for(const split of TRAINING_PLAN.splits)for(const phase of TRAINING_PLAN.phases){
      const existing=getExercises(split.id,phase.id).find(exercise=>exercise.id===catalogSelectedId);
      const fieldset=document.createElement('fieldset');fieldset.className='editor-row catalog-target';fieldset.dataset.split=split.id;fieldset.dataset.phase=phase.id;
      fieldset.innerHTML='<label class="catalog-target-label"><input type="checkbox" data-catalog-target> '+escapeHtml(split.name+' · '+phase.name)+'</label><div class="editor-fields" data-target-parameters><label>Sätze<input data-target-field="sets" type="number" min="1" max="30" value="3"></label><label>Wdh. / m / s<input data-target-field="repetitions" maxlength="11" value="10–12"></label><label>Pause<input data-target-field="rest" maxlength="60" value="2 min"></label><label>Hinweis<input data-target-field="guidance" maxlength="300"></label></div>';
      const checkbox=fieldset.querySelector('input[type=checkbox]');
      checkbox.checked=Boolean(existing)||catalogMode==='add'&&split.id===selectedSplitId&&phase.id===selectedPhaseId;
      checkbox.disabled=Boolean(existing);
      if(existing){setCatalogTargetEnabled(fieldset,false);fieldset.querySelector('label').append(' · Bereits enthalten (im Trainingsplan bearbeiten)');}
      else{
        setCatalogTargetEnabled(fieldset,checkbox.checked);
        if(phase.id==='MK'){fieldset.querySelector('[data-target-field="repetitions"]').value='3–5';fieldset.querySelector('[data-target-field="rest"]').value='3 min';}
        if(phase.id==='EK'){fieldset.querySelector('[data-target-field="repetitions"]').value='3';fieldset.querySelector('[data-target-field="rest"]').value='3 min';}
      }
      targetContainer.append(fieldset);
    }
    const note=document.createElement('p');note.className='small muted';note.textContent='Vorgaben je Plan prüfen und an die Übung anpassen. Bereits enthaltene Übungen werden nicht doppelt hinzugefügt.';targetContainer.append(note);
  }
  if(!isNew){
    const archive=document.createElement('button');archive.type='button';archive.className='text-button';archive.dataset.catalogAction='archive';archive.textContent=definition.archived?'Übung reaktivieren':'Übung archivieren';detail.append(archive);
  }else byId('catalog-name').focus();
}
function renderCatalogSimilar(){
  const name=byId('catalog-name').value,duplicate=catalogDuplicateName(state.exerciseCatalog,name,catalogSelectedId),similar=catalogSimilarNames(state.exerciseCatalog,name,catalogSelectedId);
  byId('catalog-similar').textContent=duplicate?'Bereits vorhanden: '+duplicate.name:similar.length?'Ähnliche Übungen: '+similar.map(entry=>entry.name).join(', '):'';
}
function catalogCurrentAssignment(){
  const entry=state.exerciseCatalog[catalogSelectedId];
  if(!entry)return {primary:[],secondary:[]};
  const variant=catalogActiveVariant,key=catalogMuscleKey(entry,variant);
  if(Object.hasOwn(state.settings.muscleAssignments,key))return state.settings.muscleAssignments[key];
  const legacy=Object.entries(state.settings.muscleAssignments).filter(([oldKey])=>{try{const parts=JSON.parse(oldKey);return parts.length===4&&parts[1]===entry.id&&(entry.id!=='decline'||parts[3]===variant);}catch{return false;}});
  if(legacy.length&&legacy.every(([,assignment])=>JSON.stringify(assignment)===JSON.stringify(legacy[0][1])))return legacy[0][1];
  const original=TRAINING_PLAN.splits.flatMap(split=>split.exercises).find(exercise=>exercise.id===entry.id&&exercise.name===entry.name);
  const preset=original?DEFAULT_MUSCLE_ASSIGNMENTS[entry.id==='decline'&&variant==='dips'?'dips':entry.id]:null;
  return preset?{primary:preset[0],secondary:preset[1]}:{primary:[],secondary:[]};
}
function collectCatalogMuscles(){
  const assignment={primary:[],secondary:[]};
  for(const select of byId('catalog-muscle-fields').querySelectorAll('select')){
    if(select.value==='primary')assignment.primary.push(select.dataset.catalogMuscle);
    if(select.value==='secondary')assignment.secondary.push(select.dataset.catalogMuscle);
  }
  catalogAssignmentDraft[catalogActiveVariant]=assignment;
}
function renderCatalogMuscles(){
  const target=byId('catalog-muscle-fields'),assignment=catalogAssignmentDraft[catalogActiveVariant]??catalogCurrentAssignment();
  target.innerHTML='<h3>Muskelgruppen</h3><p class="small muted">Mehrfachauswahl möglich; pro Muskel nur eine Zuordnung. Keine Auswahl lässt eine Übung unzugeordnet.</p>'+MUSCLE_GROUPS.map(muscle=>'<label class="muscle-editor-row"><span>'+escapeHtml(muscle)+'</span><select data-catalog-muscle="'+escapeHtml(muscle)+'"><option value="none">–</option><option value="primary" '+(assignment.primary.includes(muscle)?'selected':'')+'>Hauptmuskel</option><option value="secondary" '+(assignment.secondary.includes(muscle)?'selected':'')+'>Nebenmuskel</option></select></label>').join('');
}
function saveCatalogExercise(event){
  event.preventDefault();
  try{
    if(!byId('catalog-name'))return;
    const name=byId('catalog-name').value.trim(),unit=byId('catalog-unit').value;
    if(!name||name.length>150||!catalogNameKey(name))throw Error('Bitte einen gültigen Übungsnamen eingeben.');
    const duplicate=catalogDuplicateName(state.exerciseCatalog,name,catalogSelectedId);
    if(duplicate)throw Error('Diese Übung existiert bereits: '+duplicate.name);
    const previous=state.exerciseCatalog[catalogSelectedId],id=previous?.id??('custom-'+(globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2)));
    const definition={id,name,unit,archived:previous?.archived??false,renamed:Boolean(previous?.renamed||previous&&name!==previous.name)};
    const targets=[...byId('catalog-targets').querySelectorAll('fieldset')].filter(fieldset=>{const checkbox=fieldset.querySelector('[data-catalog-target]');return checkbox.checked&&!checkbox.disabled;}).map(fieldset=>{
      const value=field=>fieldset.querySelector('[data-target-field="'+field+'"]').value;
      return {splitId:fieldset.dataset.split,phaseId:fieldset.dataset.phase,sets:Number(value('sets')),repetitions:value('repetitions'),rest:value('rest'),guidance:value('guidance')};
    });
    if(catalogMode==='add'&&!targets.length&& !previous)throw Error('Bitte mindestens einen Trainingsplan auswählen.');
    const nextOverrides=catalogAddToPlans(state.planOverrides,definition,targets,getExercises);
    collectCatalogMuscles();
    state.exerciseCatalog[id]=definition;state.planOverrides=nextOverrides;
    for(const [variant,assignment] of Object.entries(catalogAssignmentDraft))if(!previous||catalogDirtyVariants.has(variant))state.settings.muscleAssignments[catalogMuscleKey(definition,variant)]=assignment;
    persistState();byId('exercise-catalog-dialog').close();renderPlan();renderPrintPlan();renderAll();
  }catch(error){byId('catalog-error').textContent=error.message;}
}
function archiveCatalogExercise(){
  const entry=state.exerciseCatalog[catalogSelectedId];if(!entry)return;
  if(!entry.archived){
    if(!confirm('Aus allen zukünftigen Plänen entfernen und archivieren? Gespeicherte Einheiten bleiben erhalten.'))return;
    state.planOverrides=catalogArchivePlans(state.planOverrides,entry.id,getExercises);
  }
  entry.archived=!entry.archived;persistState();byId('exercise-catalog-dialog').close();renderPlan();renderPrintPlan();renderAll();
}
