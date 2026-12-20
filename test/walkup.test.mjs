import test from 'node:test';
import assert from 'node:assert/strict';
import {nearbyEquipment} from '../walkup.mjs';

const rack={id:'rack-1',kind:'rack',x:0,z:0,halfWidth:.6,halfDepth:.69,rotation:0};
const rig={id:7,kind:'rig',x:0,z:0,halfWidth:.7,halfDepth:.6};
const front=Math.PI,back=0;
test('walk-up chooses a front rack or rear rack from position and rejects the opposite look',()=>{
  assert.equal(nearbyEquipment({x:0,z:1.55},back,[rack],[rack]).side,'front');
  assert.equal(nearbyEquipment({x:0,z:-1.55},front,[rack],[rack]).side,'rear');
  assert.equal(nearbyEquipment({x:0,z:1.55},front,[rack],[rack]),null);
  assert.equal(nearbyEquipment({x:0,z:3.20},back,[rack],[rack]),null);
});
test('a partition blocks interaction but the equipment’s own footprint does not',()=>{
  const divider={x:0,z:1.20,halfWidth:.85,halfDepth:.06};
  assert.equal(nearbyEquipment({x:0,z:1.67},back,[rig],[rig,divider]),null);
  assert.equal(nearbyEquipment({x:0,z:1.67},back,[rig],[rig]).id,7);
});
test('nearest reachable target wins and rotated rack front follows its hinge orientation',()=>{
  const left={...rig,id:4,x:-.4,z:-.55};
  const right={...rig,id:3,x:.48,z:-1.22};
  assert.equal(nearbyEquipment({x:0,z:1.7},back,[right,left,rig],[]).id,7);
  const turned={...rack,rotation:1};
  assert.equal(nearbyEquipment({x:1.55,z:0},-Math.PI/2,[turned],[turned]).side,'front');
});
