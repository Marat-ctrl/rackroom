import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clearWalkPoint,moveWalker,walkSpawn} from '../walk.mjs';

const room={halfWidth:5,halfDepth:4};
const rack={x:0,z:0,halfWidth:.6,halfDepth:.6};
test('a fast step cannot tunnel through a rack or exterior wall',()=>{
  const mover=moveWalker({x:0,z:1.6},{x:0,z:-5},room,[rack]);
  assert.ok(mover.z>=.80&&mover.z<1.6);
  assert.ok(moveWalker({x:3,z:2},{x:20,z:0},room,[]).x<5);
});
test('diagonal movement slides past obstructions and spawn avoids occupied tiles',()=>{
  const moved=moveWalker({x:-1,z:.9},{x:1.5,z:-.6},room,[rack]);
  assert.ok(moved.x>-.6&&moved.z>=.8);
  const spawn=walkSpawn(room,[{x:0,z:0,halfWidth:2,halfDepth:3}]);
  assert.ok(clearWalkPoint(spawn,room,[{x:0,z:0,halfWidth:2,halfDepth:3}]));
});

test('rotated equipment blocks the actual footprint and shorts the follow camera only when crossed',async()=>{
  const {clearWalkPoint,solveFollowCamera}=await import('../walk.mjs');
  const limits={halfWidth:4,halfDepth:4};
  const item={x:0,z:0,yaw:Math.PI/4,height:2,halfWidth:1,halfDepth:.15};
  assert.equal(clearWalkPoint({x:.7,z:.7},limits,[item]),true);
  assert.equal(clearWalkPoint({x:.5,z:-.5},limits,[item]),false);
  const clear=solveFollowCamera({x:.7,y:1.28,z:.7},{x:1.4,y:1.28,z:1.4},limits,[item]);
  assert.ok(clear.distance>.98);
  const crossed=solveFollowCamera({x:-1,y:1.28,z:-1},{x:1,y:1.28,z:1},limits,[item]);
  assert.ok(crossed.distance<1.3);
});
