import test from 'node:test';
import assert from 'node:assert/strict';
import {changePower,electricalPower,generatorTerms,planPower,previewPowerChange,stepPower,validateElectricalPower} from '../power-control.mjs';
import {powerPanel,powerRackPath} from '../power-ui.mjs';

const system=()=>({power:true,units:[{id:'left',kind:'rack',slot:0,zone:2},{id:'right',kind:'rack',slot:1,zone:0}]});
function act(sys,action,args,hooks){assert.equal(changePower(sys,action,args,hooks),null);}
function job(id,rigId,rack,kw,dual=false,category='mining',zone=2){
  return {id,category,zone,label:id,rigs:[{id:rigId,rack,kw,dual}]};
}
const base={installedKw:8,upsCapacityKWh:2,gridAvailable:true,step:.25};
const lookup=(plan,id)=>plan.assignments.find(a=>a.id===id);
const circuit=(plan,rigId)=>plan.routes.find(r=>r.rigId===rigId).circuit;

test('an isolated A disconnects single-input gear; dual gear survives only if B can bear it',()=>{
  const s=system();
  act(s,'assignPowerRack',{id:'left',circuits:['A','B']});
  act(s,'setPowerLimit',{circuit:'B',kw:1.6});
  const single=job('single',1,'left',.62), dual=job('dual',2,'left',1.45,true,'api');
  const snapshot=JSON.stringify(s);
  const supported=planPower(s,{...base,tasks:[single,dual],failedCircuits:['A']});
  assert.equal(JSON.stringify(s),snapshot);
  assert.equal(circuit(supported,1),null);
  assert.equal(lookup(supported,'single').reason,'single-input');
  assert.equal(circuit(supported,2),'B');
  assert.equal(supported.zones[0].zone,2);
  assert.equal(s.units[0].zone,2);
  act(s,'setPowerLimit',{circuit:'B',kw:1});
  const overloaded=planPower(s,{...base,tasks:[single,dual],failedCircuits:['A']});
  assert.equal(lookup(overloaded,'dual').reason,'circuit-cap');
  assert.deepEqual(overloaded.eligibleTaskIds,[]);
});
test('A and B share one feed and a per-task override reallocates that one budget',()=>{
  const s=system();
  act(s,'assignPowerRack',{id:'right',circuits:['B']});
  act(s,'setPowerLimit',{circuit:'A',kw:6});
  act(s,'setPowerLimit',{circuit:'B',kw:6});
  act(s,'setPowerLimit',{circuit:'shared',kw:5});
  const shared={...base,installedKw:4,overheadKw:.10,loadFactor:1.26,
    tasks:[job('rental',1,'left',2,false,'rental'),job('miner',2,'right',2)]};
  const normal=planPower(s,shared);
  assert.equal(normal.sharedCap,4);
  assert.ok(normal.meterKw<=4);
  assert.deepEqual(normal.eligibleTaskIds,['rental']);
  assert.equal(lookup(normal,'miner').reason,'shared-cap');
  assert.match(changePower(s,'setPowerPriority',{id:'missing',priority:3},{validTask:()=>false}),/не найдена/);
  act(s,'setPowerPriority',{id:'miner',priority:2});
  const override=planPower(s,shared);
  assert.deepEqual(override.eligibleTaskIds,['miner']);
  assert.equal(circuit(override,2),'B');
  assert.ok(override.circuits.A.drawKw+override.circuits.B.drawKw+override.facilityKw<=4);
});
test('an actual loaded UPS discharges once, then delayed generation uses finite fuel against its own rating',()=>{
  const s=system();
  act(s,'assignPowerRack',{id:'left',circuits:['A','B']});
  let cash=2000;
  act(s,'installGenerator',{}, {cash,charge:delta=>cash+=delta});
  assert.equal(cash,2000-generatorTerms.price);
  const tasks=[job('small',1,'left',1.25,true,'api'),job('heavy',2,'left',6.2,true)];
  const outage={...base,installedKw:9,upsCapacityKWh:1.1,tasks,gridAvailable:false};
  for(let i=0;i<3;i++){
    const p=planPower(s,outage);
    assert.equal(p.generator.phase,'starting');
    assert.equal(p.source,'ups');
    assert.equal(lookup(p,'heavy').reason,'ups-cap');
    const energy=stepPower(s,p,{step:.25,actualKw:.8});
    assert.ok(Math.abs(energy.usedKWh-.2)<1e-10);
    assert.equal(energy.fuelLiters,0);
  }
  assert.ok(Math.abs(electricalPower(s).upsKWh-.5)<1e-9);
  const generator=planPower(s,outage);
  assert.equal(generator.source,'generator');assert.equal(generator.generator.phase,'running');assert.equal(generator.capacityKw,6);
  assert.equal(lookup(generator,'heavy').reason,'generator-cap');
  stepPower(s,generator,{step:.25,actualKw:1});
  assert.ok(electricalPower(s).generator.fuelLiters<generatorTerms.includedLiters);
  assert.ok(Math.abs(electricalPower(s).upsKWh-.5)<1e-9);
  s.electricalPower.generator.fuelLiters=0;
  const remaining=planPower(s,outage);
  assert.equal(remaining.source,'ups');
  stepPower(s,remaining,{step:.25});
  const partial=planPower(s,outage);
  assert.equal(partial.source,'ups');
  assert.equal(partial.eligibleTaskIds.length,0);
  stepPower(s,partial,{step:.5,actualKw:0});
  s.electricalPower.upsKWh=0;
  const dead=planPower(s,outage);
  assert.equal(dead.source,'none');
  assert.equal(lookup(dead,'small').reason,'generator-fuel');
});
test('mains recovery keeps dual-input loads on B until A really stays stable',()=>{
  const s=system();
  act(s,'assignPowerRack',{id:'left',circuits:['A','B']});
  const options={...base,tasks:[job('dual',2,'left',1,true)]};
  function turn(failedCircuits=[]){
    const p=planPower(s,{...options,failedCircuits});
    stepPower(s,p,{step:.25});
    return circuit(p,2);
  }
  assert.equal(turn(['A']),'B');
  assert.equal(turn(),'B');assert.equal(turn(),'B');
  assert.equal(turn(['A']),'B');
  assert.equal(turn(),'B');assert.equal(turn(),'B');assert.equal(turn(),'B');
  assert.equal(turn(),'A');
  assert.equal(turn(),'A');
  assert.equal(turn(['A']),'B');
  assert.equal(turn(),'B');
  assert.ok(validateElectricalPower(JSON.parse(JSON.stringify(s))));
});
test('paid generator changes validate and are atomic; old snapshots remain unchanged',()=>{
  const s=system(), saved=JSON.stringify(s);
  assert.equal(electricalPower(s).enabled,false);
  assert.ok(validateElectricalPower(s));
  assert.equal(JSON.stringify(s),saved);
  let charge=0;
  const unaffordable=previewPowerChange(s,'installGenerator',{},100);
  assert.ok(unaffordable.error);assert.equal(unaffordable.price,720);
  assert.ok(changePower(s,'installGenerator',{}, {cash:100,charge:delta=>charge+=delta}));
  assert.equal(charge,0);assert.equal(JSON.stringify(s),saved);
  assert.ok(changePower(s,'assignPowerRack',{id:'not-a-rack',circuits:['A']}));
  act(s,'installGenerator');
  assert.ok(changePower(s,'refuelGenerator',{liters:99}));
  act(s,'refuelGenerator',{liters:2},{charge:delta=>charge+=delta});
  assert.equal(charge,-9.6);
  assert.equal(electricalPower(s).generator.fuelLiters,8);
  assert.ok(validateElectricalPower(s));
  s.electricalPower.racks.unknown=['A'];assert.ok(!validateElectricalPower(s));
});
test('panel shows failed route and keeps task names as text',()=>{
  const s=system();act(s,'assignPowerRack',{id:'left',circuits:['A','B']});
  const p=planPower(s,{...base,tasks:[{...job('leased',1,'left',1.2),label:'<b>Аренда</b>'}],failedCircuits:['A']});
  const panel=powerPanel({system:s,plan:p});
  assert.match(panel,/data-power-rack="left"/);
  assert.match(panel,/data-power-priority="leased"/);
  assert.match(panel,/&lt;b&gt;Аренда&lt;\/b&gt;/);
  assert.match(panel,/Контур отключён/);
  assert.match(powerRackPath(p,'left'),/Один ввод, его контур отключён/);
});

test('buying or rearming a generator after the failure still requires the full start delay',()=>{
  const s=system();
  act(s,'setPowerMode',{enabled:true,upsKWh:0});
  const outage={...base,gridAvailable:false,tasks:[job('r',1,'left',1)]};
  for(let i=0;i<6;i++)stepPower(s,planPower(s,outage),{step:.25});
  act(s,'installGenerator');
  assert.equal(planPower(s,outage).generator.phase,'starting');
  for(let i=0;i<3;i++)stepPower(s,planPower(s,outage),{step:.25});
  assert.equal(planPower(s,outage).source,'generator');
  act(s,'armGenerator',{on:false});
  assert.equal(planPower(s,outage).source,'none');
  act(s,'armGenerator',{on:true});
  assert.equal(planPower(s,outage).generator.phase,'starting');
});

test('one multi-device job never reserves only a subset of its inputs',()=>{
  const s=system();
  act(s,'assignPowerRack',{id:'left',circuits:['A','B']});
  act(s,'assignPowerRack',{id:'right',circuits:['B']});
  act(s,'setPowerLimit',{circuit:'B',kw:2.1});
  const bundle={id:'lease',category:'rental',zone:0,rigs:[{id:1,rack:'left',kw:1.2,dual:true},{id:2,rack:'right',kw:1.2}]};
  const solo=job('miner',3,'right',1.8);
  const p=planPower(s,{...base,tasks:[bundle,solo],failedCircuits:['A']});
  assert.equal(lookup(p,'lease').reason,'circuit-cap');
  assert.deepEqual(p.eligibleTaskIds,['miner']);
  assert.ok(Math.abs(p.circuits.B.drawKw-1.8)<1e-10);
});

test('tenant capacity is split proportionally over its real rack placement without extra kW',async()=>{
  const {tenantPowerLoads}=await import('../power-control.mjs');
  const s=system();
  act(s,'assignPowerRack',{id:'left',circuits:['A']});
  act(s,'assignPowerRack',{id:'right',circuits:['B']});
  const mounts=[{rack:'left',size:4},{rack:'right',size:8},{rack:'right',size:4}];
  const auxLoads=tenantPowerLoads(1.6,mounts);
  assert.deepEqual(auxLoads,[{rack:'left',kw:.4},{rack:'right',kw:1.2000000000000002}]);
  const tenant={id:'colo',category:'rental',zone:0,rigs:[],auxKw:1.6,auxLoads};
  const p=planPower(s,{...base,tasks:[tenant]});
  assert.equal(p.eligibleTaskIds[0],'colo');
  assert.ok(Math.abs(p.totalKw-1.6)<1e-10);
  assert.ok(Math.abs(p.circuits.A.drawKw-.4)<1e-10);
  assert.ok(Math.abs(p.circuits.B.drawKw-1.2)<1e-10);
  assert.deepEqual(planPower(s,{...base,tasks:[tenant],failedCircuits:['A']}).eligibleTaskIds,[]);
});
