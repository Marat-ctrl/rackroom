import test from 'node:test';
import assert from 'node:assert/strict';
import * as bedroom from '../bedroom.mjs';

test('delivery can be targeted only while its package is visible',()=>{
  for(const phase of ['ordered','installed','testing','repaired','limited','returned','cancelled',undefined]){
    assert.equal(bedroom.deliveryArea(phase),null);
  }
  const closed=bedroom.deliveryArea('delivered'), open=bedroom.deliveryArea('open');
  assert.equal(closed.x,-.68);
  assert.equal(open.z,closed.z);
  assert.ok(open.height>closed.height);
  assert.ok(open.halfWidth>closed.halfWidth);
});
test('desktop monitor and fan state follow installed hardware, power, and load',()=>{
  for(const rig of [null,{offline:true},{tripped:true}]){
    assert.equal(bedroom.displayState(rig),'off');
  }
  assert.equal(bedroom.displayState({mode:'idle'}),'ready');
  assert.equal(bedroom.displayState({mode:'mine'}),'working');
  assert.equal(bedroom.displayState({mode:'serve'}),'working');
  assert.equal(bedroom.displayState({mode:'idle',diagnostic:true}),'diagnostic');
  assert.equal(bedroom.displayState({mode:'idle',diagnostic:true,offline:true}),'off');
});
