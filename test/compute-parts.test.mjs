import test from 'node:test';
import assert from 'node:assert/strict';
import {computeParts} from '../compute-parts.mjs';
import {designWorkshopBuild,workshopPresets} from '../workshop.mjs';

const gpu=computeParts.filter(p=>p.category==='gpu');
const drive=computeParts.filter(p=>p.category==='drive');

test('catalog has 110 graphics cards and 105 storage drives with stable unique SKUs',()=>{
  assert.equal(gpu.length,110);
  assert.equal(drive.length,105);
  assert.equal(new Set(computeParts.map(p=>p.id)).size,215);
  for(const p of computeParts){
    assert.match(p.id,/^(gpu|drive)-[a-z]+-\d\d$/);
    assert.ok(typeof p.name==='string'&&p.name.length>=8);
    assert.ok(Number.isInteger(p.price)&&p.price>0);
    assert.ok([0,1,2].includes(p.level));
    assert.ok(Number.isFinite(p.kw)&&p.kw>0);
    assert.ok(Number.isFinite(p.heat)&&p.heat>0);
  }
  for(const id of ['gpu-flint-01','gpu-duct-05','gpu-basin-09','gpu-foundry-09','drive-spindle-01','drive-shale-01','drive-slip-05','drive-strand-09'])
    assert.ok(computeParts.some(p=>p.id===id),id);
});

test('GPU specifications span low-power, high-memory and mining cards without stat clones',()=>{
  const keys=['vram','compute','rate','slots','lanes','pcie','watts','price'];
  assert.equal(new Set(gpu.map(p=>keys.map(k=>p[k]).join(':'))).size,gpu.length);
  assert.equal(new Set(gpu.map(p=>p.family)).size,11);
  for(const p of gpu){
    assert.ok(p.vram>=4&&p.vram<=96, p.id);
    assert.ok(p.compute>0&&p.rate>0, p.id);
    assert.ok([1,2,3].includes(p.slots),p.id);
    assert.ok([4,8,16].includes(p.lanes)&&[3,4,5].includes(p.pcie),p.id);
    assert.equal(p.watts/1000,p.kw);
  }
  assert.ok(gpu.some(p=>p.level===0&&p.slots===1&&p.kw<.075));
  assert.ok(gpu.some(p=>p.vram>=64&&p.level===2));
  assert.ok(gpu.some(p=>p.role==='mining'&&p.rate/p.kw>65));
});

test('drives present physically useful SATA and NVMe trade-offs without stat clones',()=>{
  const signature=['interface','formFactor','capacity','read','write','iops','endurance','watts','price'];
  assert.equal(new Set(drive.map(p=>signature.map(k=>p[k]).join(':'))).size,drive.length);
  assert.equal(new Set(drive.map(p=>p.family)).size,7);
  for(const p of drive){
    assert.ok(['sata','nvme'].includes(p.interface));
    assert.ok(p.capacity>=200&&p.read>0&&p.write>0&&p.iops>0&&p.endurance>0);
    assert.ok(p.write<=p.read&&p.watts/1000===p.kw);
    if(p.interface==='sata')assert.ok(p.read<=570&&p.lanes===0);
    else assert.ok(p.read>1000&&p.lanes===4);
  }
  const sata=drive.filter(p=>p.interface==='sata');
  const nvme=drive.filter(p=>p.interface==='nvme');
  assert.ok(sata.length>=30&&nvme.length>=30);
  assert.ok(sata.some(p=>p.media==='hdd'&&p.capacity>=12000));
  assert.ok(nvme.some(p=>p.read>=9000&&p.endurance>=3000));
  assert.ok(nvme.some(p=>p.formFactor==='m2'&&p.level===0));
});

test('every GPU and drive can be installed in a real workshop platform',()=>{
  const base={...workshopPresets.api.config,link:null,raid:'none',gpus:['gpu-flint-01'],drives:['drive-shale-01']};
  for(const part of computeParts){
    const target=part.category==='gpu'?'gpus':'drives';
    assert.equal(designWorkshopBuild({...base,[target]:[part.id]}).error,null,part.id);
  }
});
