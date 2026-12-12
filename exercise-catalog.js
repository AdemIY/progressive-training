'use strict';
// Central definitions use stable IDs. Never mutate historical training snapshots.
function catalogValidId(id){return typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id)&&!['__proto__','constructor','prototype'].includes(id);}
function catalogNameKey(name){return name.normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');}
function migrateExerciseCatalog(candidate){
  const catalog=Object.create(null);
  function register(exercise){
    if(catalogValidId(exercise.id)&&!Object.hasOwn(catalog,exercise.id))catalog[exercise.id]={id:exercise.id,name:exercise.name,unit:exercise.unit||'Wdh.',archived:false,renamed:false};
  }
  for(const list of Object.values(candidate.planOverrides??{}))for(const exercise of list)register(exercise);
  for(const split of TRAINING_PLAN.splits)for(const exercise of split.exercises)register(exercise);
  for(const session of Object.values(candidate.sessions??{}))for(const exercise of session.planSnapshot??[])register(exercise);
  for(const [id,entry] of Object.entries(candidate.exerciseCatalog??{})){
    if(!catalogValidId(id)||!entry||typeof entry.name!=='string'||!entry.name.trim()||entry.name.length>150||!['Wdh.','m','s'].includes(entry.unit))continue;
    catalog[id]={id,name:entry.name.trim(),unit:entry.unit,archived:entry.archived===true,renamed:entry.renamed===true};
  }
  return catalog;
}
function catalogResolveExercise(exercise,catalog){
  const entry=catalog?.[exercise.id];
  // Preserve any pre-existing V4 plan-specific name until the user explicitly renames it centrally.
  return entry?.renamed?{...exercise,name:entry.name}:exercise;
}
function catalogRenamedExercise(id){return typeof state!=='undefined'&&state.exerciseCatalog?.[id]?.renamed===true;}
function catalogAnalyticsName(exercise){return catalogRenamedExercise(exercise.id)?state.exerciseCatalog[exercise.id].name:exercise.name;}
function catalogMuscleKey(exercise,variant){return JSON.stringify([exercise.id,exercise.id==='decline'&&variant==='dips'?'dips':'']);}
function catalogDuplicateName(catalog,name,excludedId=''){
  const key=catalogNameKey(name);if(!key)return null;
  return Object.values(catalog).find(entry=>entry.id!==excludedId&&catalogNameKey(entry.name)===key);
}
function catalogSimilarNames(catalog,name,excludedId=''){
  const key=catalogNameKey(name);if(key.length<3)return [];
  function distance(first,second){
    let row=Array.from({length:second.length+1},(_,index)=>index);
    for(let i=1;i<=first.length;i++){const next=[i];for(let j=1;j<=second.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+Number(first[i-1]!==second[j-1]));row=next;}
    return row.at(-1);
  }
  return Object.values(catalog).filter(entry=>entry.id!==excludedId&&distance(catalogNameKey(entry.name),key)<=2).slice(0,5);
}
function catalogAddToPlans(overrides,definition,targets,readPlan){
  if(definition.archived&&targets.length)throw Error('Archivierte Übung zuerst wieder aktivieren.');
  const changes={},seen=new Set();
  for(const target of targets){
    const key=PLAN_KEY(target.splitId,target.phaseId);
    if(!getSplit(target.splitId)||!getPhase(target.phaseId)||seen.has(key))throw Error('Ungültiger Trainingsplan.');
    seen.add(key);
    const list=planSnapshot(readPlan(target.splitId,target.phaseId));
    if(list.some(exercise=>exercise.id===definition.id))continue;
    changes[key]=validateExerciseList([...list,{id:definition.id,name:definition.name,unit:definition.unit,sets:target.sets,repetitions:target.repetitions,rest:target.rest,guidance:target.guidance||''}]);
  }
  return {...overrides,...changes};
}
function catalogArchivePlans(overrides,id,readPlan){
  const changes={};
  for(const split of TRAINING_PLAN.splits)for(const phase of TRAINING_PLAN.phases){
    const list=readPlan(split.id,phase.id);
    if(list.some(exercise=>exercise.id===id))changes[PLAN_KEY(split.id,phase.id)]=planSnapshot(list.filter(exercise=>exercise.id!==id));
  }
  return {...overrides,...changes};
}
