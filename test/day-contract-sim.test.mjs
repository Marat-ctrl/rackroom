import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,decode,dispatch,encode,finance,liveRoomStatus,newGame} from '../sim.mjs';
import {dayContractBusy} from '../day-contract.mjs';

function fixtures({reserve=false,serverCount=1}={}){
  const g=newGame();g.cash=g.openingCash=14000;
  const act=(type,args={})=>assert.equal(dispatch(g,type,args),null,type);
  act('hall');
  for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot});
  for(let i=0;i<serverCount;i++)act('buy',{kind:'gpu-server',slot:0,u:i*8});
  if(reserve){act('providerOrder',{plan:'metro-8'});advance(g,7);}
  return {g,act};
}
test('base line with one GPU clears flexible peak; night releases GPU to the existing model lab',()=>{
  const {g,act}=fixtures();
  act('dayContractSign',{plan:'flexible',ids:[1]});
  assert.equal(dayContractBusy(g,1),true);
  assert.ok(dispatch(g,'mode',{mode:'mine',id:1}));
  assert.ok(dispatch(g,'sellRig',{id:1}));
  assert.ok(dispatch(g,'train',{key:'text',name:'Вторая смена',quality:'standard',ids:[1]}));
  advance(g,9);
  assert.ok(g.dayContract.queue>0);
  assert.equal(liveRoomStatus(g)[0].netAvailable,1);
  const resumed=decode(encode(g));
  advance(resumed,7);
  assert.equal(dayContractBusy(resumed,1),false);
  assert.equal(dispatch(resumed,'train',{key:'text',name:'Вторая смена',quality:'standard',ids:[1]}),null);
  advance(resumed,8);
  assert.equal(resumed.dayContract.phase,'won');
  assert.equal(resumed.dayContract.penalty,0);
  assert.equal(resumed.models[0].phase,'ready');
  assert.ok(resumed.dayContract.energyCost>0);
  assert.ok(Math.abs(finance(resumed).cashDrift)<1e-8);
});
test('two servers and a paid backup line meet real-time SLA through same external incident',()=>{
  const {g,act}=fixtures({reserve:true,serverCount:2});
  act('dayContractSign',{plan:'realtime',ids:[1,2]});
  advance(g,9);
  assert.equal(liveRoomStatus(g)[0].netAvailable,5);
  assert.equal(g.dayContract.dropped,0);
  advance(g,15);
  assert.equal(g.dayContract.phase,'won');assert.equal(g.dayContract.payout,330);
  assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
  const count=g.ledger.filter(x=>x.label==='Аренда: сутки API').length;
  advance(g,2);
  assert.equal(g.ledger.filter(x=>x.label==='Аренда: сутки API').length,count);
});
