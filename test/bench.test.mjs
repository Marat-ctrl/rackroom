import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,dispatch,encode,decode,newGame,roomLoad,finance} from '../sim.mjs';
function garage(){
  const g=newGame();g.cash=g.openingCash=6000;
  const act=(kind,args={})=>assert.equal(dispatch(g,kind,args),null,kind);
  return {g,act};
}
test('real draw, restart continuation, no mining or sale during a bench test',()=>{
  const {g,act}=garage();act('buy',{kind:'gpu-used',slot:0});
  const idle=roomLoad(g).kw,before=g.cash;
  act('benchStart',{rigId:1,profile:'gpu',length:'long'});
  assert.equal(g.rigs[0].mode,'bench');assert.ok(roomLoad(g).kw>idle);
  assert.match(dispatch(g,'mode',{id:1,mode:'mine'}),/тест|Стенд/);
  assert.match(dispatch(g,'sellRig',{id:1}),/тест|Стенд/);
  advance(g,1);const resumed=decode(encode(g));
  advance(resumed,3);
  assert.equal(resumed.rigs[0].mode,'idle');assert.equal(resumed.bench.active,null);
  const report=resumed.bench.history[0];
  assert.equal(report.status,'finished');assert.ok(report.energy>.5&&report.cost>0);
  assert.equal(resumed.alt,0);assert.ok(resumed.cash<before);assert.ok(Math.abs(finance(resumed).cashDrift)<1e-8);
});
test('GPU test runs without internet, stops during power outage and active work cannot be taken',()=>{
  const {g,act}=garage();act('buy',{kind:'gpu-used',slot:0});act('mode',{id:1,mode:'mine'});
  assert.ok(dispatch(g,'benchStart',{rigId:1,profile:'gpu'}));act('mode',{id:1,mode:'idle'});
  g.systems[0].provider={active:'loop-300',nextBill:null,pending:null,suspended:true};
  act('benchStart',{rigId:1,profile:'gpu',length:'long'});
  advance(g,.5);assert.equal(g.bench.active.time,.5);
  act('power',{on:false});advance(g,1);assert.equal(g.bench.active.time,.5);assert.equal(g.bench.active.samples.at(-1).reason,'нет питания');
  act('power',{on:true});advance(g,3);assert.equal(g.bench.history[0].status,'finished');
});
test('same API hardware, different WAN cap, without changing nominal local speed',()=>{
  const {g,act}=garage();act('buy',{kind:'gpu-efficient',slot:0});
  const fast=structuredClone(g),slow=structuredClone(g);
  slow.systems[0].provider={active:'loop-300',nextBill:24,pending:null,suspended:false};
  for(const trial of [fast,slow]){assert.equal(dispatch(trial,'benchStart',{rigId:1,profile:'api'}),null);advance(trial,1);}
  const f=fast.bench.history[0].samples.at(-1),s=slow.bench.history[0].samples.at(-1);
  assert.equal(f.local,s.local);assert.ok(f.value>s.value);assert.ok(s.errors>f.errors);assert.ok(s.latency>f.latency);
});
test('bench cannot steal contract target or skip damaged histories on import',()=>{
  const {g,act}=garage();act('buy',{kind:'gpu-used',slot:0});act('benchStart',{rigId:1,profile:'gpu'});
  const invalid=structuredClone(g);invalid.bench.active.rigId=999;
  assert.throws(()=>decode(encode(invalid)));
  act('benchCancel');assert.equal(g.bench.history[0].status,'cancelled');assert.equal(g.rigs[0].mode,'idle');
});
test('a loaded uncooled room shows hotter and slower samples with the same GPU',()=>{
  const {g,act}=garage();for(let i=0;i<3;i++)act('buy',{kind:'gpu-used',slot:i});
  act('mode',{id:2,mode:'mine'});act('mode',{id:3,mode:'mine'});
  const cold=structuredClone(g),hot=structuredClone(g);cold.systems[0].cool=2;
  for(const trial of [cold,hot]){assert.equal(dispatch(trial,'benchStart',{rigId:1,profile:'gpu',length:'long'}),null);advance(trial,3);}
  const a=cold.bench.history[0].samples,b=hot.bench.history[0].samples;
  assert.ok(Math.max(...a.map(s=>s.temp))<Math.max(...b.map(s=>s.temp)));
  assert.ok(b.some(s=>s.throttle>a.at(-1).throttle&&s.value<a.at(-1).value));
});
test('CPU and drive profiles use the installed workshop RAM and storage, not real machine I/O',()=>{
  const {g,act}=garage();act('workshopBuild',{presetId:'mining',buyMissing:true});act('workshopInstall',{id:1,slot:0});
  act('benchStart',{rigId:1,profile:'cpu'});advance(g,1);
  const cpu=g.bench.history[0].samples.at(-1);assert.ok(cpu.memory>0&&cpu.value>0&&cpu.local>cpu.value);
  const storageBefore=JSON.stringify(g.workshop);
  act('benchStart',{rigId:1,profile:'disk'});advance(g,1);
  const disk=g.bench.history[0].samples.at(-1);assert.ok(disk.read>0&&disk.write>0&&disk.latency>0&&disk.network<=disk.read);
  assert.equal(JSON.stringify(g.workshop),storageBefore);
});
