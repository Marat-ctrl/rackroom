import test from 'node:test';
import assert from 'node:assert/strict';
import {rackWalkStatus,rackWalkHint} from '../walkup.mjs';

const rack={id:'rack-1',kind:'rack',slot:0};
const server={id:1,rack:rack.id,mode:'serve'};
const issue={rack:rack.id,key:'rack:'+rack.id,reason:'нет сети',action:'Проверить сеть',rigId:1};
test('offline or tripped hardware does not emit a working fan; the prompt gives the actual reason',()=>{
  const status=rackWalkStatus(rack.id,[{...server,offline:true}],[issue]);
  assert.equal(status.working,false);
  assert.equal(status.issue,issue);
  assert.match(rackWalkHint({...rack,...status}),/Стойка 01: нет сети · Проверить сеть/);
  assert.equal(rackWalkStatus(rack.id,[{...server,tripped:true}],[]).working,false);
});
test('idle differs from working and action does not leak from another rack',()=>{
  const status=rackWalkStatus(rack.id,[{...server,mode:'idle'}],[{...issue,rack:'elsewhere'}]);
  assert.equal(status.working,false);
  assert.equal(status.issue,null);
  assert.match(rackWalkHint({...rack,...status}),/простой.*Открыть/);
  const tested=rackWalkStatus(rack.id,[{...server,mode:'idle',diagnostic:true}],[]);
  assert.equal(tested.working,true);
  assert.match(rackWalkHint({...rack,...tested,access:true}),/работает.*Закрыть/);
});
test('a live benchmark has a dedicated prompt, but does not hide a fault',()=>{
  const rig={...server,mode:'bench'};
  const benchmark=rackWalkStatus(rack.id,[rig],[]);
  assert.equal(benchmark.benchmarkRigId,1);
  assert.match(rackWalkHint({...rack,...benchmark}),/идёт тест · Открыть стенд/);
  const stopped=rackWalkStatus(rack.id,[{...rig,offline:true}],[issue]);
  assert.match(rackWalkHint({...rack,...stopped}),/нет сети/);
});
