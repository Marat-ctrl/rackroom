import test from 'node:test';
import assert from 'node:assert/strict';
import {platformParts} from '../platform-parts.mjs';

const of=category=>platformParts.filter(p=>p.category===category);

test('platform catalog has stable unique fictional IDs and exact counts',()=>{
  assert.equal(new Set(platformParts.map(p=>p.id)).size,platformParts.length);
  for(const [category,count] of Object.entries({cpu:75,ram:65,board:30,psu:30,cooling:32}))
    assert.equal(of(category).length,count);
  for(const p of platformParts){
    assert.match(p.id,/^[a-z0-9-]+$/);
    assert([0,1,2].includes(p.level));
    assert(p.name&&p.family&&p.price>0);
  }
});

test('each CPU has a matching capable board, cooler and memory kit at its tier',()=>{
  for(const cpu of of('cpu')){
    const boards=of('board').filter(board=>board.level<=cpu.level&&board.socket===cpu.socket&&board.cpuTdp>=cpu.tdp);
    assert(boards.length,cpu.id);
    assert(of('cooling').some(cooler=>cooler.level<=cpu.level&&cooler.sockets.includes(cpu.socket)&&cooler.tdp>=cpu.tdp),cpu.id);
    assert(boards.some(board=>of('ram').some(kit=>kit.level<=cpu.level&&kit.memory===board.memory&&kit.modules<=board.ramSlots&&kit.gb<=board.maxRamGb&&(!kit.ecc||board.ecc))),cpu.id);
  }
});

test('parts vary in physical limits and usable electrical specifications',()=>{
  assert(new Set(of('cpu').map(p=>p.socket)).size>=5);
  assert(new Set(of('cpu').map(p=>p.cores)).size>=12);
  assert(new Set(of('board').map(p=>p.formFactor)).size>=3);
  assert(new Set(of('ram').map(p=>p.speed)).size>=10);
  assert(new Set(of('psu').map(p=>p.watts)).size>=20);
  assert(of('cooling').some(p=>p.liquid));
  assert(of('cooling').some(p=>!p.liquid));
  assert(of('psu').every(p=>p.efficiency>.75&&p.efficiency<1&&p.gpuConnectors>=1));
});

test('DDR3 is a working budget platform and cannot mix with newer memory',async()=>{
  const {designWorkshopBuild,workshopPresets}=await import('../workshop.mjs');
  const mining=workshopPresets.mining.config;
  const verified=designWorkshopBuild(mining);
  assert.equal(verified.error,null,JSON.stringify(verified.issues));
  assert.equal(of('board').find(part=>part.id===mining.board).memory,'DDR3');
  const modern={...mining,cpu:'cpu-m4-4e',board:'board-m4-base',ram:['ram-o4-4'],
    psu:'psu-atx-450',cooling:'cool-tower-87',case:'case-iney-duo'};
  const alternative=designWorkshopBuild(modern);
  assert.equal(alternative.error,null,JSON.stringify(alternative.issues));
  assert(verified.spec.price<alternative.spec.price);
  assert(designWorkshopBuild({...mining,ram:modern.ram}).issues.some(issue=>issue.code==='memory'));
  assert(designWorkshopBuild({...mining,board:modern.board}).issues.some(issue=>issue.code==='socket'));
  assert(Object.values(workshopPresets).every(preset=>designWorkshopBuild(preset.config).error===null));
});

test('every platform part fits at least one actual workshop build',async()=>{
  const {designWorkshopBuild,workshopParts}=await import('../workshop.mjs');
  const cases=Object.values(workshopParts).filter(part=>part.category==='case');
  const candidates=(target,category)=>target.category===category?[target]:of(category);
  const form=value=>value.toLowerCase().replace(/^matx$/,'micro-atx').replace(/^itx$/,'mini-itx');
  function canBuild(target){
    for(const board of candidates(target,'board')){
      const kits=candidates(target,'ram').filter(kit=>kit.memory===board.memory&&(!kit.ecc||board.ecc)&&
        kit.modules<=board.ramSlots&&kit.gb<=board.maxRamGb);
      if(!kits.length)continue;
      for(const cpu of candidates(target,'cpu')){
        if(cpu.socket!==board.socket||cpu.tdp>board.cpuTdp)continue;
        const kit=kits.find(kit=>!kit.ecc||cpu.ecc);
        if(!kit)continue;
        const coolers=candidates(target,'cooling').filter(cooler=>cooler.sockets.includes(board.socket)&&cooler.tdp>=cpu.tdp);
        for(const chassis of cases.filter(chassis=>chassis.formFactors.includes(form(board.formFactor))&&chassis.driveBays>0)){
          const cooler=coolers.find(cooler=>cooler.heightMm<=chassis.maxCoolerMm&&cooler.radiatorMm<=chassis.radiatorMm);
          if(!cooler)continue;
          for(const psu of candidates(target,'psu').filter(psu=>chassis.psuFormFactors.includes(form(psu.formFactor)))){
            const built=designWorkshopBuild({cpu:cpu.id,board:board.id,ram:[kit.id],gpus:[],
              drives:['drive-shale-01'],cooling:cooler.id,psu:psu.id,case:chassis.id});
            if(!built.error)return true;
          }
        }
      }
    }
    return false;
  }
  assert.deepEqual(platformParts.filter(part=>!canBuild(part)).map(part=>part.id),[]);
});
