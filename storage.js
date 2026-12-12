'use strict';
const STORAGE_KEY='progressive-training';
const LEGACY_STORAGE_KEY='calisthenics-training-v1';
// Never remove the legacy value; a rollback or failed write can still recover it.
function readTrainingStorage(storage,sanitize,createEmpty){
  const current=storage.getItem(STORAGE_KEY);
  const legacy=current===null?storage.getItem(LEGACY_STORAGE_KEY):null;
  if(current===null&&legacy===null)return {state:createEmpty(),warning:''};
  const migrated=sanitize(JSON.parse(current??legacy));
  let warning='';
  if(legacy!==null){
    try{storage.setItem(STORAGE_KEY,JSON.stringify(migrated));}
    catch(error){warning='Migration konnte nicht gespeichert werden. Alte Daten bleiben erhalten; bitte Sicherung exportieren.';}
  }
  return {state:migrated,warning};
}
