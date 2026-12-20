import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,dispatch,advance,isHall,roomLoad,offers,encode,decode,finance,nextIncident,liveRoomStatus} from '../sim.mjs';
function act(g,action,args={}){
  assert.equal(dispatch(g,action,args),null);
}
function hall({full=true}={}){
  const g=newGame();
  g.cash=4000;g.openingCash=4000;
  act(g,'buy',{kind:'gpu-used',slot:0});
  act(g,'hall');
  for(const [slot,kind] of (full?['rack','feed','cool','net','ups']:['rack']).entries())act(g,'build',{kind,slot});
  return {g,rack:g.systems[g.room].units[0].id};
}
test('construction keeps the original farm and transfers its GPU without repurchase',()=>{
  const {g,rack}=hall();
  assert.equal(isHall(g,0),false);
  assert.equal(g.rigs[0].room,0);
  const balance=g.cash;
  act(g,'mountExisting',{id:1,rack,u:8});
  assert.equal(g.rigs[0].id,1);assert.equal(g.rigs[0].room,g.room);assert.equal(g.rigs[0].u,8);
  assert.equal(g.cash,balance);
  assert.ok(dispatch(g,'buy',{kind:'gpu-efficient',rack,u:10}));
  assert.deepEqual(decode(encode(g)),g);
});
test('a mounted GPU cannot start without physical cooling or networking',()=>{
  const {g,rack}=hall({full:false});
  act(g,'mountExisting',{id:1,rack,u:0});
  assert.ok(dispatch(g,'mode',{id:1,mode:'mine'}));
  act(g,'build',{kind:'feed',slot:1});
  assert.ok(dispatch(g,'mode',{id:1,mode:'mine'}));
  act(g,'build',{kind:'net',slot:2});
  assert.match(dispatch(g,'mode',{id:1,mode:'mine'}),/охладитель/);
  act(g,'build',{kind:'cool',slot:3});
  act(g,'mode',{id:1,mode:'mine'});
  advance(g,2);
  assert.ok(g.alt>0);
});
test('accepted colocation reserves rack units and releases them on payout',()=>{
  const {g,rack}=hall();
  const offer=offers(g).find(o=>o.key==='colo');
  act(g,'contract',{offerId:offer.id});
  const m=g.contracts[0].mounts[0];
  assert.equal(m.size,8);assert.equal(m.rack,rack);
  assert.ok(dispatch(g,'mountExisting',{id:1,rack,u:m.u+1}));
  advance(g,offer.hours+.25);
  assert.equal(g.contracts.length,0);
  act(g,'mountExisting',{id:1,rack,u:m.u+1});
  assert.ok(g.operations.rental.income>0);
});
test('whole-room leases exclude privately operating gear until the tenant moves out',()=>{
  const {g,rack}=hall();
  act(g,'mountExisting',{id:1,rack,u:0});
  const offer=offers(g).find(o=>o.key==='room');
  assert.match(dispatch(g,'contract',{offerId:offer.id}),/оборудование/);
  act(g,'sellRig',{id:1});act(g,'contract',{offerId:offer.id});
  assert.ok(dispatch(g,'build',{kind:'rack',slot:10}));
  assert.ok(dispatch(g,'buy',{kind:'asic',rack,u:0}));
  act(g,'endContract',{offerId:offer.id,proceed:true});
  assert.ok(g.operations.rental.penalty>0);
  act(g,'buy',{kind:'asic',rack,u:0});
});
test('an announced extended blackout depletes a four-hour UPS',()=>{
  const {g,rack}=hall();
  act(g,'mountExisting',{id:1,rack,u:0});act(g,'mode',{id:1,mode:'mine'});
  g.hour=246;
  const event=nextIncident(g);
  assert.deepEqual([event.type,event.length],['grid',5]);
  advance(g,event.start-g.hour+.25);
  assert.equal(liveRoomStatus(g)[0].online,true);
  advance(g,4);
  assert.equal(liveRoomStatus(g)[0].online,false);
  advance(g,1);
  assert.equal(liveRoomStatus(g)[0].online,true);
});
test('operations allocate full electrical and operating charges without counting coins twice',()=>{
  const {g,rack}=hall();
  act(g,'mountExisting',{id:1,rack,u:0});act(g,'mode',{id:1,mode:'mine'});advance(g,12);
  assert.ok(g.alt>0);assert.equal(g.operations.mining.income,0);
  act(g,'swap');act(g,'sellCoins');
  const accounts=finance(g);
  const total=(key)=>Object.values(g.operations).reduce((n,r)=>n+r[key],0);
  const expense=(name)=>accounts.rows.find(r=>r.key===name).expense;
  assert.ok(Math.abs(total('energy')-expense('electricity'))<1e-8);
  assert.ok(Math.abs(total('overhead')-expense('maintenance')-expense('premises'))<1e-8);
  assert.ok(Math.abs(g.operations.mining.income-accounts.rows.find(r=>r.key==='mining').income)<1e-8);
  assert.ok(Math.abs(accounts.cashDrift)<1e-8);
  assert.ok(roomLoad(g).zones.some(z=>z.kw>0));
});
test('a scheduled renewal pays out the first term but keeps the same GPU reserved',()=>{
  const {g,rack}=hall();
  act(g,'mountExisting',{id:1,rack,u:0});
  const offer=offers(g).find(o=>o.key==='gpu');
  act(g,'contract',{offerId:offer.id,ids:[1]});
  assert.ok(dispatch(g,'renewContract',{offerId:offer.id,on:true}));
  advance(g,offer.hours-5);
  act(g,'renewContract',{offerId:offer.id,on:true});
  assert.deepEqual(decode(encode(g)),g);
  advance(g,5.25);
  assert.equal(g.contracts.length,1);
  assert.equal(g.contracts[0].renewal,false);
  assert.equal(g.rigs[0].mode,'rent');
  assert.equal(g.operations.rental.income,offer.pay);
  advance(g,offer.hours);
  assert.equal(g.contracts.length,0);
  assert.equal(g.rigs[0].mode,'idle');
});
test('invalid contract record and impossible whole-room import are rejected before replacing a save',()=>{
  const {g,rack}=hall();
  act(g,'mountExisting',{id:1,rack,u:0});
  const offer=offers(g).find(o=>o.key==='gpu');
  act(g,'contract',{offerId:offer.id,ids:[1]});
  const invalid=JSON.parse(encode(g));invalid.game.contracts[0].offer.client={name:'broken'};
  assert.throws(()=>decode(JSON.stringify(invalid)));
  const impossible=JSON.parse(encode(g));impossible.game.contracts[0].key='room';impossible.game.contracts[0].offer.key='room';
  impossible.game.contracts[0].ids=[];impossible.game.rigs[0].mode='idle';
  assert.throws(()=>decode(JSON.stringify(impossible)));
  assert.deepEqual(decode(encode(g)),g);
});
