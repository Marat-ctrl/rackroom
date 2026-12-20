import {test} from 'node:test';
import assert from 'node:assert/strict';
import {temperatureField, sampleTemperature, workingFraction, circuitTint, bufferScale} from '../plan-layers.mjs';

const near=(x,z)=>[x,z];
const zones=[{zone:0,roomTemp:25,online:true}];
const unit=(kind,x,z)=>({kind,point:near(x,z),zone:0});
const rig=(x,z,kw=1)=>({point:near(x,z),zone:0,rotation:0,kw,temp:62,mode:'mine'});

test('air around working gear is warmer behind its exhaust and above the cold intake',()=>{
  const field=temperatureField(zones,[unit('cool',3,1)],[rig(0,0)]);
  assert.ok(sampleTemperature(field,0,1.9,-.85)>sampleTemperature(field,0,.1,1.1));
  assert.ok(sampleTemperature(field,3,.2,1)<sampleTemperature(field,0,1.6,-.6));
});

test('offline equipment does not produce an artificial hot plume',()=>{
  const field=temperatureField([{zone:0,roomTemp:51,online:false}],[],[{...rig(0,0),offline:true}]);
  assert.ok(sampleTemperature(field,0,2,-1)<24);
  assert.deepEqual(field.hot,[]);
});

test('capacity display separates disconnected, idle, throttled and unthrottled devices',()=>{
  assert.equal(workingFraction({mode:'mine',temp:38,offline:true}),0);
  assert.equal(workingFraction({mode:'idle',temp:38}),0);
  assert.equal(workingFraction({mode:'mine',temp:70}),1);
  assert.ok(workingFraction({mode:'mine',temp:92})<.6);
  assert.notEqual(circuitTint(0),circuitTint(1));
  assert.notEqual(circuitTint(1),circuitTint(2));
});

test('Eco reduces pixel counts even at DPR 1 and never exceeds its high-density budget',()=>{
  assert.ok(bufferScale(1,true)<bufferScale(1,false));
  assert.ok(bufferScale(2,true)<bufferScale(2,false));
  assert.equal(bufferScale(3,true),bufferScale(2,true));
});

test('hot and cool powered circuits remain spatially distinct in a shared hall',()=>{
  const field=temperatureField([{zone:0,roomTemp:22,online:true},{zone:1,roomTemp:48,online:true}],
    [],[rig(-3,0),{...rig(3,0),zone:1}]);
  assert.ok(sampleTemperature(field,3,1,0)-sampleTemperature(field,-3,1,0)>12);
});
