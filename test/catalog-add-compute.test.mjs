import {test} from 'node:test';
import assert from 'node:assert/strict';
import {computeParts} from '../compute-parts.mjs';
import {platformParts} from '../platform-parts.mjs';
import {extraCompute,extraComputePilot} from '../catalog-add-compute.mjs';

const original=[...computeParts,...platformParts];
const functional={
  gpu:['vram','compute','rate','lanes','pcie','slots','cooling','lengthMm','connectors'],
  cpu:['socket','cores','threads','clockGhz','boostGhz','lanes','memory','ecc'],
  ram:['memory','gb','modules','speed','ecc'],
  drive:['media','interface','formFactor','capacity','read','write','iops','endurance','pcie','lanes'],
};
test('pilot contains five members per category, reused by reference in the full expansion',()=>{
  assert.equal(extraComputePilot.length,20);
  for(const category of Object.keys(functional))assert.equal(extraComputePilot.filter(part=>part.category===category).length,5);
  for(const part of extraComputePilot)assert.ok(extraCompute.includes(part));
});
test('original plus expansion hit targets without ID, functional or physical signatures repeating',()=>{
  const counts={gpu:320,cpu:240,ram:260,drive:240};
  const all=[...original,...extraCompute];
  assert.equal(new Set(all.map(({id})=>id)).size,all.length);
  for(const [category,count] of Object.entries(counts)){
    const parts=all.filter(part=>part.category===category);
    assert.equal(parts.length,count);
    const oldKeys=new Set(original.filter(part=>part.category===category).map(part=>signature(part,functional[category])));
    const geometry=new Set();
    for(const part of extraCompute.filter(part=>part.category===category)){
      const key=signature(part,functional[category]), physical=JSON.stringify(part.visual);
      assert.ok(!oldKeys.has(key),part.id); oldKeys.add(key);
      assert.ok(!geometry.has(physical),part.id); geometry.add(physical);
      for(const field of ['width','depth','height'])assert.ok(part.visual[field]>0,part.id);
    }
  }
});
function signature(part,fields){return JSON.stringify(fields.map(field=>part[field]));}
test('new stock uses mechanically coherent form factors and existing platform matches',()=>{
  const boards=platformParts.filter(part=>part.category==='board');
  for(const part of extraCompute){
    assert.ok(part.price>0 && part.level>=0 && part.level<=2,part.id);
    switch(part.category){
      case 'gpu':
        assert.equal(part.lengthMm,part.visual.depth);
        assert.ok(part.visual.depth>=110 && part.visual.depth<=350,part.id);
        assert.ok(part.visual.height<=part.slots*21,part.id);
        assert.ok(part.connectors*150+75>=part.watts,part.id);
        if(part.cooling==='passive-duct')assert.equal(part.visual.cells,0,part.id);
        break;
      case 'cpu':
        assert.ok(part.boostGhz>part.clockGhz && [part.cores,part.cores*2].includes(part.threads),part.id);
        assert.ok(boards.some(board=>board.socket===part.socket && board.memory===part.memory && board.cpuTdp>=part.tdp),part.id);
        break;
      case 'ram':
        assert.ok(part.gb%part.modules===0 && boards.some(board=>board.memory===part.memory && board.ramSlots>=part.modules && board.maxRamGb>=part.gb && (!part.ecc||board.ecc)),part.id);
        break;
      case 'drive':
        assert.ok(part.capacity>0 && part.read>=part.write && part.iops>0 && part.endurance>0,part.id);
        if(part.interface==='sata')assert.ok(part.read<=600 && part.lanes===0,part.id);
        if(part.formFactor==='m2')assert.equal(part.visual.width,22,part.id);
        break;
    }
  }
});
