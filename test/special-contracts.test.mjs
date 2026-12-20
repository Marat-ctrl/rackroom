import test from 'node:test';
import assert from 'node:assert/strict';
import {previewSpecial,signSpecial,specialOffers,stepSpecial,validateSpecial} from '../special-contracts.mjs';
import {specialContractPanel} from '../special-contracts-ui.mjs';

function fixture(){
  const g={hour:0,cash:1000,contracts:[],systems:[{units:[]},{units:[]}],rigs:[
    {id:1,room:0,mode:'idle',vram:16},{id:2,room:0,mode:'idle',vram:8}]};
  const runtime={down:new Set(),performance:1,latency:90,settle:[]};
  const hooks={
    plan(s,room,offer,ids){
      if(offer.key==='gpu'){
        const candidates=s.rigs.filter(r=>r.room===room&&r.mode==='idle'&&r.vram>=offer.vram).map(r=>r.id);
        if(new Set(ids).size!==offer.gpus||ids.length!==offer.gpus||!ids.every(id=>candidates.includes(id)))return {error:'Нет свободных GPU',candidates};
        return {candidates,leg:{id:offer.id,key:offer.key,offer,room,ids,mounts:[],elapsed:0,down:0}};
      }
      if(s.contracts.some(row=>row.room===room&&row.mounts.length))return {error:'Нет свободных U'};
      return {leg:{id:offer.id,key:offer.key,offer,room,ids:[],mounts:[{rack:'r:'+room,size:8,u:0}],elapsed:0,down:0}};
    },
    reserve(s,leg){for(const r of s.rigs)if(leg.ids.includes(r.id))r.mode='rent';},
    release(s,leg){for(const r of s.rigs)if(leg.ids.includes(r.id))r.mode='idle';},
    healthy:leg=>!runtime.down.has(leg.room),
    cash:(s,n)=>s.cash+=n,
    latency:()=>runtime.latency,
    performance:()=>runtime.performance,
    settled:(p,payout,penalty)=>runtime.settle.push({id:p.id,payout,penalty})
  };
  return {g,hooks,runtime,step(dt){g.hour+=dt;stepSpecial(g,dt,hooks);assert.equal(validateSpecial(g),true);}};
}
const batch={key:'batch',rooms:[0],ids:[[1,2]]};
const peak={key:'peak',rooms:[0],ids:[[1]]};
const migration={key:'migration',rooms:[0,1]};

test('batch reserves actual equipment, forbids double booking and earns on work rather than uptime',()=>{
  const {g,hooks,runtime,step}=fixture();
  assert.equal(signSpecial(g,batch,hooks),null);
  assert.equal(g.rigs[0].mode,'rent');
  assert.match(previewSpecial(g,peak,hooks).error,/GPU/);
  runtime.down.add(0);step(2);
  runtime.down.clear();step(13);
  assert.equal(g.cash,1560);
  assert.equal(g.specialContracts[0].reason,'delivered');
  assert.equal(g.contracts.length,0);
  assert.ok(g.rigs.every(r=>r.mode==='idle'));
});
test('batch throttling can cause deadline loss even without downtime',()=>{
  const {g,hooks,runtime,step}=fixture();
  signSpecial(g,batch,hooks);
  runtime.performance=.6;step(18);
  assert.equal(g.specialContracts[0].reason,'deadline');
  assert.equal(g.specialContracts[0].down,0);
  assert.equal(g.cash,945);
});
test('peak charges for healthy late requests separately from outage',()=>{
  const {g,hooks,runtime,step}=fixture();
  signSpecial(g,peak,hooks);
  step(8);
  runtime.latency=180;step(3);
  runtime.down.add(0);step(1);
  assert.deepEqual(runtime.settle.map(r=>[r.payout,r.penalty]),[[334,186]]);
  assert.equal(g.cash,1334);
});
test('migration performs atomic two-hall hold and releases only source at cutover',()=>{
  const {g,hooks,runtime,step}=fixture();
  assert.match(previewSpecial(g,{...migration,rooms:[0,0]},hooks).error,/разных/);
  assert.equal(signSpecial(g,migration,hooks),null);
  assert.equal(g.contracts.length,2);
  runtime.down.add(1);step(4);
  runtime.down.clear();step(4);
  assert.equal(g.specialContracts[0].cutoverDone,true);
  assert.deepEqual(g.contracts.map(row=>row.room),[1]);
  runtime.down.add(0);step(6);
  assert.equal(g.specialContracts[0].reason,'delivered');
  assert.equal(g.cash,1980);
});
test('migration interrupted by broken replication or service outage has distinct explanations',()=>{
  const a=fixture();
  signSpecial(a.g,migration,a.hooks);
  a.step(6);
  a.runtime.down.add(1);a.step(1);
  a.runtime.down.clear();a.step(1);
  assert.equal(a.g.specialContracts[0].reason,'copy');
  const b=fixture();
  signSpecial(b.g,migration,b.hooks);
  b.runtime.down.add(0);b.step(1);
  assert.equal(b.g.specialContracts[0].reason,'continuity');
  assert.equal(b.g.contracts.length,0);
});
test('stale offers and saves detached from physical holds are rejected',()=>{
  const {g,hooks}=fixture();
  const offerId=specialOffers(g)[0].id;
  g.hour=37;
  assert.match(signSpecial(g,{...batch,offerId},hooks),/сменилось/);
  assert.equal(signSpecial(g,batch,hooks),null);
  assert.match(specialContractPanel(g,{selection:batch,preview:previewSpecial(g,batch,hooks)}),/GPU/);
  assert.equal(validateSpecial(JSON.parse(JSON.stringify(g))),true);
  g.contracts.length=0;
  assert.equal(validateSpecial(g),false);
});
