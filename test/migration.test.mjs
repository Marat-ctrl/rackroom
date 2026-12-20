import test from 'node:test';
import assert from 'node:assert/strict';
import * as old from '../backups/sim-v1.mjs';
import {advance,decode,dispatch,encode,finance,loanTerms,nextIncident,newGame,roomLoad} from '../sim.mjs';

function oldHall() {
  const g=old.newGame();g.cash=3200;
  function use(action,args={}){assert.equal(old.dispatch(g,action,args),null);}
  use('hall');
  return {g,use};
}
function validRoundTrip(g){assert.deepEqual(decode(encode(g)),g);}

test('migrated GPU lease and live model retain assignments, funds, and utility settings',()=>{
  const {g,use}=oldHall();
  use('upgrade',{key:'ups'});use('upgrade',{key:'net'});
  use('buy',{kind:'gpu-used',slot:0});use('buy',{kind:'gpu-used',slot:3});
  use('train',{key:'text',quality:'standard',ids:[1]});old.advance(g,34);use('deploy',{ids:[1]});old.advance(g,2);
  use('contract',{key:'gpu',ids:[2]});
  const m=decode(old.encode(g));validRoundTrip(m);
  assert.equal(m.cash,g.cash);assert.equal(m.hour,g.hour);
  assert.deepEqual(m.models[0].ids,[1]);assert.equal(m.models[0].requests,g.model.requests);
  assert.deepEqual(m.contracts[0].ids,[2]);assert.equal(m.contracts[0].elapsed,g.contracts[0].elapsed);
  assert.deepEqual(m.rigs.map(r=>r.slot),[0,3]);
  const capacity=roomLoad(m).zones.find(z=>z.zone===0);
  assert.equal(capacity.ups,8);assert.equal(capacity.net,9);assert.ok(Math.abs(finance(m).cashDrift)<1e-8);
});
test('migrated exclusive leases continue blocking build and free the room on expiry',()=>{
  const {g,use}=oldHall();use('upgrade',{key:'cool'});use('contract',{key:'room'});
  old.advance(g,2);
  const m=decode(old.encode(g));validRoundTrip(m);
  assert.equal(roomLoad(m).held.length,12);
  assert.ok(dispatch(m,'build',{kind:'rack',slot:0}));
  advance(m,48);assert.equal(m.contracts.length,0);assert.equal(roomLoad(m).held.length,0);
  assert.equal(dispatch(m,'build',{kind:'rack',slot:0}),null);
});
test('migrated colocation keeps the former slot reservation until the lease ends',()=>{
  const {g,use}=oldHall();use('buy',{kind:'gpu-used',slot:0});use('contract',{key:'colo'});
  const expected=old.roomLoad(g).held;assert.equal(expected.length,3);
  const m=decode(old.encode(g));validRoundTrip(m);
  const reserved=m.contracts[0];
  const covered=new Set((reserved.mounts??[]).map(x=>m.systems[m.room].units.find(u=>u.id===x.rack)?.slot));
  for(const slot of roomLoad(m).held)covered.add(slot);
  assert.ok(expected.every(s=>covered.has(s)),'Prior customer footprint remains unavailable');
  advance(m,31);assert.equal(m.contracts.length,0);
  assert.ok(expected.every(s=>!roomLoad(m).held.includes(s)));
});
test('the recovery loan is bounded, survives serialization, and is repaid from later cash',()=>{
  const g=newGame();
  assert.ok(dispatch(g,'loan'),'Not available to a healthy starting balance');
  assert.equal(dispatch(g,'buy',{kind:'gpu-used',slot:0}),null);
  assert.equal(dispatch(g,'buy',{kind:'gpu-used',slot:1}),null);
  assert.equal(dispatch(g,'loan'),null);
  assert.equal(g.loan.balance,loanTerms.principal*(1+loanTerms.rate));
  assert.ok(dispatch(g,'loan'),'No second loan while it is outstanding');
  validRoundTrip(g);
  assert.equal(dispatch(g,'repay'),null);
  assert.equal(g.loan,null);
  assert.ok(dispatch(g,'loan'),'No second loan after voluntary repayment');
  assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
});
test('the announced network outage actually occurs at the announced time',()=>{
  const g=newGame();g.cash=2000;
  assert.equal(dispatch(g,'hall'),null);
  const before=nextIncident({...g,hour:155},1), during=nextIncident({...g,hour:165.1},1);
  assert.equal(before.type,'net');assert.equal(during.type,'net');
  assert.equal(before.start,during.start);
});
