import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4} from 'three';
import {hardwareDecalGeometry} from '../decals.mjs';

test('different hardware labels batch into one geometry without changing their placement',()=>{
  const geometry=hardwareDecalGeometry([
    ['hw-fan',new Matrix4().makeTranslation(3,2,1)],
    ['hw-rail',new Matrix4().makeTranslation(-2,1,1)],
  ]);
  assert.equal(geometry.index.count,12);
  assert.equal(geometry.attributes.position.count,8);
  assert.equal(geometry.attributes.position.getX(0),2.5);
  assert.equal(geometry.attributes.position.getX(4),-2.5);
  assert.notEqual(geometry.attributes.uv.getX(0),geometry.attributes.uv.getX(4));
  for(const uv of geometry.attributes.uv.array)assert.ok(uv>0&&uv<1);
  geometry.dispose();
});
