'use strict';
// Pure analytics: only completed sessions, documented work sets and comparable protocols.
const MUSCLE_GROUPS = ['Brust','Vordere Schulter','Seitliche Schulter','Hintere Schulter','Trizeps','Latissimus','Mittlerer Rücken','Oberer Trapez','Bizeps','Unterarme','Core','Quadrizeps','Beinbeuger','Gesäß','Waden','Schienbein','Unterer Rücken'];
const DEFAULT_MUSCLE_ASSIGNMENTS = {
  pushup:[['Brust'],['Trizeps','Vordere Schulter','Core']],
  decline:[['Brust'],['Trizeps','Vordere Schulter','Core']],
  dips:[['Brust','Trizeps'],['Vordere Schulter']],
  pike:[['Vordere Schulter'],['Trizeps','Seitliche Schulter','Core']],
  lateral:[['Seitliche Schulter'],[]], triceps:[['Trizeps'],[]],
  pullup:[['Latissimus'],['Bizeps','Unterarme','Mittlerer Rücken']],
  chinup:[['Latissimus','Bizeps'],['Unterarme','Mittlerer Rücken']],
  row:[['Mittlerer Rücken','Latissimus'],['Bizeps','Hintere Schulter','Unterarme']],
  rear:[['Hintere Schulter'],['Mittlerer Rücken']], shrug:[['Oberer Trapez'],['Unterarme']],
  core:[['Core'],['Unterarme']], squat:[['Quadrizeps','Gesäß'],['Core','Unterer Rücken']],
  'squat-extra':[['Quadrizeps','Gesäß'],['Core','Unterer Rücken']],
  sled:[['Quadrizeps','Gesäß'],['Waden','Core']], legcurl:[['Beinbeuger'],[]],
  calf:[['Waden'],[]], back:[['Unterer Rücken'],['Gesäß','Beinbeuger']]
};
function analyticsExerciseKey(splitId, exercise, variant) {
  return JSON.stringify([splitId,exercise.id,typeof catalogAnalyticsName==='function'?catalogAnalyticsName(exercise):exercise.name,exercise.id==='decline'?variant==='dips'?'dips':'decline':'']);
}
function analyticsExerciseName(exercise, variant) {
  return exercise.id==='decline'?(variant==='dips'?'Dips':'Erhöhte Liegestütze'):exercise.name;
}
function analyticsLoad(set) {
  return set.weight!=='' && set.weight!=null && Number.isFinite(Number(set.weight)) && Number(set.weight)>=0 ? Number(set.weight):null;
}
function analyticsReserve(set) {
  return set.rir!=='' && set.rir!=null && Number.isFinite(Number(set.rir)) ? Number(set.rir):null;
}
function analyticsRecords(history) {
  return history.filter(([,session])=>session.status==='done').flatMap(([date,session])=>(session.planSnapshot??[]).flatMap(exercise=>{
    const record = session.exercises?.[exercise.id];
    const {sets: plannedSets, extraSets} = groupWorkSets(record?.sets ?? [], exercise.sets);
    const sets = [...plannedSets, ...extraSets];
    if (!sets.length) return [];
    return [{date,plannedSets,splitId:session.split,phaseId:session.phase,exercise,sets,key:analyticsExerciseKey(session.split,exercise,record.variant),name:analyticsExerciseName(exercise,record.variant),variant:record.variant}];
  })).sort((first,second)=>first.date.localeCompare(second.date));
}
function analyticsCatalog(records, plans) {
  const catalog=new Map();
  for(const {splitId,phaseId,exercise} of plans)for(const variant of exercise.id==='decline'?['decline','dips']:['']){
    const key=analyticsExerciseKey(splitId,exercise,variant);
    catalog.set(key,{key,name:analyticsExerciseName(exercise,variant),splitId,exercise,variant});
  }
  for(const record of records)if(!catalog.has(record.key))catalog.set(record.key,{key:record.key,name:record.name,splitId:record.splitId,exercise:record.exercise,variant:record.variant});
  return [...catalog.values()];
}
function analyticsExplosive(record) {
  return isExplosiveExercise(record.phaseId, record.exercise);
}
function analyticsProtocolKey(exercise, comparison) {
  return JSON.stringify([exercise.rest, exercise.guidance, exercise.sets, exercise.repetitions, exercise.unit, ...comparison]);
}

// Keep observations separate from eligible records. Include known loads in the
// same log so a later zero does not hide earlier sessions with an unknown load.
function documentedSeries(records, exerciseKey, phaseId, period) {
  if (period.future) return [];
  const groups = new Map();
  const total = sets => sets.reduce((sum, set) => sum + Number(set.repetitions), 0);
  for (const record of records) {
    if (record.key !== exerciseKey || record.phaseId !== phaseId ||
        record.date < period.start || record.date > period.end || analyticsExplosive(record)) continue;
    const {exercise, plannedSets} = record;
    if (plannedSets.length !== exercise.sets) continue;
    const key = analyticsProtocolKey(exercise, ['log']);
    if (!groups.has(key)) {
      groups.set(key, {
        key, documented: true, unit: exercise.unit, points: [],
        label: 'Protokoll · ' + exercise.sets + ' × ' + exercise.repetitions + ' ' + exercise.unit + ' · ' + exercise.rest + ' Pause'
      });
    }
    const missingLoad = plannedSets.some(set => analyticsLoad(set) === null);
    const load = uniformLoad(plannedSets);
    const strength = isStrengthExercise(phaseId, exercise);
    const missingReserve = strength && plannedSets.some(set => analyticsReserve(set) === null);
    groups.get(key).points.push({
      date: record.date, value: total(plannedSets), overall: total(record.sets), load, missingLoad,
      mixedLoad: !missingLoad && load === null,
      missingReserve,
      requiresLog: missingLoad || missingReserve || (!strength && load === null)
    });
  }
  return [...groups.values()].filter(group => group.points.some(point => point.requiresLog))
    .sort((first, second) => second.points.at(-1).date.localeCompare(first.points.at(-1).date));
}

function analyticsSeries(records, exerciseKey, phaseId) {
  const groups=new Map();
  function add(record, comparison, label, unit, value) {
    const key = analyticsProtocolKey(record.exercise, comparison);
    if(!groups.has(key))groups.set(key,{key,label:`${label} · ${record.exercise.rest} Pause · Plan ${record.exercise.sets} × ${record.exercise.repetitions}`,unit,points:[]});
    const points=groups.get(key).points,previous=points.at(-1);
    if(previous?.date===record.date)previous.value=Math.max(previous.value,value);
    else points.push({date:record.date,value});
  }
  for(const record of records.filter(item=>item.key===exerciseKey&&item.phaseId===phaseId)){
    if(analyticsExplosive(record))continue;
    const {exercise, plannedSets} = record;
    if(phaseId==='MK'&&exercise.unit==='Wdh.'){
      // Best documented load at exactly the same repetition count and reserve.
      for(const set of plannedSets){const load=analyticsLoad(set),reserve=analyticsReserve(set);if(load===null||reserve===null)continue;
        const repetitions=Number(set.repetitions);
        add(record,['load',repetitions,reserve],`${repetitions} Wdh. · RIR ${reserve}`,'kg',load);
      }
    }else{
      const load = uniformLoad(plannedSets);
      if (load === null || plannedSets.length !== exercise.sets) continue;
      const total = plannedSets.reduce((sum, set) => sum + Number(set.repetitions), 0);
      add(record, ['total', load, plannedSets.length], plannedSets.length + ' Plansätze · ' + load.toLocaleString('de-DE') + ' kg', exercise.unit, total);
    }
  }
  return [...groups.values()].map(group=>{
    let best=-Infinity;
    return {...group,points:group.points.map((point,index)=>{const personalRecord=index>0&&point.value>best;best=Math.max(best,point.value);return {...point,personalRecord};})};
  }).sort((first,second)=>second.points.length-first.points.length||second.points.at(-1).date.localeCompare(first.points.at(-1).date));
}
function analyticsFrequency(history,start,end,splits) {
  const counts=Object.fromEntries(splits.map(split=>[split.id,0]));
  for(const [date,session] of history)if(session.status==='done'&&date>=start&&date<=end&&Object.hasOwn(counts,session.split))counts[session.split]++;
  return splits.map(split=>({name:split.name,count:counts[split.id],goal:split.goal}));
}
function sanitizeMuscleAssignments(value) {
  const result={};
  if(!value||typeof value!=='object'||Array.isArray(value))return result;
  for(const [key,assignment] of Object.entries(value)){
    if(!key.startsWith('[')||key.length>1000||!assignment||!Array.isArray(assignment.primary)||!Array.isArray(assignment.secondary))continue;
    const primary=[...new Set(assignment.primary.filter(muscle=>MUSCLE_GROUPS.includes(muscle)))];
    const secondary=[...new Set(assignment.secondary.filter(muscle=>MUSCLE_GROUPS.includes(muscle)&&!primary.includes(muscle)))];
    result[key]={primary,secondary};
  }
  return result;
}
function analyticsMuscleAssignment(item,assignments,defaults) {
  const centralKey=JSON.stringify([item.exercise.id,item.exercise.id==='decline'&&item.variant==='dips'?'dips':'']);
  if(Object.hasOwn(assignments,centralKey)){const entry=assignments[centralKey];return entry.primary.length||entry.secondary.length?entry:null;}
  const legacyKey=JSON.stringify([item.splitId,item.exercise.id,item.exercise.name,item.exercise.id==='decline'?item.variant==='dips'?'dips':'decline':'']);
  if(Object.hasOwn(assignments,legacyKey))return assignments[legacyKey];
  if(Object.hasOwn(assignments,item.key))return assignments[item.key];
  // Renamed/custom exercises must be assigned explicitly rather than guessed.
  const original=defaults.find(exercise=>exercise.id===item.exercise.id&&(exercise.name===item.exercise.name||(typeof catalogRenamedExercise==='function'&&catalogRenamedExercise(exercise.id))));
  if(!original)return null;
  const preset=DEFAULT_MUSCLE_ASSIGNMENTS[item.exercise.id==='decline'&&item.variant==='dips'?'dips':item.exercise.id];
  return preset?{primary:preset[0],secondary:preset[1]}:null;
}
function analyticsMuscleVolume(records,start,end,assignments,defaults) {
  const totals=Object.fromEntries(MUSCLE_GROUPS.map(muscle=>[muscle,{primary:0,secondary:0}]));
  const unknown=new Map();let totalSets=0;
  for(const record of records.filter(item=>item.date>=start&&item.date<=end)){
    const count=record.sets.length;totalSets+=count;
    const assignment=analyticsMuscleAssignment(record,assignments,defaults);
    if(!assignment){const previous=unknown.get(record.key);unknown.set(record.key,{key:record.key,name:record.name,count:(previous?.count??0)+count});continue;}
    for(const muscle of assignment.primary)totals[muscle].primary+=count;
    for(const muscle of assignment.secondary)totals[muscle].secondary+=count;
  }
  return {totalSets,unknown:[...unknown.values()],muscles:MUSCLE_GROUPS.map(name=>({name,...totals[name]}))};
}
