const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const context=vm.createContext({});
for (const file of ['coaching.js','analytics.js']) vm.runInContext(fs.readFileSync(path.join(__dirname,'..','assets','js','domain',file),'utf8'),context);
const exercise={id:'pushup',name:'Liegestütze',sets:2,repetitions:'3–5',rest:'3 min',unit:'Wdh.',guidance:'Mit Zusatzgewicht'};
const work=(weight='5',repetitions='5',rir='2')=>({type:'work',weight,repetitions,rir});
const session=(date,sets,phase='MK',status='done',plan=exercise,variant='decline')=>[date,{split:'push',phase,status,planSnapshot:[plan],exercises:{[plan.id]:{sets,variant}}}];
const key=context.analyticsExerciseKey('push',exercise,'decline');
const history=[session('2026-12-01',[work(),work()]),session('2026-12-02',[work('7.5'),work('7.5')]),session('2026-12-03',[work('10'),work('10')],'MK','planned')];
test('MK compares fixed reps and RIR, flags records, excludes planned and warmups',()=>{
 const records=context.analyticsRecords([...history,session('2026-12-04',[{...work('50'),type:'warmup'},work('10','5','1'),work('20','5','')])]);
 const series=context.analyticsSeries(records,key,'MK');const comparable=series.find(group=>group.points.length===2);
 assert.equal(comparable.points[0].value,5);assert.equal(comparable.points[1].value,7.5);assert.equal(comparable.points[1].personalRecord,true);assert.equal(series.length,2);
});
test('KA compares the planned sets even with extras and keeps different loads and protocols separate',()=>{
 const records=context.analyticsRecords([session('2026-12-01',[work('0','8'),work('0','7')],'KA'),session('2026-12-02',[work('0','9'),work('0','8')],'KA'),session('2026-12-03',[work('0'),work('5')],'KA'),session('2026-12-04',[work('0'),work('0'),work('0')],'KA'),session('2026-12-05',[work('0'),work('0')],'KA','done',{...exercise,rest:'2 min'})]);
 const series=context.analyticsSeries(records,key,'KA');assert.equal(series.length,2);assert.equal(series[0].points[1].value,17);assert.equal(series[0].points.length,3);
 assert.equal(series[0].points[2].date,'2026-12-04');
 assert.equal(series[0].points[2].value,10);
});
test('Explosive primary exercises have no fake performance series; variants stay separate',()=>{
 const alternate={...exercise,id:'decline',name:'Liegestütze mit erhöhten Beinen / Dips'};
 const records=context.analyticsRecords([session('2026-12-01',[work()],'EK'),session('2026-12-02',[work()],'MK','done',alternate,'dips'),session('2026-12-03',[work()],'MK','done',alternate,'decline')]);
 assert.equal(context.analyticsSeries(records,key,'EK').length,0);assert.notEqual(records[1].key,records[2].key);
});
test('Muscle sets distinguish primary and secondary, and unknown exercises stay unassigned',()=>{
 const custom={...exercise,id:'custom',name:'Eigene Übung'};
 const records=context.analyticsRecords([...history,session('2026-12-04',[work(),{...work(),type:'warmup'}],'MK','done',custom)]);
 const volume=context.analyticsMuscleVolume(records,'2026-12-01','2026-12-07',{},[exercise]);
 assert.equal(volume.totalSets,5);assert.equal(volume.muscles.find(m=>m.name==='Brust').primary,4);assert.equal(volume.muscles.find(m=>m.name==='Trizeps').secondary,4);assert.equal(volume.unknown[0].count,1);
 const mapped=context.analyticsMuscleVolume(records,'2026-12-01','2026-12-07',{[records.at(-1).key]:{primary:['Waden'],secondary:[]}},[exercise]);assert.equal(mapped.muscles.find(m=>m.name==='Waden').primary,1);assert.equal(mapped.unknown.length,0);
});
test('Frequency excludes planned and dates outside selected month',()=>{
 const count=context.analyticsFrequency(history,'2026-12-02','2026-12-31',[{id:'push',name:'Push',goal:6}]);assert.equal(count[0].count,1);
});

test('MK extra sets remain in muscle volume but cannot create a load record or replace a missing set', () => {
  const records = context.analyticsRecords([
    session('2026-12-01',[work(),work(),work('9')]),
    session('2026-12-02',[work('6'),work('6',''),work('10')])
  ]);
  const [series] = context.analyticsSeries(records,key,'MK');
  assert.equal(series.points.map(point => point.value).join(','),'5,6');
  const volume = context.analyticsMuscleVolume(records,'2026-12-01','2026-12-07',{},[exercise]);
  assert.equal(volume.totalSets,5);
});

test('All phases separate volume from planned totals in metres, seconds and accessory exercises', () => {
  for (const [phase, unit] of [['MK','m'],['KA','s'],['EK','s'],['EK','Wdh.']]) {
    const plan = {...exercise, id:'row', name:'Rudern', unit, guidance:'Kontrolliert'};
    const first = session('2026-12-01',[work('0','8'),work('0','7')],phase,'done',plan);
    const second = session('2026-12-02',[work('0','8'),work('0','7'),work('','20')],phase,'done',plan);
    const gap = session('2026-12-03',[work('0','0'),work('0','8'),work('0','7')],phase,'done',plan);
    const records = context.analyticsRecords([first,second,gap]);
    const [series] = context.analyticsSeries(records,records[0].key,phase);
    assert.equal(series.unit,unit);
    assert.equal(series.points.map(point => point.value).join(','),'15,15');
    assert.equal(series.points[1].personalRecord,false);
    assert.equal(context.analyticsMuscleVolume(records,'2026-12-01','2026-12-07',{},[plan]).totalSets,7);
  }
});

test('Explosive primary exercises keep the extra volume without generating speed records', () => {
  const records = context.analyticsRecords([session('2026-12-01',[work(),work(),work()],'EK')]);
  assert.equal(records[0].plannedSets.length,2);
  assert.equal(records[0].sets.length,3);
  assert.equal(context.analyticsSeries(records,key,'EK').length,0);
});
