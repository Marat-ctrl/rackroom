import test from 'node:test';
import assert from 'node:assert/strict';
import {placementFor, placementFootprint, previewFreePlacement, validateFreePlacements} from '../free-placement.mjs';

const game=(system={},rigs=[])=>({room:0,systems:[system],rigs});
const rig={id:1,room:0,slot:0,kind:'gpu-used'};
const point=(x,z,options={})=>({type:'rig',kind:'gpu-used',x,z,...options});

test('legacy garage rigs, bedroom PCs and rack children resolve without migration',()=>{
  assert.deepEqual(placementFor(game({},[rig]),rig),{x:-3.1,z:-1.7,y:0,yaw:0,surface:'floor'});
  assert.equal(placementFor(game({site:'bedroom'},[rig]),rig).surface,'desk');
  const unit={id:22,kind:'rack',slot:0,rotation:1,placement:{x:1.75,z:1,y:0,yaw:Math.PI/2,surface:'floor'}};
  const mounted={...rig,rack:22,u:0};
  const g=game({units:[unit],layout:'compact'},[mounted]);
  assert.deepEqual(placementFor(g,mounted),unit.placement);
  assert.equal(validateFreePlacements(g),true);
});

test('floor positions honor actual bounds, furniture, supported orientation and snap',()=>{
  const g=game();
  assert.equal(previewFreePlacement(g,point(5,0)).ok,false);
  assert.equal(previewFreePlacement(g,point(.8,-3)).ok,false);
  const a=previewFreePlacement(g,point(3.21,2.1,{yaw:Math.PI/2,snap:true}));
  assert.equal(a.ok,true);
  assert.equal(a.placement.x,3.25);
  assert.equal(a.placement.yaw,Math.PI/2);
  assert.ok(a.footprint.halfWidth>0);
  assert.equal(previewFreePlacement(g,point(1,1,{yaw:NaN})).ok,false);
});

test('desk and bench support require actual free surface and appropriate equipment',()=>{
  const bedroom=game({site:'bedroom'});
  const desk=previewFreePlacement(bedroom,point(.36,-.82,{support:'desk'}));
  assert.equal(desk.ok,true);
  assert.equal(desk.placement.y,.73);
  assert.equal(previewFreePlacement(bedroom,point(1,-.8,{support:'desk'})).ok,false);
  assert.equal(previewFreePlacement(bedroom,point(.36,-.82,{support:'desk',kind:'gpu-server'})).ok,false);
  const bench=previewFreePlacement(game(),point(2,-3.19,{support:'bench'}));
  assert.equal(bench.ok,true);
  assert.equal(bench.placement.y,.9265);
});

test('free hall coordinates may retain a nonspatial legacy address and not cross another unit',()=>{
  const other={id:2,slot:0,kind:'rack',rotation:0};
  const g=game({layout:'compact',units:[other]});
  const old=placementFor(g,other,0,'unit');
  assert.equal(previewFreePlacement(g,point(old.x,old.z)).ok,false);
  const fresh=previewFreePlacement(g,point(3.1,2.5));
  assert.equal(fresh.ok,true);
  g.rigs.push({...rig,slot:101,placement:fresh.placement});
  assert.equal(validateFreePlacements(g),true);
  g.rigs[0].placement.y=.5;
  assert.equal(validateFreePlacements(g),false);
  assert.ok(placementFootprint('unit','rack').height>2);
});

test('oriented footprints and fixed apron keep wiring access clear without touching identity',()=>{
  const a={...rig,slot:100,placement:{x:0,z:0,y:0,yaw:Math.PI/2,surface:'floor'}};
  const g=game({},[a]);
  assert.equal(previewFreePlacement(g,point(.9,0)).ok,false);
  assert.equal(previewFreePlacement(g,point(0,0,{id:1})).ok,true);
  assert.equal(previewFreePlacement(g,point(0,3.12)).ok,false);
  assert.equal(a.slot,100);
});

test('confirmation blocks sealing off a walkable section even if preview has no overlap',()=>{
  const rigLine=[-3.95,-2.37,.79,2.37,3.95].map((x,i)=>({...rig,id:i+1,slot:100+i,
    placement:{x,z:0,y:0,yaw:0,surface:'floor'}}));
  const g=game({},rigLine);
  assert.equal(previewFreePlacement(g,point(-.79,0,{quick:true})).ok,true);
  const check=previewFreePlacement(g,point(-.79,0));
  assert.equal(check.ok,false);
  assert.match(check.error,/доступ/);
});

test('undo may return a legacy desktop tower to its exact historical anchor only',()=>{
  const moving={...rig,placement:{x:1.75,z:1,y:0,yaw:0,surface:'floor'}};
  const g=game({site:'bedroom'},[moving]);
  const options={id:1,support:'desk',restoreLegacy:true};
  assert.equal(previewFreePlacement(g,point(.32,-.8,options)).ok,true);
  assert.equal(previewFreePlacement(g,point(.32,-.8,{...options,restoreLegacy:false})).ok,false);
  assert.equal(previewFreePlacement(g,point(.31,-.8,options)).ok,false);
});
