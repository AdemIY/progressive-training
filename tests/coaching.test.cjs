const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const context=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','assets','js','domain','coaching.js'),'utf8'),context);
const exercise={id:'pullup',name:'Klimmzüge',sets:4,repetitions:'3–5',rest:'3 min',unit:'Wdh.',guidance:'Mit Zusatzgewicht'};
const workout=(reps=5,rir='2',weight='5')=>({date:'2026-12-01',matches:true,sets:Array.from({length:4},()=>({type:'work',repetitions:String(reps),rir,weight}))});
test('Progression only when upper bound and RIR are recorded',()=>{
  assert.match(context.progressionAdvice([workout()],exercise,'MK').message,/Laststeigerung/);
  assert.match(context.progressionAdvice([workout(5,'')],exercise,'MK').message,/nicht automatisch steigern/);
  assert.match(context.progressionAdvice([workout(5,'2','')],exercise,'MK').message,/einheitliche Last/);
  assert.match(context.progressionAdvice([workout()],exercise,'EK').message,/Geschwindigkeit/);
});
test('Comparable records and stagnation',()=>{
  assert.equal(context.progressionAdvice([workout(4),workout(5)],exercise,'MK').record,true);
  assert.equal(context.progressionAdvice([workout(4),workout(4),workout(4)],exercise,'MK').stagnation,true);
  assert.equal(context.progressionAdvice([workout(4),workout(5, '2','7')],exercise,'MK').record,false);
});
test('Recent split is deprioritized; missed split prioritized',()=>{
  const splits=[{id:'push',goal:6},{id:'legs',goal:4}];
  const history=[['2026-12-07',{split:'push',exercises:{}}]];
  const ranking=context.rankTrainingOptions(splits,history,'2026-12-08');
  assert.equal(ranking[0].splitId,'legs');assert.equal(ranking[1].eligible,false);
});
test('Shared changes preserve different phase prescriptions',()=>{
  const original=[exercise],edited=[{...exercise,rest:'4 min'}],target=[{...exercise,repetitions:'10–12'}];
  const result=context.applySharedEdits(original,edited,target);
  assert.equal(result[0].repetitions,'10–12');assert.equal(result[0].rest,'4 min');
  assert.throws(()=>context.validateExerciseList([{...exercise,repetitions:'12–5'}]));
});

test('Session best uses a single matching workout and keeps the earliest tie', () => {
  const best = workout(4);
  best.sets[0].repetitions = '6';
  const tie = {...workout(4), date:'2026-12-02'};
  tie.sets[1].repetitions = '6';
  const latest = {...workout(3), date:'2026-12-03'};
  const history = [workout(8,'1','2'), {...workout(9),matches:false}, best, tie, latest];
  const advice = context.progressionAdvice(history, exercise, 'MK');
  assert.equal(advice.best, best);
  assert.equal(advice.previous, latest);
  assert.equal(advice.record, false);
  assert.equal(context.progressionAdvice([latest, best],exercise,'MK').best, best);
});

test('Do not rank isolated, incomplete, unweighted-by-omission or explosive efforts', () => {
  for (const history of [[], [workout()], [workout(),workout(4,'1','')], [workout(),{...workout(),sets:workout().sets.slice(1)}]]) {
    assert.equal(context.progressionAdvice(history,exercise,'MK').best, undefined);
  }
  assert.equal(context.progressionAdvice([workout(),workout()],exercise,'EK').best, undefined);
});

function loggedStrength(sets, date = '2026-01-02') {
  const session = {split:'pull', phase:'MK', planSnapshot:[exercise], exercises:{pullup:{sets}}};
  return context.comparableExerciseHistory([[date,session]], 'pull', 'MK', exercise)[0];
}

test('MK keeps warmups and additional volume out of the training target and rep best', () => {
  const work = workout(5, '1', '6').sets;
  const warmup = {...work[0], type:'warmup', weight:'0'};
  const extra = {...work[0], repetitions:'8', weight:'2', rir:'0'};
  const latest = loggedStrength([warmup, ...work, extra]);
  const advice = context.progressionAdvice([workout(5,'1','6'),latest], exercise,'MK');
  assert.equal(latest.sets.length,4);
  assert.equal(latest.extraSets[0],extra);
  assert.equal(advice.record,false);
  assert.match(advice.message,/Laststeigerung/);
  assert.match(advice.target,/4 × 5 Wdh.*mindestens 1 Wdh. Reserve/);
});

test('MK never fills a blank or zero planned set with a later extra set', () => {
  for (const gap of ['', '0']) {
    const work = workout().sets;
    work[1].repetitions = gap;
    const latest = loggedStrength([...work, work[0]]);
    assert.equal(latest.positions.join(','),'1,3,4');
    assert.equal(latest.extraSets.length,1);
    const advice = context.progressionAdvice([workout(),latest],exercise,'MK');
    assert.match(advice.message,/3 von 4/);
    assert.equal(advice.best,undefined);
  }
});

test('MK keeps the last weight when one planned set misses the target despite a high total', () => {
  const latest = workout(5,'0','6');
  latest.sets[1].repetitions = '6';
  latest.sets[3].repetitions = '4';
  const advice = context.progressionAdvice([latest],exercise,'MK');
  assert.match(advice.message,/Last beibehalten \(6 kg\).*Satz 4.*4 von 5.*ohne Reserve/);
  assert.doesNotMatch(advice.message,/Laststeigerung/);
});

test('MK checks reserve and distribution before reporting three unchanged efforts', () => {
  const prior = workout(4,'1');
  const compare = latest => context.progressionAdvice([prior,prior,latest],exercise,'MK');
  const moreReserve = compare(workout(4,'2'));
  assert.equal(moreReserve.stagnation,false);
  assert.match(moreReserve.comparison,/Mehr geschätzte Reserve/);
  const redistributed = workout(4,'1');
  redistributed.sets[0].repetitions = '5';
  redistributed.sets[3].repetitions = '3';
  assert.equal(compare(redistributed).stagnation,false);
  assert.match(compare(redistributed).comparison,/andere Satzverteilung/);
  assert.equal(context.progressionAdvice([workout(),workout(),workout()],exercise,'MK').stagnation,false);
  const incomplete = workout(4,'');
  assert.equal(context.progressionAdvice([incomplete,incomplete,incomplete],exercise,'MK').stagnation,false);
  assert.match(compare(incomplete).comparison,/RIR fehlt/);
});

test('MK reports load changes without claiming progress when effort increases or reps fall', () => {
  const compare = latest => context.progressionAdvice([workout(4,'2','5'),latest],exercise,'MK');
  assert.match(compare(workout(4,'2','6')).comparison,/5 → 6 kg.*Möglicher Fortschritt/);
  assert.match(compare(workout(4,'1','6')).comparison,/Reserve geringer/);
  assert.match(compare(workout(3,'2','6')).comparison,/Kein eindeutiger/);
  assert.equal(compare(workout(4,'2','6')).record,false);
  const mixed = workout();
  mixed.sets[0].weight = '4';
  assert.match(compare(mixed).message,/unterschiedlich/);
  assert.match(compare(workout(4,'1','0')).message,/0 kg/);
  assert.match(compare(workout(4,'1','')).message,/Gewicht fehlt/);
  assert.equal(context.progressionAdvice([{...workout(),matches:false},workout()],exercise,'MK').comparison,'');
});

function sessionWithExtras(plan, phase, sets) {
  const entry = {split:'pull', phase, planSnapshot:[plan], exercises:{[plan.id]:{sets}}};
  return context.comparableExerciseHistory([['2026-01-12',entry]],'pull',phase,plan)[0];
}

test('KA counts the first four planned sets and gives guidance even with different extra loads', () => {
  const plan = {...exercise, repetitions:'4–5', rest:'2 min'};
  const sets = [6,5,5,5,4].map(repetitions => ({type:'work',repetitions,weight:'0',rir:''}));
  const previous = sessionWithExtras(plan,'KA',sets.slice(0,4));
  const latest = sessionWithExtras(plan,'KA',[...sets,{...sets[0],weight:'2'}]);
  const result = context.progressionAdvice([previous,latest],plan,'KA');
  assert.equal(result.best,previous);
  assert.equal(result.record,false);
  assert.equal(result.previous.extraSets.length,2);
  assert.match(result.comparison,/4 von 4 Plansätzen mit mindestens 5 Wdh/);
  assert.match(result.message,/weitere saubere Wiederholung/);
  const unknown = sessionWithExtras(plan,'KA',sets.map(set => ({...set,weight:''})));
  const incompleteLoad = context.progressionAdvice([previous,unknown],plan,'KA');
  assert.match(incompleteLoad.comparison,/4 von 4/);
  assert.match(incompleteLoad.message,/Gewicht fehlt.*0 kg/);
  assert.equal(incompleteLoad.best,undefined);
});

test('Extra sets cannot replace earlier blanks or force a comparison for explosive movements', () => {
  const sets = workout().sets;
  sets[1].repetitions = '';
  const withExtras = [...sets,{...sets[0],type:'warmup'},sets[1],sets[0]];
  for (const phase of ['KA','EK']) {
    const latest = sessionWithExtras(exercise,phase,withExtras);
    assert.equal(latest.positions.join(','),'1,3,4');
    assert.equal(latest.extraPositions.join(','),'2');
    const result = context.progressionAdvice([latest,latest],exercise,phase);
    assert.equal(result.best,undefined);
    assert.match(result.message,phase === 'EK' ? /Geschwindigkeit/ : /3 von 4 Plansätzen/);
  }
});
