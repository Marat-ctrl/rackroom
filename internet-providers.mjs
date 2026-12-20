const day=24;
const providers=[
  {id:'loop',name:'Контур',description:'Быстрое подключение для комнаты и небольшой фермы.',plans:[
    ['loop-300','Дом',.3,1.8,2,0],['loop-1','Ферма',1,5,3,.50]]},
  {id:'line',name:'Линия',description:'Симметричный канал для первых серверов.',plans:[
    ['line-2','Симметрия',2,13,4,.65],['line-4','Офис',4,24,5,.80]]},
  {id:'metronome',name:'Метроном',description:'Каналы для нескольких сетевых шкафов в зале.',plans:[
    ['metro-8','Зал',8,44,7,1],['metro-16','Магистраль',16,78,10,1]]}
];
export const networkProviders=Object.freeze(providers.map(p=>Object.freeze({...p,plans:Object.freeze(p.plans.map(
  ([id,name,gbps,price,delay,backup])=>Object.freeze({id,name,isp:p.name,gbps,price,delay,backup})))})));
export const providerPlans=Object.freeze(Object.fromEntries(networkProviders.flatMap(p=>p.plans.map(plan=>[plan.id,plan]))));
const getPlan=id=>typeof id==='string'&&Object.hasOwn(providerPlans,id)?providerPlans[id]:null;
const inRange=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
export function providerStatus(g,room=g.room){
  const state=g.systems[room]?.provider;
  const active=getPlan(state?.active), pending=getPlan(state?.pending?.id);
  return {active,pending,activatesAt:state?.pending?.at??null,paysAt:state?.nextBill??null,
    suspended:state?.suspended===true,limit:active?(state.suspended?0:active.gbps):null};
}

export function changeProvider(g,action,args={}){
  const site=g.systems[g.room];
  if(!site||g.scenario||g.challenge)return 'Провайдеры доступны в основной игре.';
  const state=site.provider??{active:null,nextBill:null,pending:null,suspended:false};
  if(action==='providerOrder'){
    const plan=getPlan(args.plan);
    if(!plan)return 'Выбери тариф из списка.';
    if(state.pending)return 'Подключение уже заказано. Сначала отмени его.';
    if(state.active===plan.id&&!state.suspended)return 'Этот тариф уже действует.';
    if(g.cash<plan.price)return 'В кассе не хватает денег на первые 24 часа.';
    state.pending={id:plan.id,at:g.hour+plan.delay};
    site.provider=state;return null;
  }
  if(action==='providerCancel'){
    if(!state.pending)return 'Нет заявки на подключение.';
    state.pending=null;
    if(!state.active)delete site.provider;
    return null;
  }
  if(action==='providerDisconnect'){
    if(!site.provider)return 'На площадке уже базовый канал.';
    delete site.provider;return null;
  }
  return 'Неизвестная команда провайдера.';
}
export function stepProviders(g,{pay,note}){
  for(const [index,site] of g.systems.entries()){
    const state=site.provider;if(!state)continue;
    const label=plan=>'Интернет: '+plan.isp+' / '+plan.name+' · площадка '+(index+1);
    if(state.pending&&state.pending.at<=g.hour){
      const plan=getPlan(state.pending.id);
      if(g.cash>=plan.price){
        pay(plan.price,label(plan));
        state.active=plan.id;state.nextBill=g.hour+day;state.suspended=false;
      }else note('Не подключён тариф '+plan.name+': не хватает денег в кассе');
      state.pending=null;
      if(!state.active){delete site.provider;continue;}
    }
    const plan=getPlan(state.active);
    if(plan&&!state.suspended&&state.nextBill<=g.hour){
      if(g.cash>=plan.price){pay(plan.price,label(plan));state.nextBill+=day;}
      else {state.suspended=true;state.nextBill=null;note('Тариф '+plan.name+' приостановлен: не оплачены следующие 24 ч');}
    }
  }
}

export function validateProviders(g){
  return g.systems.every(site=>{
    const p=site.provider;
    if(p===undefined)return true;
    if(g.scenario||g.challenge||!p||typeof p!=='object'||Array.isArray(p)||typeof p.suspended!=='boolean')return false;
    if(p.active===null){
      if(!p.pending||p.suspended||p.nextBill!==null)return false;
    }else if(!getPlan(p.active)||(p.suspended?p.nextBill!==null:!inRange(p.nextBill,g.hour-1e-8,g.hour+day+1e-8)))return false;
    if(p.pending!==null){
      if(!p.pending||!getPlan(p.pending.id)||!inRange(p.pending.at,g.hour-1e-8,g.hour+getPlan(p.pending.id).delay+1e-8))return false;
    }
    return true;
  });
}

// Share one WAN ceiling between all physically installed site zones. Existing reservations
// are served first, then free capacity follows the established zone order.
export function capProviderZones(zones,limit){
  if(limit===null||zones.reduce((s,z)=>s+z.net,0)<=limit)return zones;
  let left=limit;
  const taken=zones.map(z=>{
    const current=Math.min(z.net,z.reservedNet,left);
    left-=current;return current;
  });
  return zones.map((zone,i)=>{
    const more=Math.min(zone.net-taken[i],left);
    left-=more;
    return {...zone,net:Math.max(0,taken[i]+more)};
  });
}
