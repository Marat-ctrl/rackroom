import test from 'node:test';
import assert from 'node:assert/strict';
import {extraPlatformPilot,extraPlatform} from '../catalog-add-platform.mjs';
import {platformParts} from '../platform-parts.mjs';
import {siteParts} from '../site-parts.mjs';

const targets={board:220,psu:180,cooling:180,link:160,case:200};
const fields={
  board:['socket','formFactor','ramSlots','maxRamGb','ecc','gpuSlots','nvmeSlots','sataPorts','pcieLanes','cpuTdp'],
  psu:['formFactor','efficiency','gpuConnectors','redundant'],
  cooling:['sockets','tdp','heightMm','liquid','radiatorMm'],
  link:['role','interface','ports','perPortGbps','pcieLanes','driveBays'],
  case:['mount','sizeU','slots','gpus','driveBays','coolingWatts','maxCoolerMm','radiatorMm','formFactors','psuFormFactors']
};
const old=[...platformParts,...siteParts].filter(p=>p.category in targets);
for(const [category,target] of Object.entries(targets)) {
  test(category+' keeps four pilot objects and reaches its target without ID or functional duplicates',()=>{
    const pilot=extraPlatformPilot.filter(p=>p.category===category);
    const all=[...old,...extraPlatform].filter(p=>p.category===category);
    assert.equal(pilot.length,4);
    assert.equal(all.length,target);
    for(const entry of pilot) assert.ok(extraPlatform.includes(entry));
    assert.equal(new Set(all.map(p=>p.id)).size,all.length);
    const key=p=>JSON.stringify(fields[category].map(field=>p[field]));
    const original=new Set(old.filter(p=>p.category===category).map(key));
    for(const p of extraPlatform.filter(p=>p.category===category)) {
      assert.ok(!original.has(key(p)),p.id);
      original.add(key(p));
      assert.ok(Object.values(p.visual).every(n=>Number.isFinite(n)&&n>=0),p.id);
      for(const field of ['width','depth','height']) assert.ok(p.visual[field]>0,p.id);
      assert.ok(p.price>0&&[0,1,2].includes(p.level),p.id);
    }
    const add=extraPlatform.filter(p=>p.category===category);
    assert.equal(new Set(add.map(p=>JSON.stringify(p.visual))).size,add.length);
  });
}
test('capacities fit physical form factors and bus budgets',()=>{
  const boards={ITX:1,mATX:4,ATX:7,'E-ATX':7};
  for(const p of extraPlatform) {
    if(p.category==='board'){
      assert.ok(p.gpuSlots<=boards[p.formFactor],p.id);
      assert.ok(p.nvmeSlots*4<=p.pcieLanes,p.id);
      assert.ok(platformParts.some(c=>c.category==='cpu'&&c.socket===p.socket&&c.tdp<=p.cpuTdp),p.id);
      assert.ok(p.ramSlots<= (p.formFactor==='ITX'?2:8),p.id);
    }
    if(p.category==='psu') {
      assert.ok(p.efficiency>=.8&&p.efficiency<=.96,p.id);
      assert.ok(p.gpuConnectors*150+120<=p.watts,p.id);
      assert.ok(!p.redundant||p.formFactor==='CRPS',p.id);
    }
    if(p.category==='cooling') {
      assert.equal(p.radiatorMm>0,p.liquid,p.id);
      assert.ok(p.sockets.every(s=>platformParts.some(c=>c.category==='cpu'&&c.socket===s&&c.tdp<=p.tdp)),p.id);
    }
    if(p.category==='link') {
      assert.equal(p.gbps,p.ports*p.perPortGbps,p.id);
      assert.ok(p.role==='storage'?p.driveBays>0:p.driveBays===0,p.id);
      assert.ok(p.gbps<=p.pcieLanes*32,p.id);
    }
    if(p.category==='case'){
      assert.ok(p.gpus<=p.slots,p.id);
      assert.ok(!p.rack||p.maxCoolerMm<p.sizeU*44.45,p.id);
      assert.ok(p.radiatorMm<=p.depthMm,p.id);
    }
  }
});
