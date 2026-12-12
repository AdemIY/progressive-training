'use strict';
const STORAGE_KEY='progressive-training';
function readTrainingStorage(storage,sanitize,createEmpty){
  const storedState=storage.getItem(STORAGE_KEY);
  return storedState===null?createEmpty():sanitize(JSON.parse(storedState));
}
