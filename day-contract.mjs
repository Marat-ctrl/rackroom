const hours=24, shift=16, failureAt=8, failureHours=2, epsilon=1e-8;
export const dayContractTerms=Object.freeze({
  realtime:Object.freeze({name:'Прямой эфир',pay:330,maxPenalty:120,sla:.97,peak:180,regular:45,peakStart:6,peakEnd:12,queue:false}),
  flexible:Object.freeze({name:'Запланированные ответы',pay:255,maxPenalty:92,sla:.94,peak:107,regular:55,peakStart:4,peakEnd:12,queue:true})
});
const own=(o,k)=>Object.hasOwn(o,k);
const finite=(n,min=0,max=1e9)=>Number.isFinite(n)&&n>=min&&n<=max;
const safeId=id=>Number.isSafeInteger(id)&&id>0;
const clamp=n=>finite(n,0,1e9)?Math.min(1,n):0;
const round=n=>Math.round(n*100)/100;
const draw=gear=>gear?.apiKw??gear?.kw??0;
const night=c=>c.started+shift;
export const dayContractSchedule=c=>({dayHours:shift,totalHours:hours,faultAt:(c?.started??0)+failureAt,faultHours:failureHours});
export function dayContractBusy(g,id){
  const c=g.dayContract;return c?.phase==='running'&&g.hour<night(c)-epsilon&&c.ids.includes(Number(id));
}
export function dayContractMode(g,id,hour=g.hour){
  const c=g.dayContract;
  return c?.phase==='running'&&hour<=night(c)+epsilon&&c.ids.includes(id)?'api':null;
}
export function dayContractIncident(g,room,hour=g.hour){
  const c=g.dayContract;
  if(c?.phase!=='running'||c.room!==room||hour>=c.started+failureAt+failureHours-epsilon)return null;
  return {type:'net',start:c.started+failureAt,length:failureHours,contract:true};
}
export function dayContractDemand(plan,hour){
  const terms=dayContractTerms[plan];
  if(!terms||hour<0||hour>=shift)return 0;
  return hour>=terms.peakStart&&hour<terms.peakEnd?terms.peak:terms.regular;
}
export function dayContractPreview(g,{plan,ids=[]}={},hooks={}){
  const {gear=()=>null,eligible=r=>r.mode==='idle',check}=hooks;
  const fail=error=>({error,rigs:[]});
  if(g.scenario||g.challenge||!Array.isArray(g.systems[g.room]?.units))return fail('Контракт доступен в обычном машинном зале.');
  if(g.dayContract?.phase==='running')return fail('Контракт уже исполняется.');
  if(typeof plan!=='string'||!own(dayContractTerms,plan))return fail('Выбери расписание.');
  if(!Array.isArray(ids)||ids.length===0||ids.length>12||ids.some(id=>!safeId(id))||ids.length!==new Set(ids).size)
    return fail('Выбери от 1 до 12 разных свободных GPU.');
  const rigs=ids.map(id=>g.rigs.find(r=>r.id===id&&r.room===g.room));
  if(rigs.some(r=>!r||r.mode!=='idle'||!eligible(r)||!(gear(r)?.vram>=8)||!(gear(r)?.compute>0)))
    return fail('Нужны свободные GPU текущего зала с 8 ГБ VRAM и без работ.');
  const problem=check?.(rigs);
  return problem?fail(problem):{error:null,rigs};
}
export function dayContractAction(g,action,args,hooks){
  if(action==='dayContractCancel'){
    const c=g.dayContract;
    if(c?.phase!=='running')return 'Нет действующего контракта.';
    if(!args.proceed)return 'Подтверди отмену: будет списан максимальный штраф.';
    c.dropped+=c.queue;c.queue=0;c.phase='cancelled';c.closed=g.hour;
    c.penalty=dayContractTerms[c.plan].maxPenalty;
    hooks.cash(-c.penalty,'Штраф: сутки API');
    return null;
  }
  if(action!=='dayContractSign')return 'Неизвестная команда контракта.';
  const preview=dayContractPreview(g,args,hooks);
  if(preview.error)return preview.error;
  g.dayContract={plan:args.plan,started:g.hour,room:g.room,ids:preview.rigs.map(r=>r.id),phase:'running',closed:null,
    requested:0,served:0,queue:0,maxQueue:0,dropped:0,down:0,energy:0,energyCost:0,payout:0,penalty:0};
  hooks.log?.('Принят контракт: сутки API',0);
  return null;
}
export function dayContractWorkloads(g,room,describeRig){
  const c=g.dayContract;if(c?.phase!=='running'||c.room!==room)return [];
  return g.rigs.filter(r=>dayContractMode(g,r.id)).map(r=>{
    const stats=describeRig(r);
    return {...stats,id:'day:'+r.id,category:'api',label:'Сутки API · '+stats.label,requiresNetwork:false};
  });
}
export function stepDayContract(g,step,hooks){
  const c=g.dayContract;if(c?.phase!=='running')return;
  const {efficiency,zones,zone,gear,grid=()=>true,tariff=0,cash,energyFor}=hooks;
  const terms=dayContractTerms[c.plan], end=g.hour-c.started;
  const endDay=night(c), before=g.hour-step;
  let left=Math.max(0,Math.min(endDay,g.hour)-Math.max(before,c.started));
  const rows=zones(c.room);
  if(left>epsilon){
    const servedByZone=new Map();
    for(const id of c.ids){
      const rig=g.rigs.find(r=>r.id===id&&r.room===c.room);
      if(!rig)continue;
      const key=zone(rig), circuit=rows.find(z=>z.zone===key), spec=gear(rig);
      const active=clamp(efficiency.get(id));
      if(!circuit?.online||!spec||!active)continue;
      const previous=servedByZone.get(key)??0;
      servedByZone.set(key,previous+spec.compute*(spec.apiFactor??1)*32*active);
      const kwh=(energyFor?.(id)??draw(spec))*left;
      c.energy+=kwh;
      if(grid(c.room))c.energyCost+=kwh*tariff;
    }
    const supply=[...servedByZone].reduce((n,[key,rate])=>{
      const circuit=rows.find(z=>z.zone===key);
      const available=circuit?.network?(circuit.netAvailable??0):0;
      return n+Math.min(rate,Math.max(0,available-(circuit.reservedNet??0))*55);
    },0);
    let at=Math.max(0,before-c.started);
    while(left>epsilon){
      const until=Math.floor(at+epsilon)+1;
      const time=Math.min(left,until-at);
      const demand=dayContractDemand(c.plan,at+epsilon)*time;
      c.requested+=demand;
      const total=demand+c.queue;
      const served=Math.min(total,time*supply);
      c.served+=served;
      if(terms.queue)c.queue=total-served;
      else c.dropped+=total-served;
      c.maxQueue=Math.max(c.maxQueue,c.queue);
      if(demand>epsilon&&supply<=epsilon)c.down+=time;
      at+=time;left-=time;
    }
  }
  if(end>=shift-epsilon&&c.queue){c.dropped+=c.queue;c.queue=0;}
  if(end<hours-epsilon)return;
  const ratio=c.requested>0?c.served/c.requested:0;
  c.phase=ratio>=terms.sla-epsilon?'won':'failed';
  c.closed=c.started+hours;c.payout=terms.pay;
  c.penalty=c.phase==='won'?0:Math.min(terms.maxPenalty,round(terms.maxPenalty*(1-ratio)/Math.max(.01,1-terms.sla)));
  cash(c.payout,'Аренда: сутки API');
  if(c.penalty>0)cash(-c.penalty,'Штраф: сутки API');
}
export function validateDayContract(g){
  const c=g.dayContract;
  if(c===undefined)return true;
  if(!c||typeof c!=='object'||Array.isArray(c)||g.scenario||g.challenge||
    !own(dayContractTerms,c.plan)||!['running','won','failed','cancelled'].includes(c.phase)||
    !Number.isInteger(c.room)||!Array.isArray(g.systems[c.room]?.units)||!finite(c.started,0,g.hour)||
    !Array.isArray(c.ids)||!c.ids.length||c.ids.length>12||new Set(c.ids).size!==c.ids.length||c.ids.some(id=>!safeId(id))||
    ['requested','served','queue','maxQueue','dropped','down','energy','energyCost','payout','penalty'].some(k=>!finite(c[k]))||
    Math.abs(c.requested-c.served-c.queue-c.dropped)>1e-6||c.maxQueue+epsilon<c.queue||c.down>shift+epsilon)return false;
  const terms=dayContractTerms[c.plan];
  if(c.phase==='running'){
    if(c.closed!==null||g.hour-c.started>=hours-epsilon||c.payout||c.penalty)return false;
    if(g.hour<night(c)-epsilon&&c.ids.some(id=>!g.rigs.some(r=>r.id===id&&r.room===c.room&&r.mode==='idle')))return false;
  }else if(!finite(c.closed,c.started,Math.min(c.started+hours,g.hour)+epsilon)||c.queue!==0||
    c.payout!==(c.phase==='cancelled'?0:terms.pay)||c.penalty>terms.maxPenalty)return false;
  return true;
}
