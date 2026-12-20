import test from 'node:test';
import assert from 'node:assert/strict';
import {siteParts} from '../site-parts.mjs';

test('site inventory has 25 link cards and 28 chassis or shelves', () => {
  const links=siteParts.filter(part=>part.category==='link');
  const cases=siteParts.filter(part=>part.category==='case');
  assert.equal(links.length,25);
  assert.equal(cases.length,28);
  assert.equal(new Set(siteParts.map(part=>part.id)).size,53);
  assert.equal(new Set(siteParts.map(part=>part.name)).size,53);
  for(const part of siteParts){
    assert.match(part.id,/^(link|case)-[a-z0-9-]+$/);
    assert.ok(part.price>0&&[0,1,2].includes(part.level)&&part.family);
    assert.ok(Object.isFrozen(part));
  }
});

test('each link has exactly one assigned transport and its own physical limits', () => {
  const links=siteParts.filter(part=>part.category==='link');
  const interfaces=new Set();
  for(const link of links){
    assert.ok(link.ports>0&&link.gbps>0&&link.pcieLanes>0&&link.watts>0);
    assert.equal(link.networkGbps+link.storageGbps,link.gbps);
    assert.equal(link.networkGbps>0,link.role==='network');
    assert.equal(link.driveBays>0,link.role==='storage');
    interfaces.add(link.interface);
  }
  assert.ok(interfaces.size>=5);
});

test('chassis constraints distinguish tower, short rack, GPU chassis and storage shelves', () => {
  const cases=siteParts.filter(part=>part.category==='case');
  for(const part of cases){
    assert.ok(part.depthMm>=250&&part.coolingWatts>=0&&part.watts>=0);
    assert.ok(part.formFactors.length&&Object.isFrozen(part.formFactors));
    if(part.family==='shelf'){
      assert.ok(part.driveBays>=8&&part.gpus===0&&part.sizeU>0);
      assert.deepEqual(part.formFactors,['mini-itx']);
      assert.equal(part.slots,1);
    }else{
      assert.ok(part.gpus>0);
      assert.ok(part.formFactors.includes('atx')||part.formFactors.includes('mini-itx'));
    }
    assert.equal(part.sizeU===0,part.mount==='tower');
  }
  assert.equal(new Set(cases.map(part=>part.family)).size,7);
});

test('all 53 entries have a bootable and electrically compatible assembly', async () => {
  const {designWorkshopBuild,workshopParts}=await import('../workshop.mjs');
  const inventory=Object.values(workshopParts);
  const of=category=>inventory.filter(part=>part.category===category).sort((a,b)=>a.price-b.price);
  const boards=of('board'), cpus=of('cpu'), memory=of('ram'), coolers=of('cooling'), power=of('psu');
  const chassisChoices=of('case'), drives=of('drive');
  const form=value=>value.toLowerCase().replace(/^matx$/,'micro-atx').replace(/^itx$/,'mini-itx');
  function evidence(target){
    const link=target.category==='link'?target:null;
    const transport=link?.role==='storage'?link.driveInterfaces.find(bus=>drives.some(drive=>drive.interface===bus)):'sata';
    const drive=drives.find(drive=>drive.interface===transport);
    assert.ok(drive,transport);
    for(const chassis of target.category==='case'?[target]:chassisChoices){
      if(chassis.slots<(link?1:0))continue;
      for(const board of boards){
        if(!chassis.formFactors.includes(form(board.formFactor)))continue;
        const builtInPorts=transport==='nvme'?(board.nvmeSlots??board.driveSlots):board.sataPorts;
        const driveCount=link?.role==='storage'?builtInPorts+1:1;
        if(!['m2','m.2'].includes(drive.formFactor)&&driveCount>chassis.driveBays)continue;
        for(const cpu of cpus){
          if(cpu.socket!==board.socket||cpu.tdp>board.cpuTdp)continue;
          const ram=memory.find(kit=>kit.memory===board.memory&&(!kit.ecc||(cpu.ecc&&board.ecc))&&
            kit.modules<=board.ramSlots&&kit.gb<=board.maxRamGb);
          if(!ram)continue;
          for(const cooler of coolers){
            if(!cooler.sockets.includes(cpu.socket)||cooler.tdp<cpu.tdp||cooler.heightMm>chassis.maxCoolerMm||
                (cooler.radiatorMm??0)>chassis.radiatorMm)continue;
            for(const psu of power){
              if(!chassis.psuFormFactors.includes(form(psu.formFactor)))continue;
              const config={cpu:cpu.id,board:board.id,ram:[ram.id],gpus:[],drives:Array(driveCount).fill(drive.id),
                psu:psu.id,cooling:cooler.id,case:chassis.id,link:link?.id??null};
              const design=designWorkshopBuild(config);
              if(!design.error)return design;
            }
          }
        }
      }
    }
    return null;
  }
  for(const part of siteParts){
    const design=evidence(part);
    assert.ok(design,'No bootable build for '+part.id);
    assert.equal(design.config[part.category],part.id);
    assert.ok(design.spec.peakWatts>0&&design.spec.headroomW>0&&design.spec.usableStorageGb>0);
    if(part.category==='link'&&part.role==='network')assert.equal(design.spec.networkGbps,part.networkGbps);
    if(part.category==='link'&&part.role==='storage'){
      assert.ok(designWorkshopBuild({...design.config,link:null}).issues.some(issue=>issue.code==='drive-ports'));
    }
    if(part.category==='case')assert.equal(design.spec.u,part.sizeU);
  }
  assert.deepEqual(chassisChoices.filter(part=>part.formFactors.includes('ssi-eeb')).map(part=>part.id),
    ['case-skala-spur-4','case-skala-flow-6']);
});
