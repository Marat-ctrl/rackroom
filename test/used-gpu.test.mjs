import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,dispatch,encode,decode,newGame,roomLoad} from '../sim.mjs';
function start(){
  const g=newGame({start:'bedroom'}), act=(kind,opts)=>assert.equal(dispatch(g,'usedGpu'+kind,opts),null);
  return {g,act};
}
function ready(f){
  f.act('Order'); advance(f.g,2); f.act('Open'); f.act('Install');
}
function report(f){
  ready(f); f.act('Test'); advance(f.g,.75);
  assert.equal(f.g.usedGpu.phase,'diagnosed');
}
test('first card is ordered once, arrives with time, occupies the original PC slot and survives reload',()=>{
  const f=start(), {g,act}=f;
  act('Order'); assert.equal(g.cash,89);
  assert.ok(dispatch(g,'usedGpuOrder')); assert.ok(dispatch(g,'usedGpuOpen'));
  advance(g,2);
  assert.equal(g.usedGpu.phase,'delivered');
  act('Open'); act('Install');
  assert.equal(g.rigs[0].kind,'gpu-used'); assert.equal(g.rigs[0].slot,0);
  assert.ok(dispatch(g,'usedGpuInstall')); assert.ok(dispatch(g,'mode',{id:g.rigs[0].id,mode:'mine'}));
  assert.equal(decode(encode(g)).usedGpu.phase,'installed');
});
test('load test draws power, pauses during outage and resumes after reload without mining',()=>{
  const f=start(), {g,act}=f; ready(f);
  act('Test'); assert.ok(roomLoad(g).kw>.6);
  g.systems[0].power=false;
  advance(g,1); assert.equal(g.usedGpu.progress,0);
  const resumed=decode(encode(g)); resumed.systems[0].power=true;
  advance(resumed,.75); assert.equal(resumed.usedGpu.phase,'diagnosed');
  assert.equal(resumed.alt,0); assert.ok(resumed.last.power>0);
});
test('repair costs once and restores full performance; capped mode consumes and produces less',()=>{
  const repair=start(), capped=start(); report(repair); report(capped);
  const wallet=repair.g.cash;
  repair.act('Repair'); assert.equal(repair.g.cash,wallet-22);
  assert.ok(dispatch(repair.g,'usedGpuRepair'));
  capped.act('Limit');
  for(const {g} of [repair,capped])assert.equal(dispatch(g,'mode',{id:g.rigs[0].id,mode:'mine'}),null);
  assert.ok(roomLoad(capped.g).kw<roomLoad(repair.g).kw);
  advance(repair.g,1); advance(capped.g,1);
  assert.ok(capped.g.alt>0&&capped.g.alt<repair.g.alt);
  assert.equal(decode(encode(capped.g)).rigs[0].usedGpuLimited,true);
});
test('a refund removes the rig and credits the price once, not the electric bill',()=>{
  const f=start(), {g,act}=f; report(f);
  const wallet=g.cash;
  act('Return'); assert.equal(g.rigs.length,0); assert.equal(g.cash,wallet+126);
  assert.ok(dispatch(g,'usedGpuReturn')); assert.ok(dispatch(g,'usedGpuOrder'));
  assert.equal(decode(encode(g)).usedGpu.phase,'returned');
});
test('occupied PC blocks installation and an inconsistent save cannot load',()=>{
  const f=start(), {g,act}=f;
  act('Order'); advance(g,2); act('Open');
  g.cash+=300; assert.equal(dispatch(g,'buy',{kind:'gpu-used',slot:0}),null);
  assert.ok(dispatch(g,'usedGpuInstall')); assert.equal(g.rigs.length,1);
  g.usedGpu.phase='testing'; g.usedGpu.rigId=999;
  assert.throws(()=>decode(encode(g)));
});
test('the order can be cancelled once before installation without affecting other equipment',()=>{
  const f=start(), {g,act}=f; act('Order');
  act('Cancel'); assert.equal(g.cash,215); assert.ok(dispatch(g,'usedGpuCancel'));
  assert.equal(decode(encode(g)).usedGpu.phase,'cancelled');
  advance(g,3); assert.equal(g.usedGpu.phase,'cancelled');
});
