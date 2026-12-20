const goals=Object.freeze({
  garage:['Гараж открыт','Продай первую добычу и открой гараж.'],
  stableRack:['Стойка держит нагрузку','Два игровых часа подряд под нагрузкой без перегрева, троттлинга или простоя.'],
  settlement:['Первый расчёт','Доведи договор до выплаты. Подписание не считается.'],
  incident:['Пережили инцидент','Сохрани работающего клиента на всём реальном инциденте и заверши его договор без штрафа.'],
  enterprise:['Два зала приняты','Успешно закрой программу после пилота и эксплуатации обоих залов.']
});
const keys=Object.keys(goals);
const tolerance=1e-8;
const types=['grid','cool','net'];
const empty=()=>({enabled:true,done:{},steady:null,clients:{},checks:{},pending:[],unlockHour:null});
const clientKey=id=>typeof id==='string'&&/^(gpu|room|colo):[0-3]$/.test(id);
const reference=(id,max=160)=>typeof id==='string'&&id.length>0&&id.length<=max&&/^[a-z0-9:-]+$/.test(id);
const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9;
const valid=(n,min=0,max=1e12)=>Number.isFinite(n)&&n>=min&&n<=max;
const state=g=>g.campaign??=empty();
const record=(g,key)=>{g.campaign.done[key]??=g.hour;};
const garageProof=g=>g.marks.sold&&(!g.systems[0]?.site||g.systems.some(s=>s.site==='garage'));

export function clientReputation(g,id){
  const row=clientKey(id)?g.campaign?.clients?.[id]:null;
  return {id,trust:row?.trust??0,bonusPct:(row?.trust??0)*4,clean:row?.clean??0,
    breached:row?.breached??0,cancelled:row?.cancelled??0};
}
export function campaignStatus(g){
  const p=g.campaign??empty();
  const milestones=keys.map(id=>({id,title:goals[id][0],description:goals[id][1],done:Object.hasOwn(p.done,id),
    hour:p.done[id]??null,progress:Object.hasOwn(p.done,id)?1:id==='stableRack'?(p.steady?.hours??0)/2:0}));
  return {enabled:p.enabled!==false,milestones,unlocked:p.unlockHour!==null,unlockHour:p.unlockHour,
    next:milestones.find(row=>!row.done)?.id??null,
    clients:Object.keys(p.clients).map(id=>({...clientReputation(g,id),name:p.clients[id].name}))};
}
export function setCampaignVisibility(g,on){
  if(typeof on!=='boolean')return 'Выбери, показывать ли кампанию.';
  state(g).enabled=on;
  return null;
}
export function campaignUnlocked(g){return g.campaign?.unlockHour!=null;}

function maybeUnlock(g){
  const p=g.campaign;
  if(p.unlockHour===null&&keys.every(id=>Object.hasOwn(p.done,id)))p.unlockHour=g.hour;
}
function stableProof(g,step,stable){
  const p=g.campaign;
  if(Object.hasOwn(p.done,'stableRack'))return;
  const rackOk=r=>Number.isSafeInteger(r?.room)&&r.room>=0&&reference(r.id,48)&&
    g.systems[r.room]?.units?.some(u=>u.kind==='rack'&&u.id===r.id);
  const same=stable.find(r=>rackOk(r)&&r.room===p.steady?.room&&r.id===p.steady?.id);
  const selected=same??stable.find(rackOk);
  if(!selected){p.steady=null;return;}
  p.steady={room:selected.room,id:selected.id,hours:Math.min(2,(same?p.steady.hours:0)+step)};
  if(p.steady.hours>=2-tolerance)record(g,'stableRack');
}
function trackIncidents(g,step,events){
  const p=g.campaign;
  if(Object.hasOwn(p.done,'incident'))return;
  for(const event of events){
    const {room,type,start,length}=event;
    if(!Number.isSafeInteger(room)||room<0||!Array.isArray(g.systems[room]?.units)||!types.includes(type)||
      !valid(start)||!valid(length,.125,12))continue;
    const end=start+length, lo=Math.max(start,g.hour-step), hi=Math.min(end,g.hour);
    if(hi-lo<tolerance)continue;
    const id=type+':'+start;
    const offered=Array.from(new Set(event.healthyIds??[])).filter(id=>reference(id)).slice(0,70);
    let watch=p.checks[room];
    if(watch?.id!==id){
      watch={id,start,end,through:lo,ids:lo>start+tolerance?[]:offered};
      p.checks[room]=watch;
    }
    if(Math.abs(watch.through-lo)>tolerance)watch.ids=[];
    watch.ids=watch.ids.filter(id=>offered.includes(id));watch.through=hi;
    if(hi>=end-tolerance){
      for(const id of watch.ids)if(!p.pending.includes(id))p.pending.push(id);
      p.pending=p.pending.slice(-100);
    }
  }
  for(const [room,watch] of Object.entries(p.checks))if(g.hour>=watch.end-tolerance)delete p.checks[room];
}
export function observeCampaign(g,step=0,{stable=[],incidents=[]}={}){
  state(g);
  if(garageProof(g))record(g,'garage');
  if(g.operations?.rental?.income>0)record(g,'settlement');
  if(g.enterprise?.some(e=>e.phase==='complete'))record(g,'enterprise');
  if(step>0){stableProof(g,step,stable);trackIncidents(g,step,incidents);}
  maybeUnlock(g);
}
export function recordCampaignSettlement(g,{occurrence,clientId,client,paid,penalty,cancelled=false}){
  const p=state(g);
  if(paid>0&&!cancelled)record(g,'settlement');
  const index=p.pending.indexOf(occurrence);
  if(index>=0){
    p.pending.splice(index,1);
    if(paid>0&&penalty===0&&!cancelled)record(g,'incident');
  }
  if(clientKey(clientId)){
    const row=p.clients[clientId]??{name:String(client??clientId).slice(0,80),trust:0,clean:0,breached:0,cancelled:0};
    if(cancelled){row.cancelled++;row.trust=Math.max(0,row.trust-1);}
    else if(penalty>0){row.breached++;row.trust=Math.max(0,row.trust-2);}
    else if(paid>0){row.clean++;row.trust=Math.min(3,row.trust+1);}
    p.clients[clientId]=row;
  }
  maybeUnlock(g);
}
export function validateCampaign(g,number=valid){
  if(g.campaign===undefined)return true;
  const p=g.campaign;
  if(!p||typeof p.enabled!=='boolean'||!p.done||Array.isArray(p.done)||!p.clients||Array.isArray(p.clients)||!p.checks||Array.isArray(p.checks)||
    !Array.isArray(p.pending)||p.pending.length>100||new Set(p.pending).size!==p.pending.length||
    p.pending.some(id=>!reference(id)))return false;
  const entries=Object.entries(p.done);
  if(entries.some(([key,hour])=>!keys.includes(key)||!number(hour,0,g.hour)))return false;
  if(p.unlockHour!==null&&
    (entries.length!==keys.length||!number(p.unlockHour,Math.max(...Object.values(p.done)),g.hour)))return false;
  if(p.steady!==null&&(!p.steady||!Number.isSafeInteger(p.steady.room)||!Array.isArray(g.systems[p.steady.room]?.units)||
    !reference(p.steady.id,48)||!number(p.steady.hours,0,2)))return false;
  if(Object.entries(p.clients).some(([id,row])=>!clientKey(id)||!row||typeof row.name!=='string'||row.name.length>80||
    !Number.isInteger(row.trust)||!number(row.trust,0,3)||!['clean','breached','cancelled'].every(key=>count(row[key]))))return false;
  return Object.entries(p.checks).every(([room,watch])=>Number.isInteger(+room)&&Array.isArray(g.systems[+room]?.units)&&
    watch&&typeof watch.id==='string'&&types.some(t=>watch.id===t+':'+watch.start)&&number(watch.start,0,g.hour)&&
    number(watch.end,watch.start+.125,watch.start+12)&&number(watch.through,watch.start,Math.min(watch.end,g.hour))&&
    Array.isArray(watch.ids)&&watch.ids.length<=70&&watch.ids.every(id=>reference(id)));
}
