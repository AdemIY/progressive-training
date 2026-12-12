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
