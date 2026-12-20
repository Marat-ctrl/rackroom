import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,decode,dispatch,encode,finance,inspectWorkshopStorage,newGame,previewWorkshopLease,roomLoad} from '../sim.mjs';
import {workshopPresets} from '../workshop.mjs';
import {workshopOffer} from '../workshop-contracts.mjs';

function build(){
  const g=newGame();g.cash=10000;g.openingCash=g.cash;
  const act=(action,args={})=>assert.equal(dispatch(g,action,args),null,action);
  act('hall');
  for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot});
  const rack=g.systems[1].units.find(x=>x.kind==='rack').id;
  const cheapCpu={...workshopPresets.storage.config,drives:['drive-slip-08','drive-slip-08']};
  act('workshopBuild',{config:cheapCpu,buyMissing:true});
  act('workshopInstall',{id:g.workshop.builds[0].id,rack,u:0});
  const archive={...workshopPresets.storage.config,drives:Array(4).fill('drive-spindle-01')};
  act('workshopBuild',{config:archive,buyMissing:true});
  act('workshopInstall',{id:g.workshop.builds[1].id,rack,u:4});
  const [a,b]=g.rigs.map(r=>r.id);
  return {g,act,a,b};
}

test('CPU-only mirrored NVMe build rents real resources, while same-class HDD fails IOPS requirement',()=>{
  const {g,act,a,b}=build();
  assert.equal(previewWorkshopLease(g,{rigId:a}).error,null);
  assert.match(previewWorkshopLease(g,{rigId:b}).error,/700 IOPS/);
  act('workshopSign',{rigId:a});
  assert.equal(g.rigs[0].mode,'rent');
  assert.equal(roomLoad(g,1).zones[0].reservedNet,1);
  assert.ok(dispatch(g,'endContract',{proceed:true,offerId:g.contracts[0].id}));
  assert.deepEqual(decode(encode(g)),g);
  advance(g,workshopOffer.hours);
  assert.equal(g.workshopContracts[0].status,'complete');
  assert.equal(g.workshopContracts[0].payout,workshopOffer.pay);
  assert.equal(g.rigs[0].mode,'idle');
  assert.equal(roomLoad(g,1).zones[0].reservedNet,0);
  assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
});
test('a separate backup consumes actual destination space and keeps its hardware from dismantling',()=>{
  const {g,act,a,b}=build();
  act('workshopVolume',{rigId:a,sizeGb:240});
  act('workshopBackup',{rigId:a,targetId:b});
  assert.equal(inspectWorkshopStorage(g,b).backupGb,240);
  act('power',{on:false});
  advance(g,1);
  assert.equal(inspectWorkshopStorage(g,a).job.copied,0);
  act('power',{on:true});
  advance(g,2);
  assert.equal(inspectWorkshopStorage(g,a).snapshot.intact,true);
  assert.ok(dispatch(g,'workshopUninstall',{id:g.workshop.builds[1].id}));
  assert.deepEqual(decode(encode(g)),g);
});

test('recovering from disk failures during the lease restores service but cannot erase recorded downtime',()=>{
  const {g,act,a,b}=build();
  act('workshopVolume',{rigId:a,sizeGb:240});
  act('workshopBackup',{rigId:a,targetId:b});
  advance(g,2);
  assert.ok(inspectWorkshopStorage(g,a).snapshot.intact);
  act('workshopSign',{rigId:a});
  const store=g.workshopStorage.find(row=>row.rigId===a);
  store.wear=[1e6,1e6];store.lost=true;
  advance(g,2);
  assert.equal(g.workshopContracts[0].down,2);
  act('workshopRebuild',{rigId:a,driveIndex:0});
  advance(g,3);
  assert.equal(inspectWorkshopStorage(g,a).state,'degraded');
  act('workshopRestore',{rigId:a});
  advance(g,3);
  assert.equal(inspectWorkshopStorage(g,a).lost,false);
  const served=g.workshopContracts[0].processedGb;
  advance(g,3);
  assert.ok(g.workshopContracts[0].processedGb>served);
  assert.ok(g.workshopContracts[0].down>=2);
  assert.deepEqual(decode(encode(g)),g);
});
