import test from 'node:test';
import assert from 'node:assert/strict';
import {solveFollowCamera,walkDirections,moveWalker} from '../walk.mjs';
const bounds={halfWidth:5,halfDepth:4};

test('follow camera stops before the back wall and before nearby storage rack',()=>{
  const desired={x:0,y:2.2,z:5};
  const aim={x:0,y:1.26,z:0};
  const wall=solveFollowCamera(aim,desired,bounds,[]);
  assert.ok(wall.z<4&&wall.z>3.7);
  const rack=solveFollowCamera(aim,desired,bounds,[{x:0,z:1.7,halfWidth:.5,halfDepth:.4,height:2.4}]);
  assert.ok(rack.z>1&&rack.z<1.3);
});
test('camera can see over a low obstacle and is stable if the pointer is stationary',()=>{
  const desired={x:0,y:2,z:3},aim={x:0,y:1.26,z:0};
  const pos=solveFollowCamera(aim,desired,bounds,[{x:0,z:1.5,halfWidth:.5,halfDepth:.4,height:.7}]);
  assert.deepEqual(pos,{...desired,distance:Math.hypot(3,.74)});
});
test('camera-relative diagonal movement is normalized and clips player at furniture',()=>{
  const delta=walkDirections(Math.PI/2,1,1,2.1);
  assert.ok(Math.abs(Math.hypot(delta.x,delta.z)-2.1)<1e-10);
  const pos=moveWalker({x:0,z:0},delta,bounds,[{x:1.6,z:1.6,halfWidth:.65,halfDepth:.7}]);
  assert.ok(pos.x<1.48||pos.z<1.48);
});
