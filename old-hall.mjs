import {changeDispatch} from './dispatch-control.mjs';

export const oldHallSaveKey='rackroom.scenario.old-hall.1';
const scenarioId='old-hall';
const scenarioStart=114;
const initialCash=280;
const epsilon=1e-8;
const serviceWindow=Object.freeze({from:116,until:120});
const schedulePhases=['off','queued','running','complete','cancelled'];
const scheduleStart=()=>({...serviceWindow,phase:'off',startedAt:null,endedAt:null,restoreCap:null});
const active='active';
const financeBuckets=['revenue','costs'];
const productionKinds=['gpu-used','gpu-efficient','gpu-server','asic'];
const modes=['active','won','failed'];
const failureCodes=['sla','deadline','withdrawn'];
const reasonTypes=['grid-off','power','cooling','network','cap','stabilizing','thermal-trip'];
const denial=Object.freeze({
  buy:'В этом сценарии нельзя покупать вычислительное оборудование.',
  sellRig:'Парк оборудования передан на время работ. Сдать его обратно нельзя.',
  contract:'В сценарии действует один исходный договор; новые заявки отключены.',
  renewContract:'Нужно выполнить исходный срок без продления.',
  endContract:'Не отменяй исходный договор: это цель сценария.',
  loan:'Игра идёт на заданный бюджет, без кредита.',
  repay:'Игра идёт на заданный бюджет, без кредита.',
  hall:'В этом сценарии только один машинный зал.',
  expand:'В этом сценарии нельзя открыть запасной зал.',
  garage:'В этом сценарии только старый зал.',
  upgrade:'Изменяй размещённое охлаждение на месте.',
  setPowerLimit:'Лимиты старого ввода фиксированы. Меняй ветку стойки или график нагрузки.',
  setPowerMode:'Лимиты старого ввода действуют весь сценарий.',
  train:'Новые проекты здесь не запускаются.',
  deploy:'Новые проекты здесь не запускаются.',
  enterpriseSign:'Здесь действует только исходный договор.',
  enterpriseLaunch:'Здесь действует только исходный договор.',
  enterpriseCancel:'Здесь действует только исходный договор.',
  enterpriseHandover:'Здесь действует только исходный договор.'
});
const financeEmpty=()=>Object.fromEntries(financeBuckets.map(key=>[key,0]));
const keyOf=c=>c.id??c.offer?.id??c.key;

export function configureOldHallPower({execute,customerRack,minerRacks}){
  execute('setPowerMode',{enabled:true});
  for(const [circuit,kw] of [['A',3.10],['B',3.20],['shared',4.15]])execute('setPowerLimit',{circuit,kw});
  for(const id of [customerRack,...minerRacks])execute('assignPowerRack',{id,circuits:['A']});
}
export function createOldHallScenario({newGame,dispatch,offers,configurePower}){
  const g=newGame();
  g.cash=9000;g.openingCash=g.cash;
  const execute=(action,args={})=>{
    const error=dispatch(g,action,args);
    if(error)throw Error('Не удалось подготовить «Старый зал»: '+error);
  };
  execute('hall',{layout:'standard'});
  const room=g.room, sys=g.systems[room];
  for(const [kind,slot,zone] of [['rack',0,0],['rack',4,0],['rack',8,0],['feed',1,0],
    ['cool',2,0],['net',3,0],['feed',5,1],['cool',10,1],['net',7,1]]){
    execute('build',{kind,slot,zone});
  }
  const customerRack=sys.units.find(unit=>unit.slot===0).id;
  const minerRacks=[4,8].map(slot=>sys.units.find(unit=>unit.slot===slot).id);
  execute('buy',{kind:'gpu-server',rack:customerRack,u:0});
  for(const rack of minerRacks){
    execute('buy',{kind:'asic',rack,u:0});execute('mode',{id:g.nextId-1,mode:'mine'});
  }
  g.hour=scenarioStart;
  const offer=offers(g).find(proposal=>proposal.key==='gpu');
  if(!offer)throw Error('Не найден исходный договор.');
  execute('contract',{offerId:offer.id,ids:[1]});
  const contract=g.contracts.find(entry=>keyOf(entry)===offer.id);
  if(!contract)throw Error('Исходный договор не создан.');
  const feed=sys.units.find(unit=>unit.kind==='feed'&&unit.zone===0);
  Object.assign(feed,{slot:-1,legacy:true,capacity:3.10});
  execute('setDispatchMode',{mode:'manual'});
  execute('setDispatchOrder',{order:['mining','project','api','training','rental']});
  if(configurePower)configurePower({g,system:sys,execute,customerRack,minerRacks});
  g.cash=initialCash;g.openingCash=initialCash;g.totals=financeEmpty();g.finance={};
  g.ledger=g.ledger.filter(row=>row.label.startsWith('Подписан договор:'));
  g.scenario={id:scenarioId,version:1,room,startedAt:g.hour,deadline:g.hour+offer.hours+1,
    contractId:keyOf(contract),client:offer.client,paidTarget:offer.pay,allowedDowntime:offer.hours*(1-offer.sla),
    contractHours:offer.hours,initialCash,initialRental:g.operations.rental.income,initialPenalty:g.operations.rental.penalty,
    customerRack,minerRacks,clientRig:1,status:active,reason:null,closedAt:null,lastObservedAt:g.hour,
    elapsed:0,downtime:0,paid:0,penalty:0,lastIssue:null,schedule:scheduleStart()};
  return g;
}

export function oldHallRestriction(g,action,args={}){
  const state=g.scenario;
  if(state?.id!==scenarioId)return null;
  if(state.status!==active)return 'Сценарий завершён. Начни заново или вернись к основной игре.';
  if(action==='room'&&args.room!==state.room)return 'В этом сценарии доступен только старый зал.';
  if(action==='build'&&args.kind!=='cool')return 'Можно добавить охлаждение, но нельзя менять ввод или расширять зал.';
  if(action==='sellUnit'&&g.systems[state.room].units.some(unit=>unit.id===args.id&&unit.kind==='feed'))
    return 'Старый ввод нельзя демонтировать.';
  if(action==='setDispatchCap'&&args.category==='mining'&&state.schedule?.phase==='running')
    return 'Майнинг приостановлен по расписанию. Сначала сними окно обслуживания.';
  if(action==='routeUnit'&&g.systems[state.room].units.some(unit=>unit.id===args.id&&unit.kind==='feed'))
    return 'Старый ввод закреплён. Переключай стойки, а не ввод.';
  return Object.hasOwn(denial,action)?denial[action]:null;
}

function configureMining(g,state,percent){
  return changeDispatch(g.systems[state.room],'setDispatchCap',{category:'mining',percent});
}
function finishSchedule(g,state,schedule,phase,hour){
  if(schedule.phase==='running'&&schedule.restoreCap!==null){
    const error=configureMining(g,state,schedule.restoreCap);
    if(error)return error;
  }
  schedule.phase=phase;schedule.endedAt=hour;
  return null;
}
export function scheduleOldHall(g,{enabled}={}){
  const state=g.scenario;
  if(state?.id!==scenarioId||state.status!==active)return 'Расписание доступно только в действующем сценарии.';
  if(typeof enabled!=='boolean')return 'Выбери, ставить ли паузу в период обслуживания.';
  const current=state.schedule??=scheduleStart();
  if(!enabled){
    if(!['queued','running'].includes(current.phase))return 'Нет ожидающего или действующего окна.';
    return finishSchedule(g,state,current,'cancelled',g.hour);
  }
  if(g.hour>=current.until-epsilon)return 'Окно обслуживания уже прошло.';
  if(['queued','running'].includes(current.phase))return 'Окно уже поставлено в расписание.';
  state.schedule={...scheduleStart(),phase:'queued'};
  applyOldHallSchedule(g);
  return null;
}
export function applyOldHallSchedule(g,hour=g.hour){
  const state=g.scenario, queued=state?.schedule;
  if(state?.id!==scenarioId||state.status!==active||!['queued','running'].includes(queued?.phase))return;
  if(hour>=queued.until-epsilon){
    finishSchedule(g,state,queued,'complete',hour);
    return;
  }
  if(queued.phase==='queued'&&hour>=queued.from-epsilon){
    const restore=g.systems[state.room].dispatchControl?.caps?.mining??100;
    const error=configureMining(g,state,0);
    if(!error){
      queued.phase='running';queued.restoreCap=restore;queued.startedAt=hour;
    }
  }
}

function finish(g,state,status,reason){
  if(state.schedule?.phase==='running')finishSchedule(g,state,state.schedule,'cancelled',g.hour);
  state.status=status;state.reason=reason;state.closedAt=g.hour;
}
function issueFor(g,c,roomStatus){
  const zone=roomStatus?.[c.room]?.find(z=>z.zone===c.zone);
  if(!zone)return null;
  const job=zone.workloads?.find(w=>w.id==='contract:'+keyOf(c));
  if(job&&reasonTypes.includes(job.reason))return job.reason;
  if(zone.onBackup&&!zone.mains)return 'grid-off';
  if(!zone.online)return 'power';
  if(!zone.network)return 'network';
  if(zone.roomTemp>=56)return 'cooling';
  if(g.rigs.some(r=>c.ids.includes(r.id)&&r.tripped))return 'thermal-trip';
  return null;
}
export function observeOldHall(g,step,{roomStatus,settlements=[]}={}){
  const s=g.scenario;
  if(s?.id!==scenarioId||s.status!==active||g.hour<=s.lastObservedAt+epsilon)return;
  s.lastObservedAt=g.hour;
  const contract=g.contracts.find(c=>keyOf(c)===s.contractId&&c.room===s.room);
  if(contract){
    s.elapsed=contract.elapsed;s.downtime=contract.down;
    const issue=issueFor(g,contract,roomStatus);
    if(issue)s.lastIssue=issue;
    if(g.hour>s.deadline+epsilon)finish(g,s,'failed','deadline');
    return;
  }
  const settlement=settlements.find(c=>c.id===s.contractId||keyOf(c)===s.contractId);
  s.paid=Math.max(0,settlement?.paid??(g.operations.rental.income-s.initialRental));
  s.penalty=Math.max(0,settlement?.penalty??(g.operations.rental.penalty-s.initialPenalty));
  if(s.paid+epsilon>=s.paidTarget){
    s.elapsed=s.contractHours;
    if(Number.isFinite(settlement?.down))s.downtime=settlement.down;
    if(s.penalty>epsilon)finish(g,s,'failed','sla');
    else finish(g,s,'won',null);
  }else finish(g,s,'failed',g.hour>s.deadline+epsilon?'deadline':'withdrawn');
}

export function oldHallStatus(g){
  const s=g.scenario;
  if(s?.id!==scenarioId)return null;
  return {id:s.id,title:'Старый зал',status:s.status,reason:s.reason,client:s.client,
    progress:Math.min(1,s.elapsed/s.contractHours),deadline:s.deadline,
    remaining:Math.max(0,s.deadline-(s.closedAt??g.hour)),contractRemaining:Math.max(0,s.contractHours-s.elapsed),
    protectedHours:Math.max(0,s.elapsed-s.downtime),downtime:s.downtime,allowedDowntime:s.allowedDowntime,
    paid:s.paid,paidTarget:s.paidTarget,penalty:s.penalty,lastIssue:s.lastIssue,budget:s.initialCash,room:s.room,
    schedule:s.schedule??scheduleStart(),canSchedule:s.status===active&&g.hour<serviceWindow.until-epsilon,
    reportRefs:(g.systems[s.room].dispatchReports??[]).filter(row=>row.start>=s.startedAt).map(row=>({
      id:row.id,type:row.type,start:row.start,end:row.end,hours:row.hours,pausedHours:row.pausedHours,energyCost:row.energyCost
    })),
    restrictions:['Исходный договор нельзя отменить или заменить.',
      'Нельзя покупать или продавать вычислительное оборудование, расширять зал, менять ввод или брать кредит.',
      'Можно перераспределять стойки, задавать приоритеты и уменьшать потребление, доработать охлаждение.']};
}

const valid=(n,min=0,max=1e12)=>Number.isFinite(n)&&n>=min&&n<=max;
export function validateOldHall(g,number=valid){
  const s=g.scenario;
  if(s===undefined)return true;
  if(!s||s.id!==scenarioId||s.version!==1||!modes.includes(s.status)||
    !Number.isInteger(s.room)||!Array.isArray(g.systems[s.room]?.units)||
    s.startedAt!==scenarioStart||!number(s.lastObservedAt,s.startedAt,g.hour)||
    !number(s.contractHours,1,160)||s.deadline!==s.startedAt+s.contractHours+1||
    !number(s.allowedDowntime,0,s.contractHours)||!number(s.paidTarget,1,20000)||
    !number(s.elapsed,0,s.contractHours)||!number(s.downtime,0,s.elapsed+epsilon)||
    !number(s.paid)||!number(s.penalty)||!number(s.initialRental)||!number(s.initialPenalty)||
    typeof s.contractId!=='string'||!/^[a-z0-9:-]{1,120}$/.test(s.contractId)||
    typeof s.client!=='string'||s.client.length>120||s.initialCash!==initialCash||
    !Array.isArray(s.minerRacks)||s.minerRacks.length!==2||new Set(s.minerRacks).size!==2||
    ![s.customerRack,...s.minerRacks].every(id=>g.systems[s.room].units.some(u=>u.kind==='rack'&&u.id===id))||
    !g.rigs.some(r=>r.id===s.clientRig&&r.room===s.room&&r.rack===s.customerRack)||
    !g.rigs.every(r=>productionKinds.includes(r.kind))||
    (s.lastIssue!==null&&!reasonTypes.includes(s.lastIssue)))return false;
  if(s.schedule!==undefined){
    const q=s.schedule;
    if(!q||q.from!==serviceWindow.from||q.until!==serviceWindow.until||!schedulePhases.includes(q.phase)||
      q.startedAt!==null&&!number(q.startedAt,q.from,q.until)||
      q.endedAt!==null&&!number(q.endedAt,s.startedAt,g.hour)||
      q.restoreCap!==null&&(!Number.isInteger(q.restoreCap)||!number(q.restoreCap,0,100))||
      q.phase==='running'&&(q.startedAt===null||q.endedAt!==null||q.restoreCap===null||
        g.systems[s.room].dispatchControl?.caps?.mining!==0)||
      ['off','queued'].includes(q.phase)&&(q.startedAt!==null||q.endedAt!==null||q.restoreCap!==null)||
      ['complete','cancelled'].includes(q.phase)&&q.endedAt===null)return false;
  }
  const lease=g.contracts.find(c=>c.room===s.room&&keyOf(c)===s.contractId);
  if(s.status===active)return s.reason===null&&s.closedAt===null&&s.paid===0&&s.penalty===0&&
    lease?.offer?.hours===s.contractHours&&lease.offer.pay===s.paidTarget&&lease.offer.client===s.client;
  if(!number(s.closedAt,s.startedAt,g.hour))return false;
  return s.status==='won'?s.reason===null&&s.paid>=s.paidTarget&&s.penalty===0&&!lease:
    failureCodes.includes(s.reason)&&(s.reason!=='sla'||s.penalty>0);
}
