import test from 'node:test';
import assert from 'node:assert/strict';
import {equipmentVariants,facilityVariants,facilitySpec} from '../equipment-catalog.mjs';
import {newGame,dispatch,encode,decode} from '../sim.mjs';
import {infrastructureCapacity,previewInfrastructure,applyInfrastructure,validateInfrastructure,rackMount} from '../infra.mjs';
import {hallLayouts,hallLayoutPrice} from '../hall-layouts.mjs';

function hall(layout){
  const g=newGame();
  g.cash=5_000;
  assert.equal(dispatch(g,'hall',{layout}),null);
  return g;
}

test('two GPU choices trade rack density against VRAM, power and upkeep',()=>{
  const compact=equipmentVariants['gpu-compact'], inference=equipmentVariants['gpu-inference'];
  assert.equal(compact.u,2);
  assert(inference.vram>compact.vram);
  assert(inference.compute/inference.kw>compact.compute/compact.kw);
  assert.notEqual(inference.maintenanceFactor,compact.maintenanceFactor);
  assert.equal(inference.hall,true);
  assert(inference.dual);
});

test('each facility variant keeps its base kind and uses its own price, capacity and resale',()=>{
  assert.equal(Object.keys(facilityVariants).length,4);
  const g=hall('standard');
  const variants=['feed-high','ups-long','cool-row','cool-liquid'];
  for(const [slot,variant] of variants.entries()){
    const spec=facilityVariants[variant];
    const args={kind:spec.kind,variant,slot};
    assert.equal(previewInfrastructure(g,'build',args).price,spec.price);
    assert.equal(applyInfrastructure(g,'build',args),null);
    const unit=g.systems[g.room].units.find(unit=>unit.slot===slot);
    assert.deepEqual(facilitySpec(unit),spec);
    assert.equal(previewInfrastructure(g,'sellUnit',{id:unit.id}).price,-Math.round(spec.price*.6));
    assert(spec.maintenancePerHour>0);
  }
  const cap=infrastructureCapacity(g);
  assert.equal(cap.feed,facilityVariants['feed-high'].capacity);
  assert.equal(cap.ups,facilityVariants['ups-long'].capacity);
  assert.equal(cap.cool,facilityVariants['cool-row'].capacity+facilityVariants['cool-liquid'].capacity);
  assert.equal(validateInfrastructure(g),true);
  assert.deepEqual(decode(encode(g)).systems[g.room].units,g.systems[g.room].units);
  const unit=g.systems[g.room].units[0];
  unit.variant='ups-long';
  assert.equal(validateInfrastructure(g),false);
  assert.match(previewInfrastructure(g,'build',{kind:'feed',variant:'cool-row',slot:8}).error,/не подходит/);
});

test('retrofit constrains placement and caps one shared feed split across zones',()=>{
  const g=hall('retrofit');
  const layout=hallLayouts.retrofit;
  const [a,b]=layout.constraints.engineeringSlots;
  assert.equal(layout.slots.length,9);
  assert.equal(hallLayoutPrice(layout.id),layout.price);
  assert.match(previewInfrastructure(g,'build',{kind:'rack',slot:a}).error,/инженерн/);
  const rackTile=layout.slots.findIndex((_,tile)=>!layout.constraints.engineeringSlots.includes(tile));
  assert.match(previewInfrastructure(g,'build',{kind:'feed',slot:rackTile}).error,/инженерн/);
  assert.equal(applyInfrastructure(g,'build',{kind:'feed',variant:'feed-high',slot:a,zone:0}),null);
  assert.equal(applyInfrastructure(g,'build',{kind:'feed',variant:'feed-high',slot:b,zone:1}),null);
  assert.equal(infrastructureCapacity(g).feed,layout.constraints.feedKw);
  assert.deepEqual(infrastructureCapacity(g).zones.map(z=>z.feed),[layout.constraints.feedKw/2,layout.constraints.feedKw/2,0]);
  assert.equal(validateInfrastructure(g),true);
  const [unit]=g.systems[g.room].units;
  assert.match(previewInfrastructure(g,'moveUnit',{id:unit.id,slot:rackTile}).error,/инженерн/);
  unit.slot=rackTile;
  assert.equal(validateInfrastructure(g),false);
});

test('edge and existing floor plans preserve distinct footprints and legacy defaults',()=>{
  const g=hall('edge');
  assert.equal(hallLayouts.edge.slots.length,6);
  assert(hallLayouts.edge.constraints.feedKw<hallLayouts.retrofit.constraints.feedKw);
  const standard=hall('standard');
  assert.equal(applyInfrastructure(standard,'build',{kind:'rack',slot:0}),null);
  const rack=standard.systems[standard.room].units.find(row=>row.kind==='rack');
  assert.equal(rackMount(standard,{rack:rack.id,size:2,u:22}).u,22);
  assert.equal(applyInfrastructure(standard,'build',{kind:'feed',slot:1}),null);
  assert.equal(infrastructureCapacity(standard).feed,8);
  assert.deepEqual(hallLayouts.standard.slots[0],[-1.5*2.45,-3]);
});
