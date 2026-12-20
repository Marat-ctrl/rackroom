export const powerCircuits=Object.freeze(['A','B']);
export const generatorTerms=Object.freeze({
  price:720, maxKw:6, startHours:.75, tankLiters:18, includedLiters:6, fuelPrice:4.8, idleLitersPerHour:.18, litersPerKWh:.34
});
const failbackHours=.75, eps=1e-8;
const dispatchDefault=['project','rental','api','training','mining'];
const ratingKeys=[...powerCircuits,'shared'];
const rating=n=>Number.isFinite(n)&&n>=0&&n<=250;
const finite=(n,min=0,max=1e9)=>Number.isFinite(n)&&n>=min&&n<=max;
const keyOf=id=>String(id);
const validKey=id=>typeof id==='string'&&id.length>0&&id.length<=140&&/^[a-z0-9:-]+$/.test(id);
const ratedInput=kw=>finite(kw)?kw:0;
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const checkedCircuit=c=>powerCircuits.includes(c);
const orderValid=a=>Array.isArray(a)&&a.length>=1&&a.length<=2&&new Set(a).size===a.length&&a.every(checkedCircuit);
const defaultGenerator=()=>({installed:false,armed:false,fuelLiters:0});
export const initialElectricalPower=()=>({enabled:false,limits:{A:null,B:null,shared:null},racks:{},priorities:{},
  routes:{},upsKWh:null,outageHours:0,generator:defaultGenerator()});
export const electricalPower=system=>system?.electricalPower??initialElectricalPower();

export function previewPowerChange(system,action,args={},cash=Infinity){
  const before=electricalPower(system);
  const fail=error=>({error,price:0,config:before,label:''});
  if(!Array.isArray(system?.units))return fail('Электросхема доступна в машинном зале.');
  let patch={}, price=0, label='';
  switch(action){
    case 'setPowerMode':
      if(typeof args.enabled!=='boolean'||(args.upsKWh!==undefined&&!finite(args.upsKWh)))return fail('Выбери рабочий режим электросхемы.');
      patch={enabled:args.enabled,...(!args.enabled?{routes:{},outageHours:0}:{})};
      if(before.upsKWh===null&&args.upsKWh!==undefined)patch.upsKWh=args.upsKWh;
      break;
    case 'assignPowerRack':{
      const {id,circuits}=args;
      if(!system.units.some(u=>u.kind==='rack'&&u.id===id)||!orderValid(circuits))return fail('Выбери стойку и независимые линии A/B.');
      patch={enabled:true,racks:{...before.racks,[id]:[...circuits]}};
      break;
    }
    case 'clearPowerRack':{
      if(!validKey(args.id))return fail('Выбери стойку.');
      const racks={...before.racks};
      delete racks[args.id];
      patch={racks};
      break;
    }
    case 'setPowerLimit':
      if(!ratingKeys.includes(args.circuit)||!(args.kw===null||rating(args.kw)))return fail('Лимит должен быть от 0 до 250 кВт, либо по паспорту.');
      patch={enabled:true,limits:{...before.limits,[args.circuit]:args.kw}};
      break;
    case 'setPowerPriority':{
      if(!validKey(args.id)||!(args.priority===null||Number.isInteger(args.priority)&&finite(args.priority,-9,9)))return fail('Приоритет задачи: от −9 до +9.');
      const priorities={...before.priorities};
      if(args.priority===null||args.priority===0)delete priorities[args.id];
      else priorities[args.id]=args.priority;
      if(Object.keys(priorities).length>600)return fail('Слишком много отдельных приоритетов.');
      patch={enabled:true,priorities};
      break;
    }
    case 'installGenerator':
      if(before.generator.installed)return fail('Генератор уже смонтирован.');
      price=generatorTerms.price;label='Резервный генератор';
      patch={enabled:true,outageHours:0,generator:{installed:true,armed:true,fuelLiters:generatorTerms.includedLiters}};
      break;
    case 'armGenerator':
      if(!before.generator.installed||typeof args.on!=='boolean')return fail('Сначала поставь генератор.');
      patch={generator:{...before.generator,armed:args.on},...(before.generator.armed!==args.on?{outageHours:0}:{})};
      break;
    case 'refuelGenerator':{
      const free=generatorTerms.tankLiters-before.generator.fuelLiters;
      if(!before.generator.installed||!finite(args.liters,.01,generatorTerms.tankLiters)||args.liters>free+eps)
        return fail('Укажи объём топлива в пределах свободного места бака.');
      price=Math.round(args.liters*generatorTerms.fuelPrice*100)/100;label='Топливо генератора';
      patch={generator:{...before.generator,fuelLiters:Math.min(generatorTerms.tankLiters,before.generator.fuelLiters+args.liters)}};
      break;
    }
    default:return fail('Неизвестная настройка электросхемы.');
  }
  if(price>cash)return {...fail('Не хватает денег.'),price};
  return {error:null,price,config:{...before,...patch},label};
}
export function changePower(system,action,args={},hooks={}){
  if(action==='setPowerPriority'&&args.priority!==null&&args.priority!==0&&hooks.validTask&&!hooks.validTask(args.id))
    return 'Эта задача не найдена в данном зале.';
  const next=previewPowerChange(system,action,args,hooks.cash);
  if(next.error)return next.error;
  if(next.price)hooks.charge?.(-next.price,next.label);
  system.electricalPower=next.config;
  return null;
}

function sourceProfile(config,sharedCap,params,ups){
  const {step,gridAvailable,serviceOn}=params;
  const {generator,outageHours}=config;
  const span=Math.max(step,.0001), delayRemaining=Math.max(0,generatorTerms.startHours-outageHours);
  let phase=generator.installed?(generator.armed?'standby':'disarmed'):'not-installed', source='none', capacity=0, reason='power-off';
  if(serviceOn&&gridAvailable){source='grid';capacity=sharedCap;reason=null;}
  else if(serviceOn){
    if(generator.installed&&generator.armed){
      if(delayRemaining>eps)phase='starting';
      else if(generator.fuelLiters>generatorTerms.idleLitersPerHour*span+eps){
        phase='running';source='generator';capacity=Math.min(sharedCap,generatorTerms.maxKw,
          (generator.fuelLiters/span-generatorTerms.idleLitersPerHour)/generatorTerms.litersPerKWh);reason=null;
      }else phase='fuel-empty';
    }
    if(source==='none'&&ups>eps){source='ups';capacity=Math.min(sharedCap,ups/span);reason=null;}
    if(source==='none')reason=phase==='starting'?'generator-starting':phase==='fuel-empty'?'generator-fuel':'ups-empty';
  }
  return {source,capacity,reason,generator:{...generator,phase,delayRemaining:phase==='starting'?delayRemaining:0,limitKw:generatorTerms.maxKw}};
}

function circuitCandidates(setting,rig){
  const primary=setting.racks[rig.rack]?.[0]??'A';
  const secondary=rig.dual?setting.racks[rig.rack]?.[1]??null:null;
  return [primary,secondary];
}

function routeTask(task,config,remaining,failed,costFactor,source){
  const lines=task.rigs.map((rig,i)=>{
    const routes=circuitCandidates(config,rig);
    return {...rig,position:i,primary:routes[0],secondary:routes[1],electricalKw:rig.kw*costFactor};
  });
  for(const [index,load] of task.auxLoads.entries()){
    const {rack,kw}=load, id=task.id+':aux:'+index;
    const [primary]=circuitCandidates(config,{rack,dual:false});
    lines.push({id,rack,position:lines.length,primary,secondary:null,kw,electricalKw:kw*costFactor,virtual:true});
  }
  lines.sort((a,b)=>Number(Boolean(a.secondary))-Number(Boolean(b.secondary))||b.electricalKw-a.electricalKw);
  if(lines.some(r=>failed.has(r.primary)&&!r.secondary))return {error:'single-input',lines};
  if(lines.some(r=>failed.has(r.primary)&&failed.has(r.secondary)))return {error:'circuit-failed',lines};
  const deadEnd=new Set();
  const search=(index,left)=>{
    if(index>=lines.length)return [];
    const key=[index,left.A.toFixed(7),left.B.toFixed(7)].join(':');
    if(deadEnd.has(key)||deadEnd.size>=4096)return null;
    const rig=lines[index],last=config.routes[keyOf(rig.id)];
    const stable=last?.circuit===rig.secondary&&last.readyHours<failbackHours-eps;
    const order=stable?[rig.secondary,rig.primary]:[rig.primary,rig.secondary];
    const canUse=c=>c&&!failed.has(c)&&left[c]+eps>=rig.electricalKw;
    const primaryReady=Boolean(canUse(rig.primary));
    for(const circuit of order){
      if(!canUse(circuit))continue;
      const after=search(index+1,{...left,[circuit]:left[circuit]-rig.electricalKw});
      if(after)return [{
        rigId:rig.virtual?null:rig.id,runtimeId:keyOf(rig.id),rack:rig.rack??null,
        primary:rig.primary,secondary:rig.secondary,circuit,source,kw:rig.kw,electricalKw:rig.electricalKw,
        primaryReady,reason:null,position:rig.position
      },...after];
    }
    deadEnd.add(key);
    return null;
  };
  const routes=search(0,remaining);
  return routes?{routes:routes.sort((a,b)=>a.position-b.position),lines}:{error:'circuit-cap',lines};
}

export function tenantPowerLoads(kw,mounts){
  const blocks=new Map();
  if(!finite(kw)||kw===0||!Array.isArray(mounts))return [];
  for(const m of mounts)if(m&&validKey(m.rack)&&finite(m.size,1,100))
    blocks.set(m.rack,(blocks.get(m.rack)??0)+m.size);
  const unitTotal=[...blocks.values()].reduce((n,nU)=>n+nU,0);
  let allocated=0;
  return Array.from(blocks,([rack,size],i)=>{
    const part=i===blocks.size-1?kw-allocated:kw*size/unitTotal;
    allocated+=part;
    return {rack,kw:part};
  });
}
function normalizeTasks(tasks){
  return tasks.filter(t=>validKey(t.id)&&Array.isArray(t.rigs)&&t.rigs.every(r=>finite(r.kw)&&validKey(keyOf(r.id)))).map((task,i)=>{
    const routed=Array.isArray(task.auxLoads)?task.auxLoads.filter(x=>x&&finite(x.kw)&&x.kw>0):[];
    const auxLoads=routed.length?routed:task.auxKw>0?[{rack:task.rack??task.rigs[0]?.rack??null,kw:ratedInput(task.auxKw)}]:[];
    const nominalKw=[...task.rigs,...auxLoads].reduce((n,r)=>n+r.kw,0);
    return {...task,seq:task.seq??i,auxLoads,nominalKw};
  });
}
function byPriority(config,order){
  const rank=c=>{const i=order.indexOf(c);return i<0?order.length:i;};
  return (a,b)=>(config.priorities[b.id]??0)-(config.priorities[a.id]??0)||rank(a.category)-rank(b.category)||a.seq-b.seq;
}

export function planPower(system,options={}){
  const config=electricalPower(system);
  const {tasks=[],installedKw=0,upsCapacityKWh=0,initialUpsKWh,gridAvailable=true,failedCircuits=[],order=dispatchDefault,
    step=.125,overheadKw=0,loadFactor=1,serviceOn=system?.power!==false}=options;
  const input=ratedInput(installedKw), sharedCap=Math.min(config.limits.shared??input,input);
  const upsCap=ratedInput(upsCapacityKWh), ups=clamp(config.upsKWh??initialUpsKWh??upsCap,0,upsCap);
  const selected=sourceProfile(config,sharedCap,{step,gridAvailable,serviceOn},ups);
  const failed=new Set(failedCircuits.filter(checkedCircuit));
  const overhead=Math.min(ratedInput(overheadKw),selected.capacity), factor=Math.max(1,ratedInput(loadFactor));
  const remaining=Object.fromEntries(powerCircuits.map(c=>[c,failed.has(c)?0:Math.min(config.limits[c]??input,input)]));
  const circuits=Object.fromEntries(powerCircuits.map(c=>[c,{failed:failed.has(c),limitKw:Math.min(config.limits[c]??input,input),drawKw:0}]));
  const jobs=normalizeTasks(tasks).sort(byPriority(config,order)), assignments=[], routes=[], zones=new Map();
  let totalKw=overhead;
  for(const task of jobs){
    const cost=task.nominalKw*factor;
    const planned=routeTask(task,config,remaining,failed,factor,selected.source);
    let reason=selected.reason;
    if(!reason&&['single-input','circuit-failed'].includes(planned.error))reason=planned.error;
    if(!reason&&totalKw+cost>selected.capacity+eps)reason=selected.capacity<sharedCap&&selected.source!=='grid'?
      selected.source==='ups'?'ups-cap':'generator-cap':'shared-cap';
    if(!reason&&planned.error)reason=planned.error;
    const chosen=reason?planned.lines.map(r=>({
      rigId:r.virtual?null:r.id,runtimeId:keyOf(r.id),rack:r.rack??null,primary:r.primary,secondary:r.secondary,
      circuit:null,source:'none',kw:r.kw,electricalKw:r.electricalKw,primaryReady:false,reason,position:r.position
    })).sort((a,b)=>a.position-b.position):planned.routes;
    const route={id:task.id,category:task.category,zone:task.zone,label:task.label??task.id,
      state:reason?'paused':'served',reason,kw:task.nominalKw,electricalKw:cost,routes:chosen};
    assignments.push(route);routes.push(...chosen);
    if(reason)continue;
    totalKw+=cost;
    for(const r of chosen){
      remaining[r.circuit]-=r.electricalKw;
      circuits[r.circuit].drawKw+=r.electricalKw;
    }
    const zone=zones.get(task.zone)??{zone:task.zone,kw:0,electricalKw:0,eligibleTaskIds:[],rigIds:[]};
    zone.kw+=task.nominalKw;zone.electricalKw+=cost;zone.eligibleTaskIds.push(task.id);
    zone.rigIds.push(...chosen.filter(r=>r.rigId!==null).map(r=>r.rigId));
    zones.set(task.zone,zone);
  }
  const span=Math.max(step,.0001);
  const rechargeKw=selected.source==='grid'?Math.max(0,Math.min(input*.1,(upsCap-ups)/span,selected.capacity-totalKw)):0;
  return {enabled:config.enabled,assignments,routes,zones:[...zones.values()],
    eligibleTaskIds:assignments.filter(a=>a.state==='served').map(a=>a.id),circuits,
    source:selected.source,sourceReason:selected.reason,sharedCap,capacityKw:selected.capacity,totalKw,facilityKw:overhead,
    rechargeKw,meterKw:totalKw+rechargeKw,upsKWh:ups,upsCapacityKWh:upsCap,serviceOn,gridAvailable,
    generator:selected.generator};
}

export function stepPower(system,plan,{step=.125,actualKw=plan.totalKw,actualChargeKw=plan.rechargeKw}={}){
  const saved=electricalPower(system);
  if(!saved.enabled||!finite(step,0,500))return {usedKWh:0,rechargeKWh:0,fuelLiters:0};
  const draw=clamp(ratedInput(actualKw),0,plan.totalKw);
  const charge=clamp(ratedInput(actualChargeKw),0,plan.rechargeKw);
  const usedKWh=plan.source==='ups'?draw*step:0;
  const rechargeKWh=plan.source==='grid'?charge*step:0;
  const fuelLiters=plan.source==='generator'?Math.min(saved.generator.fuelLiters,
    step*(generatorTerms.idleLitersPerHour+draw*generatorTerms.litersPerKWh)):0;
  const routes={};
  for(const r of plan.routes){
    if(r.rigId===null)continue;
    const previous=saved.routes[r.runtimeId];
    if(!r.circuit){
      if(previous)routes[r.runtimeId]={circuit:previous.circuit,readyHours:0};
      continue;
    }
    const readyHours=r.circuit===r.secondary&&r.primaryReady?
      Math.min(failbackHours,(previous?.circuit===r.circuit?previous.readyHours:0)+step):0;
    routes[r.runtimeId]={circuit:r.circuit,readyHours};
  }
  system.electricalPower={...saved,routes,upsKWh:clamp(plan.upsKWh-usedKWh+rechargeKWh,0,plan.upsCapacityKWh),
    outageHours:!plan.gridAvailable&&plan.serviceOn&&saved.generator.armed?saved.outageHours+step:0,
    generator:{...saved.generator,fuelLiters:Math.max(0,saved.generator.fuelLiters-fuelLiters)}};
  return {usedKWh,rechargeKWh,fuelLiters};
}

export function validateElectricalPower(system){
  const config=system.electricalPower;
  if(config===undefined)return true;
  if(!Array.isArray(system.units)||!config||typeof config.enabled!=='boolean'||!config.limits||
    !ratingKeys.every(key=>config.limits[key]===null||rating(config.limits[key]))||
    (config.upsKWh!==null&&!finite(config.upsKWh))||!finite(config.outageHours)||
    !config.generator||typeof config.generator.armed!=='boolean'||typeof config.generator.installed!=='boolean'||
    !finite(config.generator.fuelLiters,0,generatorTerms.tankLiters)||
    !config.generator.installed&&(config.generator.armed||config.generator.fuelLiters!==0))return false;
  const {racks,priorities,routes}=config;
  if(!racks||Array.isArray(racks)||!Object.entries(racks).every(([id,a])=>system.units.some(u=>u.kind==='rack'&&u.id===id)&&orderValid(a)))return false;
  if(!priorities||Array.isArray(priorities)||Object.keys(priorities).length>600||
    !Object.entries(priorities).every(([id,n])=>validKey(id)&&Number.isInteger(n)&&finite(n,-9,9)))return false;
  return Boolean(routes&&!Array.isArray(routes)&&Object.keys(routes).length<=700&&Object.entries(routes).every(([id,p])=>validKey(id)&&p&&
    checkedCircuit(p.circuit)&&finite(p.readyHours,0,failbackHours)));
}
