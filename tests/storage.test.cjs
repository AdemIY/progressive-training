'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const context=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','assets','js','storage.js'),'utf8'),context);
const createEmpty=()=>({version:5,sessions:{}});
const sanitize=state=>({...state,version:5});
function mockStorage(value){
  const readKeys=[];
  return {readKeys,getItem(key){readKeys.push(key);return value;},setItem(){throw Error('Reading must not write storage');},removeItem(){throw Error('Reading must not delete storage');}};
}
test('Only the current storage key is read, including for an empty browser',()=>{
  const storage=mockStorage(null);
  assert.deepEqual(context.readTrainingStorage(storage,sanitize,createEmpty),createEmpty());
  assert.deepEqual(storage.readKeys,['progressive-training']);
});
test('Stored data is validated without writing or deleting any keys',()=>{
  const storage=mockStorage(JSON.stringify({version:4,sessions:{example:{status:'done'}}}));
  assert.deepEqual(structuredClone(context.readTrainingStorage(storage,sanitize,createEmpty)),{version:5,sessions:{example:{status:'done'}}});
  assert.deepEqual(storage.readKeys,['progressive-training']);
});
test('Invalid stored data throws instead of silently resetting data',()=>{
  const storage=mockStorage('{invalid');
  assert.throws(()=>context.readTrainingStorage(storage,sanitize,createEmpty),/JSON|property|position/i);
  assert.deepEqual(storage.readKeys,['progressive-training']);
});
