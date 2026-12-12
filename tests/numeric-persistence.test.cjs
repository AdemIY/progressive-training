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
