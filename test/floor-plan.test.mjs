import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,decode,dispatch,encode,enterpriseOffers,floorPlanRole,floorPlanVentCells,hallLayout,newGame,offers,previewAirflow,previewFloorPlan,rackAirflow,roomLoad} from '../sim.mjs';
function act(g,action,args={}){
  assert.equal(dispatch(g,action,args),null);
}
function hall(layout='standard'){
  const g=newGame();g.cash=8000;g.openingCash=8000;
  act(g,'hall',{layout});return g;
}
test('slot roles constrain both placement and movement and occupied incompatible rezones change nothing',()=>{
  const g=hall();
  const role=(slot,type)=>({type:'role',slot,role:type});
  const aisle=previewFloorPlan(g,role(0,'aisle'));
  assert.equal(aisle.error,null);assert.equal(aisle.capacityDelta.rack,-1);assert.equal(aisle.capacityDelta.engineering,-1);
  assert.equal(aisle.walkThrough.preserved,true);
  act(g,'editFloorPlan',role(0,'aisle'));
  act(g,'editFloorPlan',role(1,'rack'));
  act(g,'editFloorPlan',role(2,'engineering'));
  assert.ok(dispatch(g,'build',{kind:'rack',slot:0}));
  assert.ok(dispatch(g,'build',{kind:'cool',slot:1}));
  assert.ok(dispatch(g,'build',{kind:'rack',slot:2}));
  act(g,'build',{kind:'rack',slot:1});
  const id=g.systems[g.room].units[0].id, before=encode(g);
  assert.ok(dispatch(g,'moveUnit',{id,slot:0}));
  assert.ok(dispatch(g,'moveUnit',{id,slot:2}));
  assert.ok(dispatch(g,'editFloorPlan',role(1,'engineering')));
  assert.equal(encode(g),before);
  act(g,'editFloorPlan',role(0,null));act(g,'moveUnit',{id,slot:0});
  assert.equal(floorPlanRole(g,0),'mixed');
  assert.deepEqual(decode(encode(g)),g);
});

test('duct nodes follow real hall geometry and cannot overlap a solid aisle divider',()=>{
  const g=hall('long');
  const layout=hallLayout(g), cells=floorPlanVentCells(g);
  assert.equal(cells.length,9);
  const c=cells[0];
  assert.deepEqual([c.a,c.b],[0,3]);
  assert.deepEqual(c.point,[layout.slots[0][0],(layout.slots[0][1]+layout.slots[3][1])/2]);
  assert.ok(previewFloorPlan(g,{type:'vent',row:0,column:3,vent:'supply'}).error);
  act(g,'build',{kind:'rack',slot:0});
  act(g,'editFloorPlan',{type:'vent',row:0,column:0,vent:'return'});
  assert.ok(dispatch(g,'baffleAisle',{a:0,b:3}));
  act(g,'editFloorPlan',{type:'vent',row:0,column:0,vent:null});
  act(g,'baffleAisle',{a:0,b:3});
  const before=encode(g);
  assert.ok(dispatch(g,'editFloorPlan',{type:'vent',row:0,column:0,vent:'supply'}));
  assert.equal(encode(g),before);
  assert.equal(floorPlanVentCells(g)[0].vent,null);
});

test('protected enterprise, legacy colocation and whole-room slots may not be repurposed',()=>{
  const g=hall();
  for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act(g,'build',{kind,slot});
  act(g,'expand');
  const tenant=enterpriseOffers(g).find(o=>o.key==='backup');
  act(g,'room',{room:1});act(g,'enterpriseSign',{offerId:tenant.id,rooms:[1,2]});
  const lock=previewFloorPlan(g,{type:'role',slot:0,role:'rack'});
  assert.ok(lock.error);assert.deepEqual(lock.affectedContracts,[g.contracts[0].id]);
  g.contracts.push({id:'legacy-colo',key:'colo',room:1,ids:[],mounts:[],legacySlots:[11]});
  assert.ok(previewFloorPlan(g,{type:'role',slot:11,role:'aisle'}).error);
  g.contracts=g.contracts.filter(c=>c.id!=='legacy-colo');
  act(g,'room',{room:2});
  for(const [slot,kind] of [[0,'feed'],[1,'cool'],[2,'cool'],[3,'net']])act(g,'build',{kind,slot});
  const offer=offers(g).find(o=>o.key==='room');
  act(g,'contract',{offerId:offer.id});
  for(const args of [{type:'role',slot:8,role:'rack'},{type:'vent',row:0,column:0,vent:'return'}]){
    const before=encode(g);
    assert.ok(dispatch(g,'editFloorPlan',args));
    assert.equal(encode(g),before);
  }
});

test('powered supply and return improve intake without changing installed electrical or cooling capacity',()=>{
  const g=hall(),specs=[[0,'rack'],[4,'rack'],[1,'feed'],[8,'cool'],[3,'net']];
  for(const [slot,kind] of specs)act(g,'build',{kind,slot});
  const ids=g.systems[g.room].units.filter(u=>u.kind==='rack').map(u=>u.id);
  for(const [rack,u] of [[ids[0],0],[ids[1],0],[ids[1],8],[ids[1],16]]){
    act(g,'buy',{kind:'gpu-server',rack,u});act(g,'mode',{mode:'mine',id:g.nextId-1});
  }
  const live=rackAirflow(g),limits=roomLoad(g),cash=g.cash;
  const args={type:'vent',row:0,column:0,vent:'supply'};
  const p=previewFloorPlan(g,args);
  assert.ok(p.after.rows[0].inlet<live.rows[0].inlet-.5);
  assert.equal(p.price,55);assert.equal(g.cash,cash);
  act(g,'editFloorPlan',args);
  assert.equal(rackAirflow(g).rows[0].inlet,p.after.rows[0].inlet);
  const back=previewFloorPlan(g,{...args,vent:'return'});
  assert.ok(back.after.rows[0].inlet<live.rows[0].inlet-.5);
  assert.equal(roomLoad(g).cool,limits.cool);
  assert.equal(roomLoad(g).feed,limits.feed);
  assert.equal(roomLoad(g).kw,limits.kw);
  const withDuct=decode(encode(g));advance(withDuct,1);
  assert.equal(floorPlanVentCells(withDuct)[0].vent,'supply');
  assert.equal(withDuct.cash<cash,true);
  const invalid=JSON.parse(encode(g));invalid.game.systems[g.room].floorPlan.vents['3:12']='supply';
  assert.throws(()=>decode(JSON.stringify(invalid)));
});

test('a fourth divider cannot seal the last walkable approach to a rack',()=>{
  const g=hall();
  act(g,'build',{kind:'rack',slot:5});
  for(const b of [1,4,6])act(g,'baffleAisle',{a:5,b});
  const args={a:5,b:9}, snapshot=encode(g);
  assert.match(previewAirflow(g,'baffleAisle',args).error,/доступ/);
  assert.match(dispatch(g,'baffleAisle',args),/доступ/);
  assert.equal(encode(g),snapshot);
});

test('removing a useful duct near a leased rack requires explicit thermal-impact approval',()=>{
  const g=hall();
  for(const [slot,kind] of [[0,'rack'],[4,'rack'],[1,'feed'],[8,'cool'],[3,'net']])act(g,'build',{kind,slot});
  const [sink,source]=g.systems[g.room].units.filter(u=>u.kind==='rack').map(u=>u.id);
  act(g,'buy',{kind:'gpu-server',rack:sink,u:0});
  act(g,'contract',{offerId:offers(g).find(o=>o.key==='gpu').id,ids:[1]});
  for(const u of [0,8,16]){
    act(g,'buy',{kind:'gpu-server',rack:source,u});act(g,'mode',{mode:'mine',id:g.nextId-1});
  }
  const install={type:'vent',row:0,column:0,vent:'supply'};
  act(g,'editFloorPlan',install);
  const remove={...install,vent:null}, preview=previewFloorPlan(g,remove), before=encode(g);
  assert.deepEqual(preview.warmedContracts,[g.contracts[0].id]);
  assert.match(dispatch(g,'editFloorPlan',remove),/Подтверди/);
  assert.equal(encode(g),before);
  act(g,'editFloorPlan',{...remove,proceed:true});
  assert.equal(floorPlanVentCells(g)[0].vent,null);
});
