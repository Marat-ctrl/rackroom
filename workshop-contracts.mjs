const tiny=1e-8;
export const workshopOffer=Object.freeze({
  name:'Поиск по архиву кадров',client:'Анимационная студия',hours:28,pay:960,sla:.97,
  cores:8,ramGb:32,ecc:true,capacityGb:480,iops:700,readMBps:110,networkGbps:1,
  dataGbPerHour:55,net:1
});
const asNumber=(v,f=0)=>Number.isFinite(v)?v:f;
const parts=(hooks,g,id)=>hooks.profile(g,id);
const storageState=(g,id)=>g.workshopStorage?.find(row=>row.rigId===id);
const findContract=(g,id)=>g.workshopContracts?.find(row=>row.rigId===id&&row.status==='active');
const diskGB=d=>asNumber(d.capacity??d.gb);
const writeRate=d=>asNumber(d.write??d.writeMBps??d.speed);
const driveName=d=>d.name??d.id;
const capacity=p=>asNumber(p.usableStorageGb??p.storageGb);
const now=g=>asNumber(g.hour);
const makeStorage=(p)=>({rigId:p.id,volumeGb:0,lost:false,wear:p.drives.map(()=>0),rebuilding:null,snapshot:null,job:null});
function ensure(g,p){
  g.workshopStorage??=[];
  let s=storageState(g,p.id);
  if(!s){s=makeStorage(p);g.workshopStorage.push(s);}
  return s;
}
function driveLimit(d){
  return Math.max(100,asNumber(d.enduranceGB??(d.endurance*1000),100000));
}
export function seedWorkshopWear(g,p,ratios){
  if(!p||!Array.isArray(ratios)||!ratios.some(n=>n>0))return;
  const state=ensure(g,p);
  state.wear=p.drives.map((d,i)=>asNumber(ratios[i])*driveLimit(d));
}
function driveUp(s,d,i){
  return s?.rebuilding?.index!==i&&asNumber(s?.wear?.[i])<driveLimit(d);
}
function capabilities(p,s){
  if(!p||!Array.isArray(p.drives)||!p.drives.length)return {capacityGb:0,iops:0,readMBps:0,writeMBps:0,state:'offline',failed:[]};
  const working=p.drives.filter((d,i)=>driveUp(s,d,i));
  const failed=p.drives.flatMap((d,i)=>driveUp(s,d,i)?[]:[i]);
  const pairs=p.raid==='mirror'?Array.from({length:p.drives.length/2},(_,i)=>[i*2,i*2+1]):[];
  const faulted=(!working.length||(p.raid==='stripe'&&failed.length)||pairs.some(pair=>pair.every(i=>failed.includes(i))));
  if(faulted)return {capacityGb:0,iops:0,readMBps:0,writeMBps:0,state:'offline',failed};
  const base={capacityGb:capacity(p),iops:asNumber(p.iops),readMBps:asNumber(p.readMBps),writeMBps:asNumber(p.writeMBps)};
  if(!failed.length)return {...base,state:'healthy',failed};
  if(p.raid==='mirror'){
    const write= pairs.reduce((n,pair)=>n+Math.min(...pair.filter(i=>!failed.includes(i)).map(i=>writeRate(p.drives[i]))),0);
    return {capacityGb:base.capacityGb,iops:working.reduce((n,d)=>n+asNumber(d.iops),0)*.75,
      readMBps:Math.min(working.reduce((n,d)=>n+asNumber(d.read),0),base.readMBps)*.85,writeMBps:Math.min(write,base.writeMBps)*.78,state:'degraded',failed};
  }
  return {capacityGb:Math.min(base.capacityGb,working.reduce((n,d)=>n+diskGB(d),0)),iops:base.iops*.55,
    readMBps:base.readMBps*.55,writeMBps:base.writeMBps*.55,state:'degraded',failed};
}
function write(p,s,gb){
  const indices=p.drives.flatMap((d,i)=>driveUp(s,d,i)?[i]:[]);
  if(!indices.length||gb<=tiny)return;
  for(const i of indices)s.wear[i]+=p.raid==='mirror'?gb/Math.max(1,p.drives.length/2):gb/indices.length;
  if(capabilities(p,s).state==='offline')s.lost=true;
}
export function workshopReservations(g,id){
  const s=storageState(g,id), contract=findContract(g,id);
  const reserves=(g.workshopStorage??[]).reduce((acc,row)=>{
    if(row.snapshot?.targetId===id)acc.backupGb+=row.snapshot.gb;
    if(row.job?.targetId===id){
      acc.busy=true;acc.networkBusy=true;
      if(row.job.kind==='backup')acc.backupGb+=row.job.gb;
    }
    return acc;
  },{backupGb:0,busy:!!(s?.job||s?.rebuilding),networkBusy:!!s?.job});
  const volumeGb=s?.volumeGb??0,contractGb=contract?workshopOffer.capacityGb:0;
  return {...reserves,volumeGb,contractGb,locked:!!(volumeGb||contractGb||reserves.backupGb||reserves.busy)};
}
export function workshopStorageStatus(g,id,hooks){
  const p=parts(hooks,g,id);
  if(!p)return null;
  const s=storageState(g,id), available=capabilities(p,s), held=workshopReservations(g,id);
  const target=s?.snapshot&&parts(hooks,g,s.snapshot.targetId);
  const targetState=target&&storageState(g,target.id);
  return {...available,...held,id,raid:p.raid,networkGbps:p.networkGbps,freeGb:Math.max(0,available.capacityGb-held.volumeGb-held.contractGb-held.backupGb),
    lost:s?.lost??false,job:s?.job??null,rebuilding:s?.rebuilding??null,
    snapshot:s?.snapshot?{...s.snapshot,intact:!!target&&!targetState?.lost&&capabilities(target,targetState).state!=='offline'}:null,
    drives:p.drives.map((d,i)=>({name:driveName(d),wear:Math.min(1,asNumber(s?.wear?.[i])/driveLimit(d)),online:driveUp(s,d,i)}))};
}
function leaseOffer(g,serial){
  return {key:'gpu',id:'workshop:'+Math.floor(now(g))+':'+serial,client:workshopOffer.client,name:workshopOffer.name,
    gpus:1,vram:1,quantity:1,net:workshopOffer.net,kw:0,ups:0,hours:workshopOffer.hours,pay:workshopOffer.pay,sla:workshopOffer.sla};
}
function required(p,s,hold,active=false){
  const o=workshopOffer;
  const caps=capabilities(p,s);
  const missing=[];
  if(asNumber(p.cores)<o.cores)missing.push(o.cores+' ядер CPU');
  if(asNumber(p.ramGb)<o.ramGb||o.ecc&&!p.ecc)missing.push(o.ramGb+' ГБ памяти ECC');
  if(caps.capacityGb-hold.volumeGb-hold.backupGb<(active||!hold.contractGb?o.capacityGb:o.capacityGb*2))missing.push(o.capacityGb+' ГБ полезной ёмкости');
  if(caps.iops<o.iops)missing.push(o.iops+' IOPS');
  if(caps.readMBps<o.readMBps)missing.push(o.readMBps+' МБ/с чтения');
  if(asNumber(p.networkGbps)<o.networkGbps)missing.push(o.networkGbps+' Гбит/с сети');
  if(s?.lost)missing.push('восстановить данные');
  return missing;
}
export function previewWorkshopContract(g,{rigId}={},hooks){
  const p=parts(hooks,g,rigId);
  if(!p)return {offer:workshopOffer,error:'Выбери собранный сервер.',missing:[],leg:null};
  const held=workshopReservations(g,rigId);
  const missing=required(p,storageState(g,rigId),held);
  if(missing.length||held.contractGb||held.busy)
    return {offer:workshopOffer,error:missing.length?'Не хватает: '+missing.join(', ')+'.':'Сервер уже занят.',missing,leg:null};
  if((g.workshopContracts??[]).filter(row=>row.status==='active').length>=12)return {offer:workshopOffer,error:'Достигнут лимит действующих заказов.',missing,leg:null};
  if(g.contracts.length>=70)return {offer:workshopOffer,error:'Нет места для новых договоров.',missing,leg:null};
  const seq=(g.workshopContractSerial??0)+1;
  const offer=leaseOffer(g,seq);
  const plan=hooks.plan(g,p,offer);
  return {offer:workshopOffer,missing,error:plan.error??null,leg:plan.leg??null,seq};
}
export function signWorkshopContract(g,args,hooks){
  const plan=previewWorkshopContract(g,args,hooks);
  if(plan.error||!plan.leg)return plan.error??'Не удалось зарезервировать сервер.';
  const p=parts(hooks,g,args.rigId);
  ensure(g,p);
  g.workshopContractSerial=plan.seq;
  g.workshopContracts??=[];
  if(g.workshopContracts.length>=24)g.workshopContracts.splice(g.workshopContracts.findIndex(row=>row.status!=='active'),1);
  const {leg}=plan;
  g.workshopContracts.push({id:leg.id,rigId:p.id,room:p.room,started:now(g),elapsed:0,down:0,processedGb:0,payout:0,penalty:0,status:'active',reason:null});
  const reserved={...leg,workshopId:leg.id};
  hooks.reserve(g,reserved);g.contracts.push(reserved);
  hooks.log?.(g,'Принят заказ: '+workshopOffer.name,0);
  return null;
}
export function workshopStorageAction(g,action,{rigId,targetId,driveIndex,sizeGb,proceed}={},hooks){
  const p=parts(hooks,g,rigId);
  if(!p)return 'Выбери собранный сервер.';
  const state=storageState(g,rigId), capacityNow=capabilities(p,state);
  const ready=state?.job||state?.rebuilding;
  if(action==='workshopVolume'){
    if(ready||state?.volumeGb||findContract(g,rigId))return 'На сервере уже зарезервировано хранилище.';
    const gb=sizeGb??Math.min(240,workshopStorageStatus(g,rigId,hooks).freeGb);
    if(!Number.isFinite(gb)||gb<16||gb>workshopStorageStatus(g,rigId,hooks).freeGb)return 'Не хватает свободного места для тома.';
    const s=ensure(g,p);s.volumeGb=gb;s.lost=false;write(p,s,gb);
    return null;
  }
  if(action==='workshopDropStorage'){
    if(!proceed||!state||ready||findContract(g,rigId))return 'Сначала подтверди удаление и дождись окончания задач.';
    state.volumeGb=0;state.lost=false;state.snapshot=null;return null;
  }
  if(action==='workshopRebuild'){
    if(ready||!state||!Number.isInteger(driveIndex)||!capacityNow.failed.includes(driveIndex))return 'Выбери неисправный диск, который ещё не восстанавливается.';
    const cost=35;
    if(g.cash<cost)return 'Нужно $35 на замену накопителя.';
    hooks.cash(g,-cost,'Запчасть: накопитель');
    state.rebuilding={index:driveIndex,remaining:Math.max(40,asNumber(state.volumeGb)+(findContract(g,rigId)?workshopOffer.capacityGb:0)),started:now(g)};
    return null;
  }
  if(action!=='workshopBackup'&&action!=='workshopRestore')return 'Неизвестная операция хранилища.';
  if(!state||ready||state.volumeGb<16)return 'Нужен том без текущего копирования или ремонта.';
  const restoring=action==='workshopRestore';
  if(restoring&&(!state.snapshot||capacityNow.state==='offline'||!state.lost))return 'Для восстановления нужен потерянный том, исправные диски и резервная копия.';
  if(!restoring&&(state.lost||capacityNow.state==='offline'))return 'Не с чего копировать: исходный том недоступен.';
  const id=restoring?state.snapshot.targetId:targetId;
  const target=parts(hooks,g,id);
  if(!target||target.id===p.id)return 'Резервная копия должна лежать на другом сервере.';
  const targetStatus=workshopStorageStatus(g,target.id,hooks);
  if(targetStatus.state==='offline'||targetStatus.lost||targetStatus.busy||targetStatus.contractGb||p.networkGbps<=0||target.networkGbps<=0)
    return 'Другой сервер недоступен для этой передачи.';
  const gb=restoring?state.snapshot.gb:state.volumeGb;
  if(restoring&&capacityNow.capacityGb<state.volumeGb+workshopReservations(g,rigId).contractGb+workshopReservations(g,rigId).backupGb)
    return 'На исправных дисках недостаточно места, чтобы восстановить том.';
  if(!restoring&&targetStatus.freeGb+tiny<gb)
    return 'На другом сервере недостаточно места для копии.';
  ensure(g,target);
  state.job={kind:restoring?'restore':'backup',targetId:target.id,gb,copied:0,started:now(g),reason:null};
  return null;
}
function cancelTransfersTo(g,id){
  for(const row of g.workshopStorage??[]){
    if(row.snapshot?.targetId===id)row.snapshot=null;
    if(row.job?.targetId===id){row.job.reason='Резервный сервер потерял данные.';row.job=null;}
  }
}
function stepStorage(g,dt,hooks){
  const ready=(id,network)=>hooks.storageReady?.(g,id,{network})??true;
  for(const s of g.workshopStorage??[]){
    const p=parts(hooks,g,s.rigId);
    if(!p)continue;
    if(s.rebuilding&&ready(p.id,false)){
      const d=p.drives[s.rebuilding.index];
      const speed=Math.min(120,Math.max(1,writeRate(d)))*3.6;
      s.rebuilding.remaining-=speed*dt;
      if(s.rebuilding.remaining<=tiny){
        s.wear[s.rebuilding.index]=0;s.rebuilding=null;
        if(!s.volumeGb)s.lost=false;
      }
    }
    if(!s.job)continue;
    const job=s.job, restoring=job.kind==='restore';
    const target=parts(hooks,g,job.targetId), b=storageState(g,job.targetId);
    const off=target&&capabilities(target,b), here=capabilities(p,s);
    if(!off||b?.lost||off.state==='offline'||here.state==='offline'||!restoring&&s.lost){
      s.job=null;
      hooks.log?.(g,'Копирование остановлено: потерян доступ к дискам.',0);
      continue;
    }
    const a=restoring?off:here, z=restoring?here:off;
    if(!ready(p.id,true)||!ready(target.id,true)){
      job.reason='Нет питания или связи. Передача продолжится после восстановления.';
      continue;
    }
    job.reason=null;
    const speed=Math.min(a.readMBps,z.writeMBps,p.networkGbps*125,target.networkGbps*125);
    if(speed<=tiny){job.reason='Нет доступной скорости передачи.';continue;}
    const copied=Math.min(job.gb-job.copied,dt*speed*3.6);
    job.copied+=copied;write(restoring?p:target,restoring?s:b,copied);
    if(capabilities(restoring?p:target,restoring?s:b).state==='offline'){
      cancelTransfersTo(g,restoring?p.id:target.id);
      s.job=null;continue;
    }
    if(job.copied+tiny>=job.gb){
      if(restoring){s.lost=false;}else{s.snapshot={targetId:target.id,gb:job.gb,created:now(g)};}
      s.job=null;
      hooks.log?.(g,restoring?'Том восстановлен из отдельной копии.':'Резервная копия готова.',0);
    }
  }
}
export function stepWorkshopContracts(g,dt,hooks){
  if(!Number.isFinite(dt)||dt<=0)return;
  stepStorage(g,dt,hooks);
  for(const c of g.workshopContracts??[]){
    if(c.status!=='active')continue;
    const leg=g.contracts.find(row=>row.workshopId===c.id), p=parts(hooks,g,c.rigId);
    const s=storageState(g,c.rigId);
    const slice=Math.min(dt,workshopOffer.hours-c.elapsed);
    const missing=p?required(p,s,workshopReservations(g,p.id),true):['рабочий сервер'];
    const online=leg&&(hooks.healthy?.(leg)??true);
    if(!online||missing.length){
      c.down+=slice;c.reason=online?'Не хватает: '+missing.join(', ')+'.':'Нет питания или связи с сервером.';
    }else{
      c.reason=null;
      const gb=workshopOffer.dataGbPerHour*slice;
      write(p,s,gb);c.processedGb+=gb;
      if(s.lost)cancelTransfersTo(g,p.id);
    }
    c.elapsed+=slice;
    if(c.elapsed+tiny<workshopOffer.hours)continue;
    const o=workshopOffer;
    const breached=c.down>o.hours*(1-o.sla)+tiny;
    const penalty=breached?Math.min(o.pay,Math.round(o.pay*(.18+.82*c.down/o.hours))):0;
    c.status=breached?'breached':'complete';c.penalty=penalty;c.payout=o.pay-penalty;
    hooks.cash(g,o.pay,'Аренда: '+o.name);
    if(penalty)hooks.cash(g,-penalty,'Штраф SLA: '+o.name);
    hooks.settled?.(c,o.pay,penalty);
    if(leg){hooks.release(g,leg);g.contracts=g.contracts.filter(row=>row!==leg);}
  }
}

export function forgetWorkshopHardware(g,id){
  if(workshopReservations(g,id).locked)return false;
  if(g.workshopStorage)g.workshopStorage=g.workshopStorage.filter(row=>row.rigId!==id);
  return true;
}
export function validateWorkshopContracts(g,hooks){
  const rows=g.workshopContracts??[], storage=g.workshopStorage??[];
  const valid=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
  if(!Array.isArray(rows)||rows.length>24||new Set(rows.map(r=>r?.id)).size!==rows.length||
    !Array.isArray(storage)||storage.length>300||new Set(storage.map(r=>r?.rigId)).size!==storage.length||
    g.workshopContractSerial!==undefined&&(!Number.isSafeInteger(g.workshopContractSerial)||g.workshopContractSerial<0))return false;
  for(const s of storage){
    if(!s||!Number.isSafeInteger(s.rigId))return false;
    const p=parts(hooks,g,s.rigId);
    if(!p||!Array.isArray(s.wear)||s.wear.length!==p.drives.length||s.wear.some(v=>!valid(v,0,1e12))||
      !valid(s.volumeGb,0,capacity(p))||typeof s.lost!=='boolean')return false;
    const targetOk=id=>s.rigId!==id&&storageState(g,id)&&parts(hooks,g,id);
    if(s.snapshot!==null){
      const b=s.snapshot;
      if(!b||!targetOk(b.targetId)||!valid(b.gb,16,s.volumeGb)||!valid(b.created,0,now(g)))return false;
    }
    if(s.job!==null){
      const b=s.job;
      if(!b||!['backup','restore'].includes(b.kind)||!targetOk(b.targetId)||!valid(b.gb,16,s.volumeGb)||
        !valid(b.copied,0,b.gb)||!valid(b.started,0,now(g))||b.reason!==null&&typeof b.reason!=='string'||
        b.kind==='restore'&&b.targetId!==s.snapshot?.targetId)return false;
    }
    if(s.rebuilding!==null){
      const b=s.rebuilding;
      if(!b||s.job||!Number.isInteger(b.index)||!valid(b.index,0,p.drives.length-1)||
        !valid(b.started,0,now(g))||!valid(b.remaining,0,capacity(p)+workshopOffer.capacityGb))return false;
    }
    const hold=workshopReservations(g,s.rigId);
    if(hold.volumeGb+hold.backupGb+hold.contractGb>capacity(p)+tiny)return false;
  }
  const active=new Set(), links=new Set();
  for(const c of rows){
    if(!c||!/^workshop:\d+:\d+$/.test(c.id)||!Number.isSafeInteger(c.rigId)||!Number.isInteger(c.room)||
      !valid(c.started,0,now(g))||!valid(c.elapsed,0,workshopOffer.hours+tiny)||
      !valid(c.down,0,c.elapsed+tiny)||!valid(c.processedGb,0,workshopOffer.dataGbPerHour*workshopOffer.hours+tiny)||
      !valid(c.payout,0,workshopOffer.pay)||!valid(c.penalty,0,workshopOffer.pay)||
      c.reason!==null&&(typeof c.reason!=='string'||c.reason.length>240))return false;
    if(c.status==='active'){
      const p=parts(hooks,g,c.rigId);
      const leg=g.contracts.find(row=>row.workshopId===c.id);
      if(!p||!storageState(g,c.rigId)||active.has(c.rigId)||!leg||leg.id!==c.id||leg.room!==p.room||leg.room!==c.room||
        leg.ids.length!==1||leg.ids[0]!==c.rigId||leg.offer?.id!==c.id||
        leg.offer.hours!==workshopOffer.hours||leg.offer.pay!==workshopOffer.pay||leg.offer.net!==workshopOffer.net||
        c.payout!==0||c.penalty!==0)return false;
      active.add(c.rigId);links.add(c.id);
    }else if(!['complete','breached'].includes(c.status)||Math.abs(c.elapsed-workshopOffer.hours)>tiny||c.payout+c.penalty!==workshopOffer.pay)return false;
  }
  const legs=g.contracts.filter(row=>row.workshopId!==undefined);
  return legs.length===links.size&&legs.every(row=>links.has(row.workshopId));
}
export const workshopContractRows=g=>g.workshopContracts??[];
