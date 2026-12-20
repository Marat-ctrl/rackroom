import test from 'node:test';
import assert from 'node:assert/strict';
import { applyInfrastructure, infrastructureCapacity, migrateInfrastructure, previewInfrastructure, rackMount, rigConnected, validateInfrastructure } from '../infra.mjs';

const fresh = () => ({stage:1,room:0,cash:2000,systems:[{power:true,units:[]}],rigs:[],contracts:[]});
const build = (g,kind,slot,zone=0) => {
  assert.equal(applyInfrastructure(g,'build',{kind,slot,zone}),null);
  return g.systems[0].units.at(-1);
};

test('a blank hall has no utilities and floor positions cannot overlap',()=>{
  const g=fresh();
  assert.equal(infrastructureCapacity(g).feed,0);
  build(g,'feed',0);
  assert.ok(applyInfrastructure(g,'build',{kind:'rack',slot:0}));
  assert.ok(applyInfrastructure(g,'build',{kind:'rack',slot:12}));
  assert.equal(g.systems[0].units.length,1);
});

test('one rack accepts multiple servers, but overlapping lines or loads past U24 cannot mount',()=>{
  const g=fresh(), rack=build(g,'rack',0);
  const a=rackMount(g,{rack:rack.id,u:2,size:8});
  assert.equal(a.error,null);
  g.rigs.push({id:1,room:0,kind:'server',rack:rack.id,slot:0,u:a.u});
  assert.ok(rackMount(g,{rack:rack.id,u:7,size:4,gearSizes:{server:8}}).error);
  assert.ok(rackMount(g,{rack:rack.id,u:22,size:4,gearSizes:{server:8}}).error);
  assert.equal(rackMount(g,{rack:rack.id,u:10,size:8,gearSizes:{server:8}}).error,null);
  assert.ok(applyInfrastructure(g,'sellUnit',{id:rack.id,proceed:true}));
  assert.ok(validateInfrastructure(g,{server:8}));
});

test('changing rack circuits can disconnect gear and visibly records affected reservations',()=>{
  const g=fresh(), rack=build(g,'rack',0,1);
  const feed=build(g,'feed',1), net=build(g,'net',2);
  const rig={id:1,room:0,kind:'server',rack:rack.id,slot:0,u:0,mode:'rent'};
  g.rigs.push(rig);
  assert.equal(rigConnected(g,rig,true),false);
  assert.equal(applyInfrastructure(g,'routeUnit',{id:rack.id,zone:0}),null);
  assert.equal(rigConnected(g,rig,true),true);
  g.contracts.push({id:1,room:0,ids:[1]});
  assert.ok(applyInfrastructure(g,'routeUnit',{id:rack.id,zone:1,proceed:true}));
  const change=previewInfrastructure(g,'sellUnit',{id:net.id});
  assert.equal(change.error,null);
  assert.deepEqual(change.impact.rigs,[1]);
  assert.deepEqual(change.impact.contracts,[1]);
  assert.ok(applyInfrastructure(g,'sellUnit',{id:net.id}));
  assert.equal(applyInfrastructure(g,'sellUnit',{id:net.id,proceed:true}),null);
  assert.equal(rigConnected(g,rig,true),false);
  assert.ok(infrastructureCapacity(g).feed>0 && feed.id);
});

test('a relocation keeps rack assignments and rotation; moving into occupied tiles is rejected',()=>{
  const g=fresh(), rack=build(g,'rack',0);
  build(g,'feed',1);
  g.rigs.push({id:1,room:0,kind:'server',rack:rack.id,slot:0,u:0,mode:'idle'});
  assert.ok(applyInfrastructure(g,'moveUnit',{id:rack.id,slot:1}));
  assert.equal(applyInfrastructure(g,'moveUnit',{id:rack.id,slot:2,rotation:3}),null);
  assert.equal(g.rigs[0].slot,2);
  assert.equal(g.systems[0].units[0].rotation,3);
  assert.ok(validateInfrastructure(g,{server:8}));
});

test('client allocations consume specific U and forbid rack movement or sale while rented',()=>{
  const g=fresh(), rack=build(g,'rack',0);
  g.contracts.push({id:'c1',room:0,ids:[],mounts:[{rack:rack.id,u:4,size:8}]});
  assert.ok(rackMount(g,{rack:rack.id,u:6,size:8}).error);
  assert.equal(rackMount(g,{rack:rack.id,u:12,size:8}).error,null);
  assert.ok(applyInfrastructure(g,'moveUnit',{id:rack.id,slot:4,proceed:true}));
  assert.ok(applyInfrastructure(g,'sellUnit',{id:rack.id,proceed:true}));
});

test('legacy twelve full racks survive migration with old capacities and exact rig IDs',()=>{
  const g=fresh();
  delete g.systems[0].units;
  Object.assign(g.systems[0],{feed:1,cool:2,ups:1,net:1,backup:6});
  g.rigs=Array.from({length:12},(_,i)=>({id:i+1,room:0,kind:'server',slot:i,u:0,mode:'mine'}));
  migrateInfrastructure(g,{server:8});
  assert.equal(g.rigs.length,12);
  assert.deepEqual(g.rigs.map(r=>r.id),Array.from({length:12},(_,i)=>i+1));
  assert.equal(infrastructureCapacity(g).feed,11.2);
  assert.equal(infrastructureCapacity(g).net,9);
  assert.equal(infrastructureCapacity(g).ups,8);
  assert.ok(validateInfrastructure(g,{server:8}));
});

test('colocation planning finds contiguous U in one circuit without mutating state',async()=>{
  const {planColocation}=await import('../infra.mjs');
  const g=fresh(), a=build(g,'rack',0,0), b=build(g,'rack',1,1);
  g.rigs.push({id:1,kind:'server',room:0,rack:a.id,slot:0,u:9});
  g.contracts.push({key:'colo',room:0,ids:[],zone:1,mounts:[{rack:b.id,u:0,size:8}]});
  const before=JSON.stringify(g);
  assert.deepEqual(planColocation(g,{quantity:2,size:8,zone:1,gearSizes:{server:8}}),{
    zone:1,
    mounts:[{rack:b.id,u:8,size:8},{rack:b.id,u:16,size:8}]
  });
  assert.equal(planColocation(g,{quantity:2,size:8,zone:0,gearSizes:{server:8}}),null);
  assert.equal(JSON.stringify(g),before);
});
