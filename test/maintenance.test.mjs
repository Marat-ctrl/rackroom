import test from 'node:test';
import assert from 'node:assert/strict';
import {initMaintenance,dispatchMaintenance,stepMaintenance,maintenancePreview,maintenanceLocked,
  maintenanceOffline,maintenanceCondition,maintenanceWarm,recordMaintenanceSettlement,validateMaintenance} from '../maintenance.mjs';
function bench(mode='serve'){
  const source={id:1,room:1,rack:'R1',kind:'gpu',mode,temp:72,tripped:false};
  const spare={id:2,room:1,rack:'R2',kind:'gpu',mode:'idle',temp:38,tripped:false};
  const model={id:4,key:'text',name:'Text',room:1,phase:'live',ids:[1]};
  const contract={id:'gpu-01',offer:{client:'Studio'},key:'gpu',room:1,ids:[1]};
  const g={hour:0,cash:900,rigs:[source,spare],contracts:mode==='rent'?[contract]:[],models:mode==='serve'?[model]:[]};
  const ledger=[],hooks={gear:{gpu:{kw:.64,vram:8,compute:1}},sameZone:()=>true,available:()=>true,
    fits:()=>null,cash:(n,label)=>{g.cash+=n;ledger.push({n,label});},log:(label,n)=>ledger.push({n,label})};
  initMaintenance(g);
  const act=(action,args)=>dispatchMaintenance(g,action,args,hooks);
  const step=(hours,factors=[1,1])=>{g.hour+=hours;stepMaintenance(g,hours,new Map(factors.map((level,i)=>[i+1,level])),hooks);};
  return {g,hooks,source,spare,model,contract,ledger,act,step};
}
test('wear is deterministic and heat increases actual workload wear',()=>{
  const a=bench(), b=bench(), c=bench();
  c.source.temp=90;
  for(let i=0;i<60;i++){a.step(.125);b.step(.125);c.step(.125);}
  assert.deepEqual(a.g.maintenance.wear,b.g.maintenance.wear);
  assert.ok(maintenanceCondition(a.g,1)<100);
  assert.ok(maintenanceCondition(c.g,1)<maintenanceCondition(a.g,1));
  assert.equal(maintenanceCondition(a.g,2),100);
});
test('warm transfer moves live API to spare on a distinct rack and downtime is zero',()=>{
  const {g,source,spare,model,ledger,act,step}=bench();
  assert.equal(act('buyPart',{kind:'fan'}),null);
  const cash=g.cash;
  assert.equal(act('scheduleMaintenance',{id:1,targetId:2,kind:'fan'}),null);
  assert.ok(maintenanceLocked(g,1));assert.ok(maintenanceLocked(g,2));
  step(.125);assert.ok(maintenanceWarm(g,2));assert.equal(source.mode,'serve');
  for(let i=0;i<13;i++)step(.125);
  assert.equal(g.cash,cash);assert.deepEqual(model.ids,[2]);assert.equal(spare.mode,'serve');assert.equal(source.mode,'idle');
  assert.equal(maintenanceOffline(g,1),false);assert.equal(g.maintenance.history[0].downtime,0);
  assert.equal(ledger.filter(x=>x.n<0).length,1);assert.ok(validateMaintenance(g));
});
test('ordinary contract downtime is recorded and real payout attaches after settlement',()=>{
  const {g,act,contract,step}=bench('rent');
  act('buyPart',{kind:'psu'});
  act('scheduleMaintenance',{id:1,kind:'psu'});
  step(.125);assert.ok(maintenanceOffline(g,1));
  for(let i=0;i<18;i++)step(.125,[0,1]);
  assert.deepEqual(contract.ids,[1]);assert.ok(g.maintenance.history[0].downtime>.5);
  recordMaintenanceSettlement(g,'gpu-01',{payout:150,penalty:5});
  assert.equal(g.maintenance.history[0].penalty,5);
});
test('incompatible spare, conflicting plans and corrupted saves are rejected',()=>{
  const {g,spare,act,hooks}=bench();
  act('buyPart',{kind:'drive'});
  spare.rack='R1';
  assert.ok(maintenancePreview(g,{id:1,targetId:2,kind:'drive'},hooks).error);
  spare.rack='R2';
  assert.equal(act('scheduleMaintenance',{id:1,targetId:2,kind:'drive',start:2}),null);
  assert.ok(act('scheduleMaintenance',{id:2,kind:'drive'}));
  assert.equal(act('cancelMaintenance',{id:1}),null);
  assert.equal(g.maintenance.parts.drive,1);
  assert.ok(validateMaintenance(g));
  g.maintenance.parts.fan=-1;assert.equal(validateMaintenance(g),false);
});
test('a deferred repair causes one unscheduled outage and tracks affected contract downtime',()=>{
  const {g,ledger,act,step}=bench('rent');
  g.maintenance.wear[1]={fan:.015,psu:92,drive:85};
  step(.25);
  assert.equal(maintenanceOffline(g,1),true);
  assert.equal(ledger.filter(x=>x.label.includes('Внеплановый отказ')).length,1);
  step(1,[0,1]);
  assert.equal(g.maintenance.failures.length,1);
  assert.ok(g.maintenance.failures[0].downtime>=1);
  assert.ok(g.maintenance.failures[0].serviceDown>=1);
  recordMaintenanceSettlement(g,'gpu-01',{payout:150,penalty:5});
  assert.equal(g.maintenance.failures[0].penalty,5);
  act('buyPart',{kind:'fan'});
  act('scheduleMaintenance',{id:1,kind:'fan'});
  for(let i=0;i<10;i++)step(.125,[0,1]);
  assert.ok(g.maintenance.failures[0].ended>g.maintenance.failures[0].started);
  assert.equal(maintenanceOffline(g,1),false);
  assert.ok(validateMaintenance(g));
  assert.equal(ledger.filter(x=>x.label.includes('Внеплановый отказ')).length,1);
});
