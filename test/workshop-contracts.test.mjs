import test from 'node:test';
import assert from 'node:assert/strict';
import {forgetWorkshopHardware,previewWorkshopContract,signWorkshopContract,stepWorkshopContracts,validateWorkshopContracts,workshopOffer,
  workshopReservations,workshopStorageAction,workshopStorageStatus} from '../workshop-contracts.mjs';
import {workshopContractPanel} from '../workshop-contracts-ui.mjs';

const makeDrive=(id,enduranceGB=2000)=>({id,capacity:800,enduranceGB,read:240,write:170,iops:1600});
function fixture(){
  const p={id:1,room:1,cores:8,ramGb:32,ecc:true,raid:'mirror',usableStorageGb:800,iops:2600,readMBps:440,writeMBps:160,networkGbps:1,
    drives:[makeDrive('ssd-a'),makeDrive('ssd-b',20000)]};
  const q={...p,id:2,room:2,raid:'none',usableStorageGb:800,iops:1600,readMBps:240,writeMBps:170,drives:[makeDrive('backup',20000)]};
  const profiles=new Map([[1,p],[2,q]]);
  const g={hour:0,cash:1000,contracts:[]};
  const runtime={blocked:new Set(),held:new Set(),grid:true};
  const hooks={profile:(_,id)=>profiles.get(id),
    plan(s,rig,offer){
      return runtime.held.has(rig.id)||!runtime.grid?{error:'Ввод недоступен.'}:{leg:{id:offer.id,key:offer.key,room:rig.room,ids:[rig.id],offer,mounts:[],elapsed:0,down:0}};
    },
    reserve:(_,leg)=>runtime.held.add(leg.ids[0]),release:(_,leg)=>runtime.held.delete(leg.ids[0]),
    cash:(s,n)=>s.cash+=n,storageReady:(_,id)=>!runtime.blocked.has(id),healthy:leg=>runtime.grid&&!runtime.blocked.has(leg.ids[0])};
  return {p,q,g,hooks,runtime,storage:id=>workshopStorageStatus(g,id,hooks),
    action:(key,args={})=>workshopStorageAction(g,key,{rigId:1,...args},hooks),
    sign:()=>signWorkshopContract(g,{rigId:1},hooks),
    step(dt){g.hour+=dt;stepWorkshopContracts(g,dt,hooks);assert.equal(validateWorkshopContracts(g,hooks),true);}};
}
test('CPU, ECC, usable disk and random access are required; VRAM changes do not qualify a rig',()=>{
  const {p,g,hooks,sign}=fixture();
  p.cores=4;p.ecc=false;p.iops=150;p.networkGbps=.1;p.vram=96;
  const preview=previewWorkshopContract(g,{rigId:1},hooks);
  assert.match(preview.error,/8 ядер CPU.*32 ГБ памяти ECC.*700 IOPS.*1 Гбит\/с/);
  assert.ok(sign());
  assert.equal(g.contracts.length,0);
  assert.equal(g.cash,1000);
  p.cores=8;p.ecc=true;p.iops=900;p.networkGbps=1;p.vram=1;
  assert.equal(sign(),null);
  assert.equal(g.contracts[0].ids[0],1);
  assert.equal(workshopReservations(g,1).contractGb,480);
  assert.equal(forgetWorkshopHardware(g,1),false);
  assert.ok(sign());
});
test('rental counts throughput, charges SLA and releases physical reservation',()=>{
  const {g,runtime,sign,step}=fixture();
  assert.equal(sign(),null);
  step(4);
  runtime.grid=false;step(2);
  assert.match(g.workshopContracts[0].reason,/Нет питания/);
  runtime.grid=true;step(22);
  const c=g.workshopContracts[0];
  assert.equal(c.status,'breached');
  assert.equal(c.down,2);
  assert.equal(c.processedGb,26*55);
  assert.ok(c.penalty>0);
  assert.equal(g.cash,1000+c.payout);
  assert.equal(g.contracts.length,0);
  assert.equal(runtime.held.size,0);
});
test('mirrored drives keep data after one failure but low degraded IOPS can breach SLA',()=>{
  const {p,g,sign,action,step,storage}=fixture();
  p.drives[1].iops=800;
  assert.equal(action('workshopVolume',{sizeGb:200}),null);
  assert.equal(sign(),null);
  g.workshopStorage[0].wear[0]=p.drives[0].enduranceGB;
  assert.equal(storage(1).state,'degraded');
  assert.equal(storage(1).lost,false);
  assert.equal(storage(1).capacityGb,800);
  step(2);
  assert.match(g.workshopContracts[0].reason,/700 IOPS/);
  assert.equal(action('workshopRebuild',{driveIndex:0}),null);
  assert.equal(g.cash,965);
  assert.ok(storage(1).rebuilding.remaining>=480);
  step(.5);
  assert.equal(storage(1).state,'degraded');
  step(2);
  assert.equal(storage(1).state,'healthy');
  assert.ok(g.workshopContracts[0].processedGb>0);
  assert.equal(storage(1).drives[0].online,true);
});
test('separate backup reserves destination GB, pauses without connectivity, and restores after replacing both disks',()=>{
  const {p,g,runtime,action,step,storage}=fixture();
  assert.equal(action('workshopVolume',{sizeGb:240}),null);
  assert.match(action('workshopBackup',{targetId:1}),/другом сервере/);
  assert.equal(action('workshopBackup',{targetId:2}),null);
  assert.equal(storage(2).backupGb,240);
  runtime.blocked.add(2);step(1);
  assert.equal(storage(1).job.copied,0);
  runtime.blocked.clear();step(1);
  assert.ok(storage(1).snapshot.intact);
  assert.equal(storage(2).backupGb,240);
  assert.equal(forgetWorkshopHardware(g,2),false);
  const volume=g.workshopStorage.find(row=>row.rigId===1);
  volume.wear[0]=p.drives[0].enduranceGB;volume.wear[1]=p.drives[1].enduranceGB;volume.lost=true;
  assert.equal(storage(1).state,'offline');
  assert.equal(action('workshopRebuild',{driveIndex:0}),null);step(1);
  assert.equal(storage(1).state,'degraded');
  assert.equal(storage(1).lost,true);
  assert.equal(action('workshopRestore'),null);step(1);
  assert.equal(storage(1).lost,false);
  assert.equal(storage(1).volumeGb,240);
  assert.equal(action('workshopRebuild',{driveIndex:1}),null);step(1);
  assert.equal(storage(1).state,'healthy');
  assert.equal(storage(1).snapshot.intact,true);
});
test('backup requires additional capacity to replace a completed copy safely and forged holds cannot decode',()=>{
  const {g,hooks,action,step,storage,sign}=fixture();
  action('workshopVolume',{sizeGb:420});action('workshopBackup',{targetId:2});step(1);
  assert.equal(storage(2).backupGb,420);
  assert.match(action('workshopBackup',{targetId:2}),/недостаточно/);
  assert.equal(action('workshopDropStorage',{proceed:true}),null);
  assert.equal(sign(),null);
  assert.equal(validateWorkshopContracts(JSON.parse(JSON.stringify(g)),hooks),true);
  assert.match(workshopContractPanel(g,{rigId:1,preview:args=>previewWorkshopContract(g,args,hooks),storage}),/480 ГБ/);
  g.contracts.length=0;
  assert.equal(validateWorkshopContracts(g,hooks),false);
});
test('actual sustained writes exhaust rated endurance',()=>{
  const {p,g,step,sign,storage}=fixture();
  p.drives[0].enduranceGB=100;
  assert.equal(sign(),null);
  step(2);
  assert.equal(g.workshopStorage[0].wear[0],110);
  assert.equal(storage(1).state,'degraded');
  assert.equal(storage(1).lost,false);
});

test('four disks form two mirror pairs, not one four-way mirror',()=>{
  const {p,g,action,storage}=fixture();
  p.drives=[makeDrive('a'),makeDrive('b'),makeDrive('c'),makeDrive('d')];
  p.usableStorageGb=1600;
  action('workshopVolume',{sizeGb:200});
  const data=g.workshopStorage[0];
  data.wear[0]=2000;data.wear[2]=2000;
  assert.equal(storage(1).state,'degraded');
  assert.equal(storage(1).capacityGb,1600);
  data.wear[1]=2000;
  assert.equal(storage(1).state,'offline');
});
