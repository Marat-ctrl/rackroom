import test from 'node:test';
import assert from 'node:assert/strict';
import {findCheckpoint,checkpointDetails,frameDelta} from '../launch-state.mjs';
import {decode,encode,newGame} from '../sim.mjs';
test('valid legacy and current checkpoints return exact room and day; no implicit save',()=>{
  const g=newGame({start:'bedroom'});g.hour=72.1;
  const source=encode(g);
  const old=findCheckpoint({getItem:key=>key==='legacy'?source:null},['main','legacy'],decode);
  assert.equal(old.raw,source);
  assert.equal(old.key,'legacy');
  assert.equal(checkpointDetails(old.game).day,4);
  assert.equal(checkpointDetails(old.game).site,'Обычная комната');
  assert.equal(findCheckpoint({getItem:()=>null},['main'],decode).game,null);
});
test('a corrupt primary copy remains intact and no continue is possible',()=>{
  const result=findCheckpoint({getItem:()=>'{broken'},['main','legacy'],decode);
  assert.equal(result.raw,'{broken');
  assert.equal(result.game,null);
  assert.match(result.error,/не удалось/i);
});
test('pause cannot carry elapsed wall time into the simulation',()=>{
  assert.equal(frameDelta(8000,2000,true),0);
  assert.equal(frameDelta(2100,2000,false),.1);
  assert.equal(frameDelta(8000,2000,false),.40);
});
