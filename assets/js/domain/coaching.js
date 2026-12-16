'use strict';
// Pure domain helpers. No DOM or storage access; recommendations are deliberately conservative.
const PLAN_KEY = (splitId, phaseId) => `${splitId}:${phaseId}`;
function planSnapshot(exercises) {
  return exercises.map(({id,name,sets,repetitions,rest,guidance,unit})=>({id,name,sets,repetitions,rest,guidance,unit}));
}
function validateExerciseList(value) {
  if (!Array.isArray(value) || value.length>50) throw new Error('Ungültige Übungsliste.');
  const ids=new Set();
  return value.map(exercise=>{
    if (!exercise || typeof exercise.id!=='string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(exercise.id) || ['__proto__','constructor','prototype'].includes(exercise.id) || ids.has(exercise.id) || typeof exercise.name!=='string' || !exercise.name.trim() || exercise.name.length>150 || !Number.isInteger(exercise.sets) || exercise.sets<1 || exercise.sets>30 || typeof exercise.repetitions!=='string' || !/^\d{1,4}(?:\s*[-–]\s*\d{1,4})?$/.test(exercise.repetitions) || typeof exercise.rest!=='string' || !exercise.rest.trim() || exercise.rest.length>60 || !['Wdh.','m','s'].includes(exercise.unit) || typeof exercise.guidance!=='string' || exercise.guidance.length>300) throw new Error('Ungültige Übungsvorgabe.');
    const [lower,upper=lower]=exercise.repetitions.split(/[-–]/).map(Number);
    if(lower<1||upper<lower)throw new Error('Ungültiger Wiederholungsbereich.');
    ids.add(exercise.id);return {...planSnapshot([exercise])[0],name:exercise.name.trim(),repetitions:exercise.repetitions.replace(/\s/g,'').replace('-','–')};
  });
}
function applySharedEdits(original,edited,target) {
  const originalById=new Map(original.map(exercise=>[exercise.id,exercise]));
  const targetById=new Map(target.map(exercise=>[exercise.id,exercise]));
  const removed=new Set(original.filter(exercise=>!edited.some(item=>item.id===exercise.id)).map(exercise=>exercise.id));
  const shared=edited.flatMap(exercise=>{
    const previous=originalById.get(exercise.id), other=targetById.get(exercise.id);
    if(!previous)return [other?{...other}:{...exercise}]; // new exercise across all phases
    if(!other)return []; // don't introduce a pre-existing phase-specific exercise into another phase
    const result={...other};
    for(const field of ['name','sets','repetitions','rest','guidance','unit']) if(previous[field]!==exercise[field])result[field]=exercise[field];
    return [result];
  });
  // Preserve exercises that are specific to the target phase, at their former positions.
  const extra=target.filter(exercise=>!originalById.has(exercise.id)&&!removed.has(exercise.id)&&!shared.some(item=>item.id===exercise.id));
  for(const exercise of extra)shared.splice(Math.min(target.findIndex(item=>item.id===exercise.id),shared.length),0,{...exercise});
  return shared;
}
function daysBetween(first,second) {return Math.round((Date.parse(second+'T00:00:00Z')-Date.parse(first+'T00:00:00Z'))/86400000);}
function measuredWorkSets(session) {return Object.values(session.exercises??{}).flatMap(record=>record.sets??[]).filter(set=>set.type==='work' && set.repetitions!=='' && Number(set.repetitions)>0);}
function rankTrainingOptions(splits,history,key,readiness='unknown') {
  const month=key.slice(0,7);
  return splits.map(split=>{
    const splitHistory=history.filter(([date,session])=>date<key&&session.split===split.id);
    const last=splitHistory.at(-1), days=last?daysBetween(last[0],key):null;
    const monthCount=splitHistory.filter(([date])=>date.startsWith(month)).length;
    const recent=splitHistory.filter(([date])=>daysBetween(date,key)<=7);
    const workSets=recent.reduce((sum,[,session])=>sum+measuredWorkSets(session).length,0);
    const lastWork=last?measuredWorkSets(last[1]).length:0;
    const targetDeficit=Math.max(0,1-monthCount/split.goal);
    const eligible=days===null||days>=2;
    // Volume is a weak tie-breaker, not an estimate of muscle recovery. Missing logs incur no penalty.
    const score=(days===null?14:Math.min(days,14))*2+targetDeficit*8-Math.min(workSets,40)*0.08;
    return {splitId:split.id,days,monthCount,goal:split.goal,workSets,lastWork,eligible,score,readiness};
  }).sort((a,b)=>Number(b.eligible)-Number(a.eligible)||b.score-a.score);
}
function isExplosiveExercise(phaseId, exercise) {
  return /explosiv|sprungkniebeugen/i.test(exercise.guidance) ||
    (phaseId === 'EK' && (['pushup','pullup','squat','sled'].includes(exercise.id) || /sprung|schnell/i.test(exercise.guidance)));
}

function isStrengthExercise(phaseId, exercise) {
  return phaseId === 'MK' && exercise.unit === 'Wdh.' && !isExplosiveExercise(phaseId, exercise);
}

function groupWorkSets(sets, plannedCount) {
  // Assign positions before filtering so an extra set never fills a gap in the plan.
  const work = sets.filter(set => set.type === 'work');
  const measured = set => Number.isInteger(Number(set.repetitions)) && Number(set.repetitions) > 0 && Number(set.repetitions) <= 99999;
  const planned = work.slice(0, plannedCount);
  const additional = work.slice(plannedCount);
  return {
    sets: planned.filter(measured),
    positions: planned.flatMap((set, index) => measured(set) ? [index + 1] : []),
    extraSets: additional.filter(measured),
    extraPositions: additional.flatMap((set, index) => measured(set) ? [index + 1] : [])
  };
}

function hasMeasurement(value) {
  return value !== '' && value != null && Number.isFinite(Number(value));
}

function strengthComparison(history, exercise) {
  const prior = history.at(-2);
  if (!prior || !prior.matches || prior.sets.length !== exercise.sets) return '';
  const previousLoad = uniformLoad(prior.sets);
  if (previousLoad === null) return '';
  const latest = history.at(-1);
  const load = uniformLoad(latest.sets);
  const loadText = previousLoad === load ? 'Gleiche Last' :
    previousLoad.toLocaleString('de-DE') + ' → ' + load.toLocaleString('de-DE') + ' kg';
  const changes = field => latest.sets.map((set, index) => Number(set[field]) - Number(prior.sets[index][field]));
  const repetitions = changes('repetitions');
  const sameRepetitions = repetitions.every(change => change === 0);
  const sameOrMore = repetitions.every(change => change >= 0);
  const repetitionText = sameRepetitions ? 'gleiche Wiederholungen' : sameOrMore ? 'mehr Wiederholungen' :
    repetitions.every(change => change <= 0) ? 'weniger Wiederholungen' : 'andere Satzverteilung';
  const summary = loadText + ', ' + repetitionText + '. ';
  if (![...latest.sets, ...prior.sets].every(set => hasMeasurement(set.rir))) {
    return summary + 'RIR fehlt für den Vergleich der Reserve.';
  }
  const reserve = changes('rir');
  const reserveMaintained = reserve.every(change => change >= 0);
  const sameReserve = reserve.every(change => change === 0);
  if (load === previousLoad && sameRepetitions && sameReserve) return summary + 'Gleiche geschätzte Reserve.';
  if (load === previousLoad && sameRepetitions && reserveMaintained) {
    return summary + 'Mehr geschätzte Reserve spricht für möglichen Fortschritt.';
  }
  if (load >= previousLoad && sameOrMore && reserveMaintained) {
    return summary + 'Möglicher Fortschritt bei mindestens gleicher geschätzter Reserve.';
  }
  if (!reserveMaintained) return summary + 'In mindestens einem Satz war die geschätzte Reserve geringer.';
  return summary + 'Kein eindeutiger Kraftvergleich.';
}

function strengthAdvice(history, exercise, result, load) {
  const {sets} = result.previous;
  const upper = Number(exercise.repetitions.split(/[-–]/).at(-1));
  const belowTarget = sets.findIndex(set => Number(set.repetitions) < upper);
  const missingReserve = sets.some(set => !hasMeasurement(set.rir));
  const noReserve = sets.some(set => Number(set.rir) < 1);
  const ready = belowTarget === -1 && !missingReserve && !noReserve;
  const weight = load.toLocaleString('de-DE') + ' kg';
  result.target = 'Ziel für die Steigerung · ' + exercise.sets + ' × ' + upper + ' Wdh. mit mindestens 1 Wdh. Reserve pro Satz.';
  result.comparison = strengthComparison(history, exercise);
  result.stagnation = !ready && !missingReserve && history.length >= 3 && history.slice(-3).every(entry =>
    entry.matches && entry.sets.length === exercise.sets && uniformLoad(entry.sets) === load &&
    entry.sets.every((set, index) => hasMeasurement(set.rir) && Number(set.rir) === Number(sets[index].rir) &&
      Number(set.repetitions) === Number(sets[index].repetitions)));
  if (ready) {
    result.message = load > 0 || /zusatzgewicht|muskelaufbau/i.test(exercise.guidance)
      ? 'Ziel bei ' + weight + ' erreicht. Bei sauberer, schmerzfreier Technik die kleinste verfügbare Laststeigerung prüfen.'
      : 'Ziel mit Körpergewicht erreicht. Eine schwierigere Variante prüfen.';
  } else {
    result.message = 'Last beibehalten (' + weight + ').';
    if (belowTarget !== -1) {
      result.message += ' In Satz ' + (belowTarget + 1) + ' waren es ' + sets[belowTarget].repetitions + ' von ' + upper + ' Wdh.';
      if (sets.some(set => Number(set.repetitions) > upper)) result.message += ' Verteile die Wiederholungen gleichmäßiger.';
    }
    if (missingReserve) result.message += ' RIR fehlt. Reserve je Satz eintragen und Last nicht automatisch steigern.';
    else if (noReserve) result.message += ' Mindestens ein Satz war ohne Reserve.';
    if (result.stagnation) result.message += ' Drei Einheiten mit gleichen Satzwerten. Technik und Erholung prüfen.';
  }
  return result;
}

function comparableExerciseHistory(history,splitId,phaseId,exercise,variant) {
  return history.filter(([,session])=>session.split===splitId&&session.phase===phaseId).flatMap(([date,session])=>{
    const prior=session.planSnapshot?.find(item=>item.id===exercise.id);
    const record=session.exercises?.[exercise.id];
    if(!prior||!record||(exercise.id==='decline'&&record.variant!==variant))return [];
    // A changed prescription or exercise name may represent a different movement or protocol.
    const fields=['sets','repetitions','unit','rest','guidance'];if(typeof catalogRenamedExercise!=='function'||!catalogRenamedExercise(exercise.id))fields.push('name');
    const matches=fields.every(field=>prior[field]===exercise[field]);
    const group = groupWorkSets(record.sets, prior.sets);
    return group.sets.length || group.extraSets.length ? [{date, ...group, matches}] : [];
  });
}
function uniformLoad(sets) {
  if(!sets.length||sets.some(set=>!hasMeasurement(set.weight)))return null;
  const load=Number(sets[0].weight);return sets.every(set=>Number(set.weight)===load)?load:null;
}
function progressionAdvice(history,exercise,phaseId) {
  const last=history.at(-1);if(!last)return {message:'Noch keine erfassten Arbeitssätze für diese Kraftart.',previous:null};
  const load=uniformLoad(last.sets), total=last.sets.reduce((sum,set)=>sum+Number(set.repetitions),0);
  const result={previous:last,message:'Letzte Leistung als Orientierung nutzen.',record:false,stagnation:false};
  if(!last.matches){result.message='Vorgabe wurde geändert. Neue Vergleichsbasis aufbauen.';return result;}
  if (isExplosiveExercise(phaseId, exercise)) {
    result.message = 'Bewegungsqualität und Geschwindigkeit selbst prüfen. Die Satzwerte allein messen keine Explosivkraft.';
    return result;
  }
  const strength = isStrengthExercise(phaseId, exercise);
  if (last.sets.length !== exercise.sets) {
    result.message = last.sets.length + ' von ' + exercise.sets + ' Plansätzen erfasst. Für einen Vergleich fehlen die übrigen Plansätze.';
    return result;
  }
  const endurance = phaseId === 'KA' && exercise.unit === 'Wdh.' && !/muskelaufbau/i.test(exercise.guidance);
  const upper = Number(exercise.repetitions.split(/[-–]/).at(-1));
  if (endurance) {
    const onTarget = last.sets.filter(set => Number(set.repetitions) >= upper).length;
    result.comparison = onTarget + ' von ' + exercise.sets + ' Plansätzen mit mindestens ' + upper + ' Wdh.';
  }
  if (load === null) {
    result.message = last.sets.some(set => !hasMeasurement(set.weight))
      ? 'Gewicht fehlt. Für den Vergleich brauchen alle Plansätze eine einheitliche Last. Bei reinem Körpergewicht trage 0 kg ein.'
      : 'Die Gewichte der Plansätze waren unterschiedlich. Deshalb lässt sich die Summe nicht bei gleicher Last vergleichen.';
    return result;
  }
  const comparable=history.filter(item=>item.matches&&item.sets.length===exercise.sets&&uniformLoad(item.sets)===load);
  const totals=comparable.map(item=>item.sets.reduce((sum,set)=>sum+Number(set.repetitions),0));
  // Keep the entire session together. On ties show the first date the best was achieved.
  if (comparable.length > 1) {
    const bestIndex = totals.indexOf(Math.max(...totals));
    result.best = comparable[bestIndex];
  }
  result.record=totals.length>1&&total>Math.max(...totals.slice(0,-1));
  if (strength) return strengthAdvice(history, exercise, result, load);
  result.stagnation=totals.length>=3&&totals.slice(-3).every(value=>value===total);
  const reached=last.sets.every(set=>Number(set.repetitions)>=upper);
  const reserve=last.sets.every(set=>set.rir!==''&&Number(set.rir)>=1);
  const weighted=/zusatzgewicht|muskelaufbau/i.test(exercise.guidance)||load>0;
  if(exercise.unit!=='Wdh.')result.message='Distanz bzw. Dauer bei gleicher Last und Technik vergleichen; keine automatische Laststeigerung.';
  else if (endurance) {
    result.message = reached
      ? 'Bei gleicher Last und Pause eine weitere saubere Wiederholung in den Plansätzen versuchen, wenn möglich.'
      : 'Bei gleicher Last und Pause eine saubere Wiederholung mehr in einem Plansatz unter ' + upper + ' Wdh. versuchen.';
  }
  else if(reached&&reserve&&weighted)result.message=`Bei sauberer, schmerzfreier Technik: kleinste verfügbare Laststeigerung prüfen (z. B. ${Number((load+1.25).toFixed(2)).toLocaleString('de-DE')}–${Number((load+2.5).toFixed(2)).toLocaleString('de-DE')} kg).`;
  else if(reached&&!reserve)result.message='Obergrenze erreicht. Reserve fehlt oder ist nicht dokumentiert: Last nicht automatisch steigern.';
  else if(reached)result.message='Obergrenze erreicht. Bei Körpergewicht eine schwierigere Variante nur bewusst wählen.';
  else result.message='Last beibehalten; saubere Wiederholungen bis zur Obergrenze aufbauen.';
  if(result.stagnation)result.message+=' Die Summe der Plansätze ist seit drei vergleichbaren Einheiten gleich.';
  return result;
}
