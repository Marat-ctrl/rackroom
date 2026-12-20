import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,decode,dispatch,encode,liveRoomStatus,newGame,roomLoad} from '../sim.mjs';
import {providerPlans} from '../internet-providers.mjs';

test('a provider pays once at activation then once per service day through reload',()=>{
  let g=newGame({start:'bedroom'}), plan=providerPlans['loop-300'];
  assert.equal(dispatch(g,'providerOrder',{plan:plan.id}),null);
  assert.equal(g.cash,215);
  assert.ok(dispatch(g,'providerOrder',{plan:plan.id}));
  advance(g,plan.delay-.25);
  assert.equal(roomLoad(g).net,1);
  assert.equal(g.ledger.filter(r=>r.label.startsWith('Интернет:')).length,0);
  advance(g,.25);
  assert.equal(roomLoad(g).net,.3);
  assert.equal(g.ledger.filter(r=>r.label.startsWith('Интернет:')).length,1);
  g=decode(encode(g));
  advance(g,24);
  assert.equal(g.ledger.filter(r=>r.label.startsWith('Интернет:')).length,2);
  assert.equal(g.systems[0].provider.active,plan.id);
});
test('provider charges only its site and unpaid renewal disconnects connectivity',()=>{
  const g=newGame({start:'bedroom'});
  assert.equal(dispatch(g,'providerOrder',{plan:'loop-300'}),null);
  g.cash=4000;g.openingCash=4000;g.marks.sold=true;
  assert.equal(dispatch(g,'garage'),null);
  advance(g,4);
  assert.equal(roomLoad(g,0).net,.3);assert.equal(roomLoad(g,1).net,1);
  g.cash=0;
  advance(g,24);
  assert.equal(roomLoad(g,0).net,0);
  assert.equal(liveRoomStatus(g,0)[0].network,false);
  assert.equal(liveRoomStatus(g,1)[0].network,true);
});
test('switches after delay, larger plan does not replace a switch and local training works offline',()=>{
  const g=newGame();g.cash=g.openingCash=6000;assert.equal(dispatch(g,'hall'),null);
  for(const [slot,kind] of ['rack','feed','cool','net'].entries())
    assert.equal(dispatch(g,'build',{kind,slot}),null);
  assert.equal(dispatch(g,'buy',{kind:'gpu-server',slot:0,u:0}),null);
  assert.equal(dispatch(g,'providerOrder',{plan:'metro-8'}),null);
  advance(g,providerPlans['metro-8'].delay);
  assert.equal(roomLoad(g).net,5);
  assert.equal(dispatch(g,'train',{key:'text',name:'Тест',quality:'standard',ids:[1]}),null);
  assert.equal(dispatch(g,'providerOrder',{plan:'loop-300'}),null);
  advance(g,providerPlans['loop-300'].delay+2);
  assert.equal(roomLoad(g).net,.3);
  assert.ok(g.models[0].work>0);
  advance(g,10);
  assert.match(dispatch(g,'deploy',{modelId:1,ids:[1]}),/сети/);
});
test('illegal provider save records are rejected',()=>{
  const g=newGame();
  g.systems[0].provider={active:'__proto__',nextBill:2,pending:null};
  assert.throws(()=>decode(encode(g)));
});
test('a slower connection affects real mining throughput and restores on returning to base',()=>{
  let g=newGame({start:'bedroom'});
  assert.equal(dispatch(g,'buy',{kind:'gpu-used',slot:0}),null);
  assert.equal(dispatch(g,'mode',{mode:'mine',id:1}),null);
  assert.equal(dispatch(g,'providerOrder',{plan:'loop-300'}),null);
  advance(g,2);
  const baseline=decode(encode(g));
  assert.equal(dispatch(baseline,'providerDisconnect'),null);
  const mined=g.alt;
  advance(g,1);advance(baseline,1);
  assert.ok(g.alt>mined);
  assert.ok(g.alt-mined<(baseline.alt-mined)*.4);
});
test('a redundant provider retains much more bandwidth than the default line in a network incident',()=>{
  const g=newGame();g.cash=g.openingCash=6000;assert.equal(dispatch(g,'hall'),null);
  for(const [slot,kind] of ['rack','feed','cool','net'].entries())
    assert.equal(dispatch(g,'build',{kind,slot}),null);
  const base=structuredClone(g);
  assert.equal(dispatch(g,'providerOrder',{plan:'metro-8'}),null);
  advance(g,providerPlans['metro-8'].delay);
  g.hour=base.hour=165;
  assert.equal(liveRoomStatus(base)[0].netAvailable,1);
  assert.equal(liveRoomStatus(g)[0].netAvailable,5);
});
