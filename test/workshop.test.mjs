import test from 'node:test';
import assert from 'node:assert/strict';
import {designWorkshopBuild,dispatchWorkshop,newWorkshop,validateWorkshop,workshopBuildSpec,
  workshopParts,workshopPresets,workshopQuote,workshopRigSpec} from '../workshop.mjs';

const preset=id=>structuredClone(workshopPresets[id].config);
test('the representative mining, training, API, and storage builds fit available parts',()=>{
  assert.equal(Object.keys(workshopPresets).length,4);
  for(const [id,p] of Object.entries(workshopPresets)){
    const {error,spec}=designWorkshopBuild(p.config);
    assert.equal(error,null,id);
    assert.ok(spec.kw>0&&spec.idleKw<spec.kw,id);
    assert.ok(spec.price>0&&spec.storageGb>0,id);
    assert.ok(Object.isFrozen(spec));
    assert.ok(spec.kw>=spec.trainKw&&spec.kw>=spec.apiKw&&spec.kw>=spec.storageKw);
    assert.ok(spec.caseFamily&&spec.bottleneck);
  }
  assert.ok(designWorkshopBuild(preset('mining')).spec.rate>0);
  assert.ok(designWorkshopBuild(preset('training')).spec.compute>0);
  assert.ok(designWorkshopBuild(preset('api')).spec.networkGbps>=10);
  assert.equal(designWorkshopBuild(preset('storage')).spec.vram,0);
  assert.ok(designWorkshopBuild(preset('storage')).spec.iops>=700);
});

test('rejects wrong socket, wrong memory, cooler mismatch and excess peak draw',()=>{
  const base=preset('mining');
  for(const [config,code] of [
    [{...base,cpu:'cpu-r5-48s'},'socket'],
    [{...base,ram:['ram-b5-5']},'memory'],
    [{...base,cooling:'cool-aio-441'},'cooler-socket'],
    [{...preset('api'),psu:'psu-atx-450'},'psu-rating']
  ])assert.ok(designWorkshopBuild(config).issues.some(issue=>issue.code===code),code);
});

test('RAID mirror costs half the equal drive space and does not sum VRAM across cards',()=>{
  const base=preset('storage');
  const mirrored=designWorkshopBuild(base).spec;
  const raw=designWorkshopBuild({...base,raid:'none'}).spec;
  assert.ok(mirrored.usableStorageGb<raw.usableStorageGb);
  assert.ok(mirrored.storageGb===raw.storageGb);
  assert.ok(mirrored.writeMBps<=raw.writeMBps);
  const two=preset('api'), spec=designWorkshopBuild(two).spec;
  assert.equal(spec.vram,Math.max(...two.gpus.map(id=>workshopParts[id].vram)));
});

test('stock needs deliberate purchases, parts are returned on dismantle, and sell applies resale discount',()=>{
  const g={cash:100000,rigs:[]};
  const notes=[];
  const hooks={charge:(amount,label)=>{g.cash+=amount;notes.push(label);}};
  const quote=workshopQuote(g,undefined,'mining');
  const cpu=workshopPresets.mining.config.cpu;
  assert.ok(quote.cost>0);
  assert.ok(dispatchWorkshop(g,'workshopBuild',{presetId:'mining'},hooks));
  assert.equal(g.workshop,undefined);
  assert.equal(dispatchWorkshop(g,'workshopBuyPart',{id:cpu},hooks),null);
  assert.equal(g.workshop.stock[cpu],1);
  assert.equal(workshopQuote(g,undefined,'mining').cost,quote.cost-workshopParts[cpu].price);
  assert.equal(dispatchWorkshop(g,'workshopBuild',{presetId:'mining',buyMissing:true},hooks),null);
  const build=g.workshop.builds[0];
  assert.ok(workshopBuildSpec(build)===workshopBuildSpec(build));
  assert.equal(g.workshop.stock[cpu],undefined);
  assert.equal(dispatchWorkshop(g,'workshopDismantle',{id:build.id},hooks),null);
  assert.equal(g.workshop.stock[cpu],1);
  const before=g.cash;
  assert.equal(dispatchWorkshop(g,'workshopSellPart',{id:cpu},hooks),null);
  assert.equal(g.cash-before,Math.round(workshopParts[cpu].price*.60));
  assert.ok(validateWorkshop(g));
});

test('installed build links keep stable IDs and resize failure is atomic',()=>{
  const g={cash:100000,rigs:[],workshop:newWorkshop()};
  const hooks={
    charge:n=>{g.cash+=n;},
    install(_g,build){const id=1;g.rigs.push({id,kind:'workshop-'+build.id,buildId:build.id});return {rigId:id};},
    uninstall(_g,_build,rig){g.rigs=g.rigs.filter(entry=>entry.id!==rig.id);return null;},
    resize:()=> 'Недостаточно места в стойке.'
  };
  assert.equal(dispatchWorkshop(g,'workshopBuild',{presetId:'api',buyMissing:true},hooks),null);
  const build=g.workshop.builds[0];
  assert.equal(dispatchWorkshop(g,'workshopInstall',{id:build.id,rack:'A',u:0},hooks),null);
  assert.equal(workshopRigSpec(g,g.rigs[0]).name,build.name);
  const first=structuredClone(g);
  assert.ok(dispatchWorkshop(g,'workshopSwap',{id:build.id,config:preset('storage'),buyMissing:true},hooks));
  assert.deepEqual(g,first);
  assert.ok(dispatchWorkshop(g,'workshopDismantle',{id:build.id},hooks));
  assert.ok(validateWorkshop(g));
  assert.equal(dispatchWorkshop(g,'workshopUninstall',{id:build.id},hooks),null);
  assert.equal(g.rigs.length,0);
  assert.ok(validateWorkshop(g));
  const damaged=structuredClone(g);
  damaged.workshop.builds[0].config.cpu='unknown';
  assert.equal(validateWorkshop(damaged),false);
});

test('budget-gated parts cannot be bought through direct checkout or a preset',()=>{
  const g={cash:100000,rigs:[]};
  const hooks={level:0};
  assert.ok(dispatchWorkshop(g,'workshopBuyPart',{id:'cpu-t4-12s'},hooks));
  assert.ok(dispatchWorkshop(g,'workshopBuild',{presetId:'api',buyMissing:true},hooks));
  assert.equal(g.workshop,undefined);
  assert.equal(g.cash,100000);
  assert.equal(dispatchWorkshop(g,'workshopBuild',{presetId:'mining',buyMissing:true},hooks),null);
  assert.equal(g.workshop.builds.length,1);
});

test('rejects power-connector and lane contention rather than mirroring catalog marketing limits',()=>{
  const heavy=preset('api');
  heavy.gpus=['gpu-foundry-09','gpu-foundry-09','gpu-foundry-09'];
  heavy.psu='psu-rack-800';
  const review=designWorkshopBuild(heavy);
  assert.ok(review.error);
  const links={...preset('mining'),link:'link-boreal-twin',drives:['drive-slip-05']};
  assert.ok(designWorkshopBuild(links).issues.some(issue=>issue.code==='lanes'));
});

test('real simulation persists the custom rack node and it can train, deploy, and report income',async()=>{
  const {newGame,dispatch,advance,encode,decode,rigSpec}=await import('../sim.mjs');
  const g=newGame();
  g.openingCash=g.cash=8000;
  const act=(action,args={})=>assert.equal(dispatch(g,action,args),null,action);
  act('hall',{layout:'standard'});
  for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot,zone:0});
  act('workshopBuild',{presetId:'training',buyMissing:true});
  const rack=g.systems[g.room].units.find(unit=>unit.kind==='rack').id;
  act('workshopInstall',{id:1,rack,u:0});
  const rig=g.rigs[0];
  assert.equal(rig.kind,'workshop-1');assert.equal(rigSpec(g,rig).u,4);assert.equal(rigSpec(g,rig).vram,12);
  assert.equal(workshopRigSpec(g,rig).kw,rigSpec(g,rig).kw);
  act('train',{key:'text',quality:'standard',ids:[rig.id]});
  advance(g,26);
  assert.equal(g.models[0].phase,'ready');
  act('deploy',{modelId:g.models[0].id,ids:[rig.id]});
  advance(g,3);
  assert.ok(g.models[0].requests>0&&g.models[0].earned>0);
  assert.deepEqual(decode(encode(g)),g);
  assert.ok(dispatch(g,'workshopSwap',{id:1,config:preset('api'),buyMissing:true}));
});
