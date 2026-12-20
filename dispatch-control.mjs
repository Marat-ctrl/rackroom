export const dispatchCategories=Object.freeze(['project','rental','api','training','mining']);
export const criticalDispatchOrder=dispatchCategories;
const modes=['off','manual','critical'];
const restorationHours=.75, eps=1e-8;
const categoryAllowed=c=>dispatchCategories.includes(c);
const orderAllowed=order=>Array.isArray(order)&&order.length===dispatchCategories.length&&new Set(order).size===order.length&&order.every(categoryAllowed);
const capsDefault=()=>Object.fromEntries(dispatchCategories.map(c=>[c,100]));
const baseline=()=>({mode:'off',order:[...dispatchCategories],caps:capsDefault(),waiting:{}});
const reasonCodes=['grid-off','power','cooling','network','cap','stabilizing','thermal-trip','maintenance'];
const incidentTypes=['grid','cool','net'];
const safeId=(id,limit=140)=>typeof id==='string'&&id.length>0&&id.length<=limit&&/^[a-z0-9:-]+$/.test(id);
const valid=(n,min=0,max=1e12)=>Number.isFinite(n)&&n>=min&&n<=max;

export function dispatchConfig(system){
  const setting=system.dispatchControl??baseline();
  return {...setting,order:setting.mode==='critical'?criticalDispatchOrder:setting.order};
}

export function changeDispatch(system,action,args={}){
  if(!Array.isArray(system?.units))return 'Диспетчеризация доступна в машинном зале.';
  const stored=system.dispatchControl??baseline();
  let next;
  if(action==='setDispatchMode'){
    if(!modes.includes(args.mode))return 'Выбери режим диспетчеризации.';
    next={...stored,mode:args.mode,...(args.mode==='off'?{waiting:{}}:{})};
  }else if(action==='setDispatchOrder'){
    if(!orderAllowed(args.order))return 'Перечисли все пять приоритетов без повторов.';
    next={...stored,order:[...args.order]};
  }else if(action==='setDispatchCap'){
    if(!categoryAllowed(args.category)||!Number.isInteger(args.percent)||!valid(args.percent,0,100))return 'Лимит должен быть целым числом от 0 до 100.';
    next={...stored,caps:{...stored.caps,[args.category]:args.percent}};
  }else return 'Неизвестная настройка диспетчеризации.';
  system.dispatchControl=next;
  return null;
}

function classified(tasks,zone){
  return tasks.filter(task=>task.zone===zone).map(task=>({...task,state:'paused',reason:null}));
}

export function allocateDispatch(config,zones,tasks,{forecast=false,step=.125,powerAllowed=null,priority={}}={}){
  const rooms=zones.map(zone=>{
    const candidates=classified(tasks,zone.zone), facility=Math.min(zone.feed,.07+zone.ups*.01+(zone.facilityDraw??0));
    if(config.mode==='off'){
      const legacyTasks=candidates.map(task=>{
        const reason=!zone.online?(zone.mains?'power':'grid-off'):
          task.requiresNetwork&&(!zone.network||!zone.netAvailable)?'network':task.maintenance?'maintenance':task.tripped?'thermal-trip':null;
        return {...task,state:reason?'paused':'served',reason};
      });
      const legacyKw=legacyTasks.reduce((kw,t)=>kw+(t.state==='served'?t.kw:0),0);
      return {...zone,allocatedKw:legacyKw,allocatedNet:legacyTasks.reduce((n,t)=>n+(t.state==='served'?t.net:0),0),
        allocatedItKw:legacyKw,allocatedSupplyKw:legacyKw*(1+.26)+facility,
        spareKw:Math.max(0,zone.feed-legacyKw),workloads:legacyTasks};
    }
    const availableSupply=zone.onBackup?Math.min(zone.feed,zone.feed*zone.reserve/step):zone.feed;
    const grid=zone.powerOn&&zone.mains&&availableSupply>facility;
    const powerBudget=Math.max(0,(availableSupply-facility)/1.26), itBudget=Math.min(zone.cooling,powerBudget);
    const assigned=Object.fromEntries(dispatchCategories.map(category=>[category,0]));
    let claimedKw=0,claimedNet=0,allocatedKw=0,allocatedNet=0;
    candidates.sort((a,b)=>(priority[b.id]??0)-(priority[a.id]??0)||config.order.indexOf(a.category)-config.order.indexOf(b.category)||a.seq-b.seq);
    for(const job of candidates){
      const cap=config.caps[job.category]/100*Math.min(itBudget,zone.controlCapKw??Infinity);
      let reason=null;
      if(!grid)reason=zone.powerOn&&zone.onBackup?'grid-off':'power';
      else if(job.maintenance)reason='maintenance';
      else if(job.tripped)reason='thermal-trip';
      else if(job.requiresNetwork&&(!zone.netAvailable||claimedNet+job.net>zone.netAvailable+eps))reason='network';
      else if(config.caps[job.category]===0||
        config.caps[job.category]<100&&assigned[job.category]+job.kw>cap+eps)reason='cap';
      else if(powerAllowed&&!powerAllowed.has(job.id))reason='power';
      else if(claimedKw+job.kw>powerBudget+eps)reason='power';
      else if(claimedKw+job.kw>zone.cooling+eps)reason='cooling';
      else {
        claimedKw+=job.kw;claimedNet+=job.net;
        assigned[job.category]+=job.kw;
        if(!forecast&&Object.hasOwn(config.waiting,job.id)&&config.waiting[job.id]<restorationHours-eps)reason='stabilizing';
        else {allocatedKw+=job.kw;allocatedNet+=job.net;}
      }
      job.reason=reason;
      job.state=reason?'paused':'served';
    }
    const spareKw=Math.max(0,itBudget-allocatedKw);
    return {...zone,online:grid,network:zone.netAvailable>0,roomTemp:22,facilityKw:grid?facility:0, availableSupply,
      allocatedKw,allocatedItKw:allocatedKw,allocatedNet,allocatedSupplyKw:grid?allocatedKw*(1+.26)+facility:0,
      spareKw,workloads:candidates};
  });
  return rooms;
}
export function updateDispatchWaiting(system,zones,step){
  const state=system.dispatchControl;
  if(!state||state.mode==='off')return;
  const waiting={};
  for(const z of zones)for(const job of z.workloads){
    if(job.state==='served')continue;
    waiting[job.id]=job.reason==='stabilizing'?Math.min(restorationHours,(state.waiting[job.id]??0)+step):0;
  }
  state.waiting=waiting;
}

function incidentId(event){return event.type+':'+event.start;}
export function stepDispatchReport(system,event,zones,step,{estimatedLost=0,energy=0,tariff=0}={}){
  if(!system.dispatchControl||!event)return null;
  const id=incidentId(event);
  const reports=system.dispatchReports??=[];
  let report=reports.find(row=>row.id===id);
  if(!report){
    report={id,type:event.type,start:event.start,end:event.start+event.length,hours:0,servedHours:0,pausedHours:0,
      energyKWh:0,energyCost:0,estimatedLost:0,cashIn:0,penalties:0,down:{},
      jobDowntime:Object.fromEntries(dispatchCategories.map(c=>[c,0])),settlements:[],modes:[]};
    reports.unshift(report);if(reports.length>10)reports.length=10;
  }
  if(!report.modes.includes(system.dispatchControl.mode))report.modes.push(system.dispatchControl.mode);
  report.hours+=step;
  for(const zone of zones)for(const job of zone.workloads){
    if(job.state==='served')report.servedHours+=step;
    else {report.pausedHours+=step;report.jobDowntime[job.category]+=step;}
  }
  report.energyKWh+=energy;
  report.energyCost+=energy*tariff;
  report.estimatedLost+=estimatedLost;
  return report;
}
export function noteContractDown(report,id,hours){
  if(report&&safeId(id)&&hours>0)report.down[id]=(report.down[id]??0)+hours;
}

export function recordDispatchSettlement(systems,ids,hour,income,penalty){
  const report=systems.flatMap(s=>s.dispatchReports??[]).filter(r=>ids.some(id=>Object.hasOwn(r.down,id)))
    .sort((a,b)=>b.start-a.start)[0];
  const id=ids[0];
  if(!report||!safeId(id)||report.settlements.length>=80)return;
  report.settlements.push({id,hour,income,penalty});
}
export function validateDispatch(system){
  const config=system.dispatchControl, reports=system.dispatchReports;
  if(config===undefined)return reports===undefined;
  if(!Array.isArray(system.units)||!config||!modes.includes(config.mode)||!orderAllowed(config.order)||
     !config.caps||Object.keys(config.caps).length!==dispatchCategories.length||
     !dispatchCategories.every(c=>Number.isInteger(config.caps[c])&&valid(config.caps[c],0,100))||
     !config.waiting||Array.isArray(config.waiting)||Object.keys(config.waiting).length>600||
     !Object.entries(config.waiting).every(([id,n])=>safeId(id)&&valid(n,0,restorationHours)))return false;
  return reports===undefined||Array.isArray(reports)&&reports.length<=10&&reports.every(r=>r&&safeId(r.id)&&incidentTypes.includes(r.type)&&
    valid(r.start)&&valid(r.end,r.start)&&valid(r.hours)&&valid(r.servedHours)&&valid(r.pausedHours)&&
    valid(r.energyKWh)&&valid(r.energyCost)&&valid(r.estimatedLost)&&valid(r.cashIn)&&valid(r.penalties)&&
    r.jobDowntime&&dispatchCategories.every(c=>valid(r.jobDowntime[c]))&&
    Array.isArray(r.modes)&&r.modes.length<=3&&new Set(r.modes).size===r.modes.length&&r.modes.every(m=>modes.includes(m))&&
    r.down&&!Array.isArray(r.down)&&Object.entries(r.down).length<=80&&Object.entries(r.down).every(([id,h])=>safeId(id)&&valid(h))&&
    Array.isArray(r.settlements)&&r.settlements.length<=80&&r.settlements.every(s=>s&&safeId(s.id)&&valid(s.hour)&&valid(s.income)&&valid(s.penalty)));
}

export const dispatchReasons=Object.freeze(reasonCodes);
