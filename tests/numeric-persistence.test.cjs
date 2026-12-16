'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const app=fs.readFileSync(path.join(__dirname,'..','assets','js','app.js'),'utf8');
const source=app.slice(app.indexOf('function numericText('),app.indexOf('function sanitizeState('));
const {numericText,normalizeSet,monthlyTestText}=new Function(source+'\nreturn {numericText,normalizeSet,monthlyTestText};')();

test('Browser-valid numbers are saved in a reload-safe representation',()=>{
  assert.equal(numericText('1e1',99999),'10');
  assert.equal(numericText('.5',9999,true),'0.5');
  assert.equal(numericText('2.50',9999,true),'2.50');
  assert.equal(numericText('10.0',99999),'10');
  assert.equal(numericText('0',10),'0');
  assert.equal(monthlyTestText('2.5e1'),'25');
  assert.equal(monthlyTestText('00025'),'25');
  const set=normalizeSet({type:'work',repetitions:'1e1',weight:'.5',rir:'2.0'});
  assert.deepEqual(set,{type:'work',repetitions:'10',weight:'0.5',rir:'2'});
  assert.deepEqual(normalizeSet(set),set);
});

test('Invalid, fractional or out-of-range values are not rounded into training data',()=>{
  for(const value of ['',' ','NaN','Infinity','0x10','-1','1.5','100000','1e1000',null,10])assert.equal(numericText(value,99999),'');
  assert.equal(numericText('0.001',9999,true),'');
  assert.equal(numericText('9999.01',9999,true),'');
  assert.equal(numericText('11',10),'');
  assert.equal(monthlyTestText('10000'),'');
});

const trainingPlan = fs.readFileSync(path.join(__dirname,'..','assets','js','domain','training-plan.js'),'utf8');
const {getDefaultExercises,initialSetWeight} = new Function(trainingPlan + '\nreturn {getDefaultExercises,initialSetWeight};')();

test('BR-035 bodyweight defaults depend on the plan and the set type', () => {
  for (const [split,phase,id,workWeight,warmupWeight] of [
    ['pull','KA','pullup','0','0'], ['pull','MK','pullup','','0'], ['pull','EK','pullup','0','0'],
    ['push','MK','pushup','','0'], ['push','KA','pushup','0','0'], ['push','EK','decline','0','0'],
    ['legs','MK','squat','','0'], ['legs','KA','squat','0','0'], ['legs','EK','calf','','0'],
    ['legs','KA','sled','',''], ['push','MK','lateral','',''], ['pull','MK','shrug','','']
  ]) {
    const exercise = getDefaultExercises(split,phase).find(item => item.id === id);
    assert.equal(initialSetWeight(split,phase,exercise,'work'),workWeight,phase + ' ' + id);
    assert.equal(initialSetWeight(split,phase,exercise,'warmup'),warmupWeight,phase + ' ' + id);
  }
});

test('BR-035 conservative defaults for edited and custom plans, no implicit zero on import', () => {
  const pullup = getDefaultExercises('pull','KA').find(item => item.id === 'pullup');
  const weightFor = changes => initialSetWeight('pull','KA',{...pullup,...changes},'work');
  assert.equal(weightFor({sets:6, name:'Umbenannt'}),'0');
  assert.equal(weightFor({guidance:'Mit Zusatzgewicht'}),'');
  assert.equal(weightFor({id:'custom', guidance:'Mit 5 kg'}),'');
  assert.equal(weightFor({id:'custom', guidance:' Körpergewicht '}),'0');
  assert.equal(normalizeSet({type:'work',repetitions:'5',weight:''}).weight,'');
  assert.equal(normalizeSet({type:'work',repetitions:'5',weight:'0'}).weight,'0');
});
