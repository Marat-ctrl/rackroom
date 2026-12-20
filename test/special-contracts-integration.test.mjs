import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../sim.mjs';
import {specialOffers} from '../special-contracts.mjs';
import {rackFreeUnits} from '../infra.mjs';

function buildBoth(){
  const g=sim.newGame();g.cash=8000;g.openingCash=g.cash;
  const act=(action,args={})=>assert.equal(sim.dispatch(g,action,args),null,action);
  for(const [index,room] of [1,2].entries()){
    act(index?'expand':'hall',{layout:index?'large':'standard'});
    for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot});
    if(room===1){
      act('buy',{kind:'gpu-efficient',slot:0,u:0});
      act('buy',{kind:'gpu-efficient',slot:0,u:4});
    }
  }
  return {g,act,rack:room=>g.systems[room].units.find(u=>u.kind==='rack').id};
}
const find=(g,key)=>specialOffers(g).find(o=>o.key===key);

test('special batch is admitted by real simulator and pays only after actual GPU work',()=>{
  const {g,act}=buildBoth();
  const offer=find(g,'batch'), ids=g.rigs.map(r=>r.id);
  act('specialSign',{key:offer.key,offerId:offer.id,rooms:[1],ids:[ids]});
  assert.equal(g.contracts[0]?.specialId,offer.id);
  assert.ok(g.rigs.every(r=>r.mode==='rent'));
  act('room',{room:1});
  assert.ok(sim.dispatch(g,'endContract',{proceed:true,offerId:g.contracts[0].id}));
  assert.deepEqual(sim.decode(sim.encode(g)),g);
  sim.advance(g,12);assert.equal(g.specialContracts[0].phase,'active');
  sim.advance(g,6);assert.equal(g.specialContracts[0].phase,'complete');
  assert.equal(g.specialContracts[0].payout,offer.pay);
  assert.ok(g.rigs.every(r=>r.mode==='idle'));
  assert.ok(Math.abs(sim.finance(g).cashDrift)<1e-8);
});
test('migration uses actual cooling/power/network reservations and releases only old hall at cutover',()=>{
  const {g,act,rack}=buildBoth();
  const offer=find(g,'migration');
  act('specialSign',{key:offer.key,offerId:offer.id,rooms:[1,2]});
  for(const room of [1,2]){
    assert.equal(sim.roomLoad(g,room).reservedKw,.8);
    assert.ok(rackFreeUnits(g,rack(room),room,sim.rigs)<=16);
  }
  sim.advance(g,offer.cutover);
  assert.equal(g.specialContracts[0].cutoverDone,true);
  assert.equal(sim.roomLoad(g,1).reservedKw,0);
  assert.equal(sim.roomLoad(g,2).reservedKw,.8);
  assert.deepEqual(sim.decode(sim.encode(g)),g);
  sim.advance(g,offer.hours-offer.cutover);
  assert.equal(g.specialContracts[0].phase,'complete');
  assert.equal(g.contracts.length,0);
  assert.ok(Math.abs(sim.finance(g).cashDrift)<1e-8);
});

test('API loses revenue from a saturated real shared network without going offline',()=>{
  const {g,act}=buildBoth();
  const offer=find(g,'peak');
  act('room',{room:1});
  act('build',{kind:'rack',slot:5});
  const colo=sim.offers(g).find(row=>row.key==='colo');
  act('contract',{offerId:colo.id,terms:{quantity:3}});
  act('specialSign',{key:offer.key,offerId:offer.id,rooms:[1],ids:[[g.rigs[0].id]]});
  assert.equal(sim.roomLoad(g,1).zones[0].reservedNet,5);
  sim.advance(g,offer.hours);
  const p=g.specialContracts[0];
  assert.equal(p.phase,'complete');
  assert.equal(p.down,0);
  assert.ok(p.peakMs>offer.maxLatency);
  assert.equal(p.penalty,504);
  assert.deepEqual(sim.decode(sim.encode(g)),g);
  assert.ok(Math.abs(sim.finance(g).cashDrift)<1e-8);
});

test('migration admission is atomic when a destination lacks network',()=>{
  const {g,act}=buildBoth();
  const offer=find(g,'migration');
  act('room',{room:2});
  const destinationNetwork=g.systems[2].units.find(u=>u.kind==='net');
  act('sellUnit',{id:destinationNetwork.id});
  const before=sim.encode(g);
  const args={key:offer.key,offerId:offer.id,rooms:[1,2]};
  assert.ok(sim.previewServiceContract(g,args).error);
  assert.ok(sim.dispatch(g,'specialSign',args));
  assert.equal(sim.encode(g),before);
  assert.equal(sim.roomLoad(g,1).reservedKw,0);
});
