import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,campaignStatus,decode,dispatch,encode,enterpriseOffers,finance,newGame,nextIncident,offers} from '../sim.mjs';

function fixture(){
  const g=newGame();g.cash=8000;g.openingCash=g.cash;
  const act=(type,args={})=>assert.equal(dispatch(g,type,args),null,type);
  const completed=id=>campaignStatus(g).milestones.find(row=>row.id===id).done;
  act('buy',{kind:'gpu-used',slot:0});act('mode',{id:1,mode:'mine'});advance(g,1);
  act('swap');act('sellCoins');
  for(const action of ['hall','expand']){
    act(action);
    for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot});
    act('setDispatchMode',{mode:'critical'});
  }
  act('room',{room:1});act('buy',{kind:'gpu-efficient',slot:0,u:0});act('mode',{id:2,mode:'mine'});
  return {g,act,completed};
}
test('real outage, full paid lease and both production sites unlock the drill template',()=>{
  const {g,act,completed}=fixture();
  assert.equal(completed('garage'),true);
  advance(g,2);assert.equal(completed('stableRack'),true);
  advance(g,51);
  const lease=offers(g).find(o=>o.key==='gpu');
  act('contract',{offerId:lease.id,ids:[2]});
  const program=enterpriseOffers(g).find(o=>o.key==='backup');
  act('enterpriseSign',{offerId:program.id,rooms:[1,2]});
  advance(g,program.pilot.hours);
  act('enterpriseLaunch',{enterpriseId:program.id});
  const event=nextIncident(g,1);
  assert.equal(event.type,'grid');
  advance(g,event.start+event.length-g.hour);
  assert.equal(completed('incident'),false,'The during-outage observation waits for its real cash settlement');
  assert.equal(g.campaign.pending.length,1);
  assert.deepEqual(decode(encode(g)),g);
  advance(g,lease.hours-(g.hour-54));
  assert.equal(completed('settlement'),true);
  assert.equal(completed('incident'),true);
  assert.equal(campaignStatus(g).clients.find(c=>c.id===lease.clientId).bonusPct,4);
  assert.equal(campaignStatus(g).unlocked,false);
  advance(g,program.production.hours-(g.hour-66));
  assert.equal(completed('enterprise'),true);
  assert.equal(campaignStatus(g).unlocked,true);
  assert.ok(enterpriseOffers(g).some(o=>o.key==='handover'));
  assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
});
test('a penalized lease during a real outage cannot fake resilience credit',()=>{
  const {g,act,completed}=fixture();
  advance(g,67);
  const lease=offers(g).find(o=>o.key==='gpu');
  act('contract',{offerId:lease.id,ids:[2]});
  act('power',{on:false});
  advance(g,4);
  act('power',{on:true});
  advance(g,lease.hours);
  assert.equal(completed('settlement'),true);assert.equal(completed('incident'),false);
  assert.equal(campaignStatus(g).clients.find(c=>c.id===lease.clientId).bonusPct,0);
});
