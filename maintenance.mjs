import {equipmentVariants} from './equipment-catalog.mjs';
export const maintenanceParts={
  fan:{name:'Вентилятор',price:38,hours:.75},
  psu:{name:'Блок питания',price:72,hours:1.0},
  drive:{name:'Накопитель',price:54,hours:.875}
};
const kinds=Object.keys(maintenanceParts);
const phases=['planned','warming','replacement','restart'];
const warmHours=.5, restartHours=.25;
const defaultCondition=()=>({fan:100,psu:100,drive:100});
const finite=(n,min=0,max=1e12)=>Number.isFinite(n)&&n>=min&&n<=max;

export function initMaintenance(g){
  g.maintenance??={parts:{fan:0,psu:0,drive:0},wear:{},jobs:[],history:[],failures:[]};
  g.maintenance.failures??=[];
  return g.maintenance;
}
export function maintenanceComponents(g,id){
  return g.maintenance?.wear?.[id]??defaultCondition();
}
function applicable(rig){
  return rig.kind==='asic'?['fan','psu']:kinds;
}
export function maintenanceCondition(g,id){
  const components=g.maintenance?.wear?.[id];
  if(!components)return 100;
  const rig=g.rigs.find(r=>r.id===id);
  if(!rig)return 100;
  return Math.min(...applicable(rig).map(k=>components[k]));
}
export function maintenanceEfficiency(g,id){
  const condition=maintenanceCondition(g,id);
  return condition<=0?0:condition<35?.70+.30*condition/35:1;
}
export function maintenanceLocked(g,id){
  return g.maintenance?.jobs.some(j=>j.sourceId===id||j.targetId===id&&!j.transferred)??false;
}
export function maintenanceScheduled(g,id){
  return g.maintenance?.jobs.find(j=>j.sourceId===id)??null;
}
export function maintenanceOffline(g,id){
  const job=maintenanceScheduled(g,id);
  return Boolean(job&&(job.phase==='replacement'||job.phase==='restart'))||maintenanceCondition(g,id)<=0;
}
export function maintenanceWarm(g,id){
  return g.maintenance?.jobs.some(j=>j.phase==='warming'&&j.targetId===id)??false;
}
function ownerFor(g,rig){
  if(rig.mode==='serve')return g.models.find(m=>m.phase==='live'&&m.ids.includes(rig.id))??null;
  if(rig.mode==='rent')return g.contracts.find(c=>c.key==='gpu'&&c.ids.includes(rig.id))??null;
  return null;
}
function ownerInfo(rig,owner){
  if(!owner)return {ownerId:null,ownerKind:rig.mode==='mine'?'mine':null,ownerLabel:rig.mode==='mine'?'Майнинг':null};
  if(rig.mode==='serve')return {ownerId:owner.id,ownerKind:'api',ownerLabel:'API · '+(owner.name??owner.key)};
  return {ownerId:owner.id??owner.offer?.id??null,ownerKind:'contract',ownerLabel:'Аренда GPU · '+(owner.offer?.client??'договор')};
}
function weakest(g,rig){
  const worn=maintenanceComponents(g,rig.id);
  return applicable(rig).reduce((pick,k)=>worn[k]<worn[pick]?k:pick,'fan');
}
function fitReason(hooks,source,target,owner){
  const sourceSpec=hooks.gear[source.kind], spareSpec=hooks.gear[target.kind];
  if(source.id===target.id||target.mode!=='idle'||target.tripped||!source.rack||!target.rack||
    source.room!==target.room||source.rack===target.rack||
    spareSpec.vram<sourceSpec.vram||spareSpec.compute+1e-8<sourceSpec.compute)
    return 'Нужен свободный совместимый GPU в другой стойке того же зала.';
  if(hooks.sameZone&&!hooks.sameZone(source,target))return 'Резервная стойка должна обслуживаться той же зоной.';
  const capacity=hooks.fits?.(source,target,owner);
  if(capacity===false)return 'Зоне не хватит питания или охлаждения после переноса.';
  return typeof capacity==='string'&&capacity?capacity:null;
}
export function maintenancePreview(g,args,hooks){
  const failed=error=>({error});
  const rig=g.rigs.find(r=>r.id===args.id);
  if(!rig)return failed('Видеокарта или ASIC не найдены.');
  if(maintenanceLocked(g,rig.id))return failed('Устройство уже зарезервировано обслуживанием.');
  if(rig.mode==='train')return failed('Сначала прерви обучение на этом устройстве.');
  const owner=ownerFor(g,rig);
  if(owner?.enterpriseId||owner?.specialId)return failed('Промышленный заказ нельзя перевести этой операцией.');
  if(['rent','serve'].includes(rig.mode)&&!owner)return failed('Не найден владелец нагрузки.');
  const kind=args.kind??weakest(g,rig);
  if(!applicable(rig).includes(kind))return failed('Эта деталь не подходит устройству.');
  const start=args.start??g.hour;
  if(!finite(start,g.hour-1e-6,g.hour+72))return failed('Выбери начало от текущего часа до трёх суток.');
  const hasTarget=args.targetId!=null&&args.targetId!==0;
  let target=null;
  if(hasTarget){
    target=g.rigs.find(r=>r.id===args.targetId);
    if(!['rent','serve'].includes(rig.mode)||!owner)return failed('Горячий перенос доступен для договора GPU и API.');
    if(!target||maintenanceLocked(g,target.id)||maintenanceOffline(g,target.id))return failed('Резервное устройство недоступно.');
    const reason=fitReason(hooks,rig,target,owner);
    if(reason)return failed(reason);
  }
  const part=maintenanceParts[kind];
  const elapsed=part.hours+restartHours+(target?warmHours:0);
  const downtime=target?0:part.hours+restartHours;
  return {error:null,kind,start,eta:start+elapsed,elapsed,downtime,parts:g.maintenance?.parts?.[kind]??0,
    sourceId:rig.id,targetId:target?.id??null,zone:rig.room,price:part.price,
    condition:maintenanceComponents(g,rig.id)[kind],...ownerInfo(rig,owner)};
}
export function dispatchMaintenance(g,action,args,hooks){
  const m=initMaintenance(g);
  if(action==='buyPart'){
    const kind=args.kind, part=maintenanceParts[kind];
    if(!Object.hasOwn(maintenanceParts,kind)||!part)return 'Эта запчасть не продаётся.';
    if(g.cash<part.price)return 'Не хватает денег.';
    if(m.parts[kind]>=64)return 'Склад этой запчасти заполнен.';
    hooks.cash(-part.price,'Запчасть: '+part.name);
    m.parts[kind]++;
    return null;
  }
  if(action==='scheduleMaintenance'){
    if(m.jobs.length>=80)return 'Слишком много назначенных работ.';
    const plan=maintenancePreview(g,args,hooks);
    if(plan.error)return plan.error;
    if(!plan.parts)return 'Сначала купи подходящую запчасть.';
    m.parts[plan.kind]--;
    m.jobs.push({sourceId:plan.sourceId,targetId:plan.targetId,kind:plan.kind,room:plan.zone,start:plan.start,
      phase:'planned',remaining:plan.elapsed,conditionBefore:plan.condition,partCost:plan.price,downtime:0,
      ownerId:plan.ownerId,ownerKind:plan.ownerKind,ownerLabel:plan.ownerLabel,transferred:false,payout:null,penalty:null});
    hooks.log('Обслуживание назначено: '+maintenanceParts[plan.kind].name+' · #'+plan.sourceId,0);
    return null;
  }
  if(action==='cancelMaintenance'){
    const plan=m.jobs.find(j=>j.sourceId===args.id&&j.phase==='planned');
    if(!plan)return 'Можно отменить только ещё не начатое обслуживание.';
    m.jobs=m.jobs.filter(j=>j!==plan);
    m.parts[plan.kind]++;
    hooks.log('Обслуживание отменено · #'+plan.sourceId,0);
    return null;
  }
  return 'Неизвестная операция обслуживания.';
}
function wearRates(rig,working){
  const stress=(Math.max(0,rig.temp-57)/26)**2;
  const io=rig.mode==='train'?1.7:rig.mode==='serve'?1.2:.36;
  const factor=equipmentVariants[rig.kind]?.maintenanceFactor??1;
  return {fan:factor*(.13*working+.085*stress),psu:factor*(.10*working+.037*stress),drive:factor*(.09*io*working+.015*stress)};
}
export function maintenanceRisk(g,rig,kind){
  const condition=maintenanceComponents(g,rig.id)[kind];
  if(condition<=0)return 'Деталь отказала.';
  if(rig.mode==='idle'||rig.tripped||maintenanceOffline(g,rig.id))return 'Под нагрузкой износ возобновится; для простоя нет прогноза.';
  const estimate=condition/wearRates(rig,maintenanceEfficiency(g,rig.id))[kind];
  if(estimate>=48)return 'При текущей нагрузке отказ не ожидается в ближайшие двое игровых суток.';
  if(estimate<1)return 'При текущей нагрузке есть риск отказа в течение ближайшего игрового часа.';
  const from=Math.max(1,Math.floor(estimate*.6)), to=Math.max(from+1,Math.ceil(estimate*1.6));
  return 'При текущей нагрузке окно риска около '+from+'–'+to+' игровых ч; нагрев может его сократить.';
}
function applyWear(g,m,step,efficiency,hooks){
  for(const rig of g.rigs){
    const working=efficiency.get(rig.id)??0;
    if(rig.mode==='idle'||working<=0)continue;
    const c=m.wear[rig.id]??=defaultCondition();
    const oldMinimum=Math.min(...applicable(rig).map(k=>c[k]));
    const rates=wearRates(rig,working);
    for(const kind of applicable(rig))c[kind]=Math.max(0,c[kind]-step*rates[kind]);
    if(oldMinimum>0&&applicable(rig).some(k=>c[k]<=0)&&!m.failures.some(f=>f.id===rig.id&&f.ended===null)){
      const failed=applicable(rig).find(k=>c[k]<=0);
      m.failures.unshift({id:rig.id,room:rig.room,kind:failed,started:g.hour,ended:null,downtime:0,serviceDown:0,
        ...ownerInfo(rig,ownerFor(g,rig)),payout:null,penalty:null});
      trimFailures(m);
      hooks.log('Внеплановый отказ: '+maintenanceParts[failed].name+' · #'+rig.id,0);
    }
  }
}
function trimFailures(m){
  if(m.failures.length<=96)return;
  for(let i=m.failures.length-1;i>=0&&m.failures.length>96;i--){
    if(m.failures[i].ended!==null)m.failures.splice(i,1);
  }
}
function trackFailureTime(g,m,rigsById,step,efficiency){
  for(const failure of m.failures){
    if(failure.ended!==null)continue;
    const rig=rigsById.get(failure.id), owner=rig?ownerInfo(rig,ownerFor(g,rig)):null;
    const hours=Math.min(step,Math.max(0,g.hour-failure.started));
    failure.downtime+=hours;
    if(owner&&failure.ownerKind&&owner.ownerKind===failure.ownerKind&&owner.ownerId===failure.ownerId&&
      (efficiency.get(failure.id)??0)<=1e-8)failure.serviceDown+=hours;
  }
}
function closeRestoredFailures(g,m,rigsById,hooks){
  for(const failure of m.failures){
    if(failure.ended!==null)continue;
    const rig=rigsById.get(failure.id);
    if(rig&&maintenanceOffline(g,rig.id))continue;
    failure.ended=g.hour;
    hooks.log((rig?'Отказ устранён':'Выведено из эксплуатации')+' · #'+failure.id+' · простой '+failure.downtime.toFixed(2)+' ч',0);
  }
  trimFailures(m);
}
function beginReplacement(plan,source,hooks){
  plan.phase='replacement';
  plan.remaining=maintenanceParts[plan.kind].hours;
  hooks.log('Замена детали · #'+source.id,0);
}
function advancePlan(g,m,plan,source,elapsed,from,efficiency,hooks){
  while(elapsed>1e-8){
    if(plan.phase==='planned'){
      const ready=plan.start-from;
      if(ready>=elapsed-1e-8)return false;
      const wait=Math.max(0,ready);
      elapsed-=wait;
      from+=wait;
      if(plan.targetId!=null){
        plan.phase='warming';plan.remaining=warmHours;
        hooks.log('Подготовка резерва · #'+plan.targetId,0);
      }else beginReplacement(plan,source,hooks);
    }
    const duration=Math.min(elapsed,plan.remaining);
    if(plan.phase==='warming'&&(efficiency.get(source.id)??0)<=1e-8&&plan.ownerKind)plan.downtime+=duration;
    if((plan.phase==='replacement'||plan.phase==='restart')&&!plan.transferred&&plan.ownerKind)plan.downtime+=duration;
    plan.remaining-=duration;
    elapsed-=duration;
    from+=duration;
    if(plan.remaining>1e-8)return false;
    if(plan.phase==='warming'){
      const owner=ownerFor(g,source), target=g.rigs.find(r=>r.id===plan.targetId);
      if(owner&&(!target||maintenanceOffline(g,target.id)||hooks.available?.(target)===false||fitReason(hooks,source,target,owner))){
        const retry=warmHours;
        plan.remaining=retry;
        plan.warmDelay=(plan.warmDelay??0)+retry;
        if(plan.warmDelay<4)return false;
        plan.phase='planned';plan.start=from+1;plan.remaining=maintenanceParts[plan.kind].hours+restartHours+warmHours;
        plan.warmDelay=0;
        hooks.log('Перенос отложен: резерв недоступен · #'+source.id,0);
        return false;
      }
      if(owner&&target){
        owner.ids=owner.ids.map(id=>id===source.id?target.id:id);
        target.mode=source.mode;
        source.mode='idle';
        plan.transferred=true;
        hooks.log('Нагрузка перенесена: #'+source.id+' → #'+target.id,0);
      }
      beginReplacement(plan,source,hooks);
    }else if(plan.phase==='replacement'){
      const c=m.wear[source.id]??=defaultCondition();
      c[plan.kind]=100;
      plan.phase='restart';plan.remaining=restartHours;
      hooks.log('Проверка после замены · #'+source.id,0);
    }else{
      m.history.unshift({...plan,phase:'done',remaining:0,finished:from,
        conditionAfter:maintenanceComponents(g,source.id)[plan.kind]});
      if(m.history.length>36)m.history.length=36;
      hooks.log('Обслуживание завершено · #'+source.id+' · простой '+plan.downtime.toFixed(2)+' ч',0);
      return true;
    }
  }
  return false;
}
export function stepMaintenance(g,step,efficiency,hooks){
  if(!finite(step,1e-9,500))return;
  const m=initMaintenance(g);
  const rigsById=new Map(g.rigs.map(r=>[r.id,r]));
  applyWear(g,m,step,efficiency,hooks);
  trackFailureTime(g,m,rigsById,step,efficiency);
  if(g.maintenance.jobs.length){
    m.jobs=m.jobs.filter(plan=>{
      const source=rigsById.get(plan.sourceId);
      if(!source){
        m.parts[plan.kind]++;
        hooks.log('Обслуживание отменено: устройство отсутствует.',0);
        return false;
      }
      return !advancePlan(g,m,plan,source,step,g.hour-step,efficiency,hooks);
    });
  }
  closeRestoredFailures(g,m,rigsById,hooks);
  for(const id of Object.keys(m.wear))if(!rigsById.has(Number(id)))delete m.wear[id];
}
export function recordMaintenanceSettlement(g,ownerId,{payout,penalty}){
  if(!g.maintenance||ownerId==null||!finite(payout)||!finite(penalty))return;
  for(const plan of [...g.maintenance.jobs,...g.maintenance.history,...(g.maintenance.failures??[])]){
    if(plan.ownerKind==='contract'&&plan.ownerId===ownerId){plan.payout=payout;plan.penalty=penalty;}
  }
}
export function validateMaintenance(g){
  const m=g.maintenance;
  if(m===undefined)return true;
  if(!m||typeof m!=='object'||!m.parts||!m.wear||!Array.isArray(m.jobs)||m.jobs.length>80||
    !Array.isArray(m.history)||m.history.length>36||
    (m.failures!==undefined&&(!Array.isArray(m.failures)||m.failures.length>480||m.failures.some(f=>!f||
      !Number.isSafeInteger(f.id)||f.id<1||!Number.isSafeInteger(f.room)||f.room<0||f.room>=(g.rooms??20)||
      !Object.hasOwn(maintenanceParts,f.kind)||!finite(f.started)||!(f.ended===null||finite(f.ended,f.started))||
      !finite(f.downtime)||!finite(f.serviceDown,0,f.downtime+1e-8)||
      ![null,'mine','api','contract'].includes(f.ownerKind)||(f.ownerId!==null&&typeof f.ownerId!=='string'&&typeof f.ownerId!=='number')||
      (f.ownerLabel!==null&&(typeof f.ownerLabel!=='string'||f.ownerLabel.length>180))||
      !(f.payout===null||finite(f.payout))||!(f.penalty===null||finite(f.penalty)))))||
    !kinds.every(k=>Number.isSafeInteger(m.parts[k])&&finite(m.parts[k],0,64)))return false;
  const ids=new Map(g.rigs.map(r=>[r.id,r]));
  if(Object.entries(m.wear).some(([id,components])=>!Number.isSafeInteger(Number(id))||Number(id)<1||
    !components||!kinds.every(k=>finite(components[k],0,100))))return false;
  const validPlan=(p,done=false)=>p&&Number.isSafeInteger(p.sourceId)&&p.sourceId>=1&&
    (p.targetId===null||Number.isSafeInteger(p.targetId)&&p.targetId>=1&&p.targetId!==p.sourceId)&&
    Object.hasOwn(maintenanceParts,p.kind)&&Number.isSafeInteger(p.room)&&p.room>=0&&p.room<(g.rooms??20)&&
    finite(p.start)&&finite(p.remaining,0,10)&&finite(p.downtime,0,1e7)&&finite(p.conditionBefore,0,100)&&
    finite(p.partCost)&&typeof p.transferred==='boolean'&&
    [null,'mine','api','contract'].includes(p.ownerKind)&&(p.ownerId===null||typeof p.ownerId==='number'||typeof p.ownerId==='string'&&p.ownerId.length<140)&&
    (p.ownerLabel===null||typeof p.ownerLabel==='string'&&p.ownerLabel.length<=180)&&
    (p.payout===null||finite(p.payout))&&(p.penalty===null||finite(p.penalty))&&
    (p.warmDelay===undefined||finite(p.warmDelay,0,4))&&
    (done?p.phase==='done'&&finite(p.finished)&&finite(p.conditionAfter,0,100):phases.includes(p.phase));
  if(!m.history.every(p=>validPlan(p,true)))return false;
  const locked=new Set();
  for(const plan of m.jobs){
    if(!validPlan(plan)||!ids.has(plan.sourceId)||ids.get(plan.sourceId).room!==plan.room||locked.has(plan.sourceId))return false;
    locked.add(plan.sourceId);
    if(plan.targetId!=null&&!plan.transferred){
      const target=ids.get(plan.targetId);
      if(!target||target.room!==plan.room||target.mode!=='idle'||locked.has(target.id))return false;
      locked.add(target.id);
    }
  }
  return true;
}
