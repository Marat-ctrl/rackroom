import test from 'node:test';
import assert from 'node:assert/strict';
import {observeCampaign,recordCampaignSettlement,campaignStatus,clientReputation,validateCampaign,setCampaignVisibility} from '../campaign.mjs';
import {offers,negotiate} from '../commerce.mjs';
function game(){return {hour:0,marks:{sold:false},systems:[{site:'bedroom'}],operations:{rental:{income:0}},enterprise:[]};}
const progress=(g,key)=>campaignStatus(g).milestones.find(row=>row.id===key);
const observe=(g,step,input={})=>{g.hour+=step;observeCampaign(g,step,input);};
test('garage done requires both a completed sale and an actual garage',()=>{
  const g=game();g.marks.sold=true;observe(g,.25);
  assert.equal(progress(g,'garage').done,false);
  g.systems.push({site:'garage'});observe(g,.25);
  assert.equal(progress(g,'garage').done,true);
});
test('stable rack requires the same continuously healthy loaded rack for two hours',()=>{
  const g=game(), rack={room:2,id:'m2-1'};
  g.systems.push({site:'garage'},{units:[{id:rack.id,kind:'rack'}]});
  observe(g,1,{stable:[rack]});assert.equal(progress(g,'stableRack').progress,.5);
  observe(g,.25);assert.equal(progress(g,'stableRack').progress,0);
  observe(g,1,{stable:[rack]});observe(g,1,{stable:[rack]});
  assert.equal(progress(g,'stableRack').done,true);
  observe(g,1);assert.equal(progress(g,'stableRack').done,true);
});
test('a protected incident needs full real coverage plus its clean paid settlement',()=>{
  const g=game();
  const observation={room:2,type:'grid',start:4,length:2,healthyIds:['lease:0']};
  g.systems.push({site:'garage'},{units:[]});
  g.hour=4;
  observe(g,1,{incidents:[observation]});observe(g,1,{incidents:[observation]});
  assert.equal(progress(g,'incident').done,false);
  recordCampaignSettlement(g,{occurrence:'lease:1',paid:25,penalty:0});
  assert.equal(progress(g,'incident').done,false);
  recordCampaignSettlement(g,{occurrence:'lease:0',paid:25,penalty:1});
  assert.equal(progress(g,'incident').done,false);
  g.hour=8;
  const second={...observation,start:8,healthyIds:['lease:2']};
  observe(g,1,{incidents:[second]});observe(g,1,{incidents:[second]});
  recordCampaignSettlement(g,{occurrence:'lease:2',paid:25,penalty:0});
  assert.equal(progress(g,'incident').done,true);
});
test('an incident not observed from the beginning never qualifies',()=>{
  const g=game();
  const observation={room:2,type:'grid',start:4,length:2,healthyIds:['lease:0']};
  g.systems.push({site:'garage'},{units:[]});
  g.hour=5;observe(g,1,{incidents:[observation]});
  recordCampaignSettlement(g,{occurrence:'lease:0',paid:25,penalty:0});
  assert.equal(progress(g,'incident').done,false);
});
test('repeat client trust climbs to 12 percent and lowers after failures, without affecting others',()=>{
  const g=game();
  for(let i=0;i<5;i++)recordCampaignSettlement(g,{clientId:'gpu:0',paid:25,penalty:0});
  assert.equal(clientReputation(g,'gpu:0').bonusPct,12);
  assert.equal(clientReputation(g,'gpu:1').bonusPct,0);
  recordCampaignSettlement(g,{clientId:'gpu:0',paid:25,penalty:2});
  assert.equal(clientReputation(g,'gpu:0').bonusPct,4);
  recordCampaignSettlement(g,{clientId:'gpu:0',paid:0,penalty:2,cancelled:true});
  assert.equal(clientReputation(g,'gpu:0').bonusPct,0);
});
test('the campaign unlocks the expert deal after every real milestone, exactly once',()=>{
  const g=game(), rack={room:2,id:'m2-1'};
  g.systems.push({site:'garage'},{units:[{id:rack.id,kind:'rack'}]});
  g.marks.sold=true;observe(g,1,{stable:[rack]});observe(g,1,{stable:[rack]});
  g.hour=4;
  const incident={room:2,type:'net',start:4,length:2,healthyIds:['lease:0']};
  observe(g,1,{incidents:[incident]});observe(g,1,{incidents:[incident]});
  recordCampaignSettlement(g,{occurrence:'lease:0',paid:25,penalty:0});
  assert.equal(campaignStatus(g).unlocked,false);
  g.enterprise.push({phase:'complete',closedAt:6});
  observe(g,.25);assert.equal(campaignStatus(g).unlocked,true);
  const ts=campaignStatus(g).unlockHour;
  observe(g,1);assert.equal(campaignStatus(g).unlockHour,ts);
  assert.equal(validateCampaign(g),true);
});

test('campaign visibility is optional and hiding never loses earned progress',(t)=>{
  const g=game();
  assert.equal(setCampaignVisibility(g,false),null);
  g.marks.sold=true;g.systems.push({site:'garage'});observe(g,.25);
  assert.equal(campaignStatus(g).enabled,false);
  assert.equal(progress(g,'garage').done,true);
  assert.equal(setCampaignVisibility(g,true),null);
  assert.equal(campaignStatus(g).enabled,true);
});

test('returning client quote and ceiling rise transparently after a clean paid term',()=>{
  const g=game();g.stage=1;g.room=0;
  const before=offers(g).find(o=>o.key==='gpu');
  recordCampaignSettlement(g,{clientId:before.clientId,client:before.client,paid:before.pay,penalty:0});
  const after=offers(g).find(o=>o.key==='gpu');
  assert.equal(after.bonusPct,4);assert.equal(after.pay,Math.round(before.pay*1.04));
  assert.equal(after.budget,Math.round(before.budget*1.04));
  assert.equal(after.basePay,before.pay);assert.equal(before.bonusPct,0);
  assert.equal(negotiate(g,after.id,{pay:after.budget}).offer.pay,after.budget);
  assert.equal(offers(g).find(o=>o.key==='colo').bonusPct,0);
});
