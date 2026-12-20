import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,decode,dispatch,dispatchStatus,encode,enterpriseOffers,finance,newGame,roomLoad} from '../sim.mjs';
import {observeCampaign,recordCampaignSettlement} from '../campaign.mjs';

function workspace(){
  const g=newGame();g.cash=8000;g.openingCash=g.cash;
  const act=(type,args={})=>assert.equal(dispatch(g,type,args),null,type);
  for(const [index,action] of ['hall','expand'].entries()){
    act(action,{layout:index?'large':'standard'});
    for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot});
    act('setDispatchMode',{mode:'critical'});
  }
  return {g,act};
}
function unlock(g){
  g.marks.sold=true;
  const rack=g.systems[1].units.find(u=>u.kind==='rack');
  for(let i=0;i<2;i++){g.hour++;observeCampaign(g,1,{stable:[{room:1,id:rack.id}]});}
  const event={room:1,type:'grid',start:g.hour,length:2,healthyIds:['fixture:term:0']};
  for(let i=0;i<2;i++){g.hour++;observeCampaign(g,1,{incidents:[event]});}
  recordCampaignSettlement(g,{occurrence:'fixture:term:0',paid:25,penalty:0});
  g.enterprise.push({phase:'complete',closedAt:g.hour});
  observeCampaign(g);
  g.enterprise.pop();
}
function production(g,act){
  unlock(g);
  const offer=enterpriseOffers(g).find(o=>o.key==='handover');
  assert.ok(offer);
  act('enterpriseSign',{offerId:offer.id,rooms:[1,2]});
  advance(g,offer.pilot.hours);
  act('enterpriseLaunch',{enterpriseId:offer.id});
  return {offer,p:g.enterprise[0]};
}
test('the third template is an earned campaign reward, not an ordinary marketplace gate',()=>{
  const {g}=workspace();
  assert.equal(enterpriseOffers(g).length,2);
  unlock(g);
  assert.equal(enterpriseOffers(g).length,3);
  assert.ok(enterpriseOffers(g).find(x=>x.key==='handover').production.handoverHours>0);
});
test('a live handover keeps both holds, runs on B, survives save, and pays after a successful drill',()=>{
  const {g,act}=workspace(),{offer,p}=production(g,act);
  assert.ok(dispatch(g,'enterpriseHandover',{enterpriseId:offer.id}));
  act('enterpriseHandover',{enterpriseId:offer.id,proceed:true});
  assert.equal(p.handover.phase,'testing');
  assert.equal(dispatchStatus(g,1).assignments.some(x=>x.category==='project'),false);
  assert.equal(dispatchStatus(g,2).assignments.some(x=>x.category==='project'&&x.state==='served'),true);
  assert.equal(roomLoad(g,1).reservedKw,1.6);assert.equal(roomLoad(g,2).reservedKw,1.6);
  assert.deepEqual(decode(encode(g)),g);
  advance(g,1);assert.equal(p.handover.phase,'passed');assert.equal(p.down,0);
  assert.ok(dispatchStatus(g,1).assignments.some(x=>x.category==='project'));
  advance(g,offer.production.hours-1);assert.equal(p.phase,'complete');
  assert.equal(p.earned,offer.pilot.pay+offer.production.pay);assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
});
test('a paused reserve really fails the drill; it can be retested after dispatch restores B',()=>{
  const {g,act}=workspace(),{offer,p}=production(g,act);
  act('enterpriseHandover',{enterpriseId:offer.id,proceed:true});
  act('room',{room:2});act('setDispatchMode',{mode:'manual'});act('setDispatchCap',{category:'project',percent:0});
  advance(g,.25);assert.equal(p.handover.phase,'failed');assert.equal(p.down,.25);
  assert.ok(dispatch(g,'enterpriseHandover',{enterpriseId:offer.id,proceed:true}));
  act('setDispatchMode',{mode:'critical'});act('setDispatchCap',{category:'project',percent:100});advance(g,1.25);
  act('enterpriseHandover',{enterpriseId:offer.id,proceed:true});
  advance(g,1);assert.equal(p.handover.phase,'passed');
});
test('a program without a passed drill does not earn production even if both halls were healthy',()=>{
  const {g,act}=workspace(),{offer,p}=production(g,act);
  advance(g,offer.production.hours+1);
  assert.equal(p.phase,'failed');assert.equal(p.reason,'handover');
  assert.equal(p.earned,offer.pilot.pay);assert.equal(p.penalties,Math.round(offer.production.pay*offer.cancelRate));
  assert.equal(g.contracts.length,0);
});
