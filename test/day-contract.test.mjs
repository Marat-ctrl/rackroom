import test from 'node:test';
import assert from 'node:assert/strict';
import {dayContractAction,stepDayContract,dayContractBusy,dayContractIncident,validateDayContract} from '../day-contract.mjs';

const make=()=>({hour:0,rooms:2,room:1,cash:1000,systems:[{}, {units:[]}],rigs:[
  {id:1,room:1,mode:'idle',slot:0},{id:2,room:1,mode:'idle',slot:1}
]});
const gear={compute:4.2,vram:48,apiKw:.82};
const sign=(g,plan,ids)=>dayContractAction(g,'dayContractSign',{plan,ids},{gear:()=>gear,eligible:r=>r.mode==='idle'&&!r.client});
const run=(g,{speed=5,fault=1}={})=>{
  const invoices=[];
  for(let i=1;i<=96;i++){
    g.hour=i/4;
    const event=dayContractIncident(g,g.room);
    const broken=event&&g.hour>=event.start;
    const grid=true;
    stepDayContract(g,.25,{efficiency:new Map(g.rigs.map(r=>[r.id,1])),
      zones:()=>[{zone:0,online:true,network:true,netAvailable:broken?fault:speed}],gear:()=>gear,zone:()=>0,
      tariff:1,grid:()=>grid,cash:(amount,label)=>{g.cash+=amount;invoices.push({amount,label});}});
    assert.equal(validateDayContract(g),true);
  }
  return invoices;
};
test('real-time contract meets SLA with two GPUs and working reserve during known network incident',()=>{
  const g=make();
  assert.equal(sign(g,'realtime',[1,2]),null);
  assert.deepEqual(dayContractIncident(g,1),{type:'net',start:8,length:2,contract:true});
  assert.equal(dayContractBusy(g,1),true);
  const bills=run(g,{fault:5});
  const c=g.dayContract;
  assert.equal(c.phase,'won');
  assert.equal(c.served,c.requested);assert.equal(c.penalty,0);
  assert.ok(c.energy>24);
  assert.equal(bills.length,1);assert.equal(g.cash,1000+c.payout);
  assert.equal(dayContractBusy(g,1),false);
});
test('existing single GPU serves flexible peak with a queue, drains it and is released for night training',()=>{
  const g=make();assert.equal(sign(g,'flexible',[1]),null);
  g.hour=16;assert.equal(dayContractBusy(g,1),false);
  g.hour=0;
  run(g);
  assert.equal(g.dayContract.phase,'won');
  assert.ok(g.dayContract.maxQueue>0);
  assert.equal(g.dayContract.served,g.dayContract.requested);
});
test('outage, poor cooling and overlapping resource selection cannot yield free service',()=>{
  const g=make();g.rigs[1].client=true;
  assert.ok(sign(g,'realtime',[1,2]));
  assert.ok(sign(g,'realtime',[1,1]));
  assert.equal(sign(g,'realtime',[1]),null);
  const other=run(g,{fault:0});
  assert.equal(g.dayContract.phase,'failed');assert.ok(g.dayContract.penalty>0);
  assert.ok(g.dayContract.down>0);
  assert.equal(other.reduce((n,x)=>n+x.amount,0),g.dayContract.payout-g.dayContract.penalty);
});
