const eps=1e-8;
const number=(n,min=0,max=1e12)=>Number.isFinite(n)&&n>=min&&n<=max;
const outcomes=['active','won','failed'];
const failures=['service-down','production','missing-service','deadline','handover','withdrawn'];
const heatStart=72, moveStart=242;
const heatHours=168, heatDowntime=.75, miningGoal=220;
const heatWaves=Object.freeze([[24,8],[72,12],[120,12]]);
const moveDeadline=301;
export const challengeCatalog=Object.freeze({
  'heat-week':Object.freeze({title:'Жаркая неделя',
    intro:'Жара трижды снижает мощность охлаждения. Поддержи работающий API в течение семи игровых суток и наработай 220 эквивалентных ASIC-часов.',
    plans:['Сохрани все нагрузки: добавь два охладителя в рабочий контур, пока не пришла первая волна.',
      'Сохрани деньги: включи режим «Критичные задачи». Диспетчер пропустит API вперёд и снизит добычу в жару.']}),
  'live-move':Object.freeze({title:'Переезд без простоя',
    intro:'Пилот принят. Введи резервный зал B, переведи на него клиента на часовую проверку и доведи программу до выплаты с нулевым простоем.',
    plans:['Запустись сразу: добавь второй ИБП в контур A зала B до отключения. Остаток заряда успеет пополниться.',
      'Не покупай оборудование: дождись восстановления питания обеих площадок. После отключения B остаётся три часа на ввод.']})
});
const zones=['grid-off','power','cooling','network','cap','stabilizing','thermal-trip','maintenance'];
const sharedDenial=new Set(['garage','hall','expand','loan','repay','buy','sellRig','moveRig','mountExisting','contract','renewContract','endContract','train','deploy','forgetModel','enterpriseSign','enterpriseCancel','specialSign']);
const challengeId=g=>g.challenge?.id;
export const challengeSaveKey=id=>'rackroom.scenario.'+id+'.1';
export const challengeBestKey=id=>'rackroom.score.'+id+'.1';
export const isChallengeId=id=>typeof id==='string'&&Object.hasOwn(challengeCatalog,id);

function executeIn(g,dispatch){
  return (action,args={})=>{
    const error=dispatch(g,action,args);
    if(error)throw Error('Ошибка начального состояния испытания ('+action+'): '+error);
  };
}
function budget(g,cash){
  g.cash=g.openingCash=cash;
  g.totals={revenue:0,costs:0};
  g.ledger=[];
  g.last={income:0,power:0,upkeep:0};
  for(const key of Object.keys(g.operations))for(const bucket of Object.keys(g.operations[key]))g.operations[key][bucket]=0;
}
function startGame({newGame,dispatch}){
  const g=newGame();
  g.cash=g.openingCash=10000;
  return {g,act:executeIn(g,dispatch)};
}
function createHeat(hooks){
  const {g,act}=startGame(hooks);
  act('hall',{layout:'standard'});
  const room=g.room, sys=g.systems[room];
  for(const [kind,slot] of [['rack',0],['feed',1],['cool',2],['net',3],['rack',4],['rack',5]]){
    act('build',{kind,slot,zone:0});
  }
  const rack=slot=>sys.units.find(u=>u.slot===slot).id;
  act('buy',{kind:'gpu-server',rack:rack(0),u:0});
  act('train',{key:'text',quality:'clean',ids:[1]});
  hooks.advance(g,14);
  const model=g.models[0];
  if(model?.phase!=='ready')throw Error('Модель из исходного задания не обучилась.');
  act('deploy',{modelId:model.id,ids:[1]});
  for(const slot of [4,5]){
    act('buy',{kind:'asic',rack:rack(slot),u:0});
    act('mode',{id:g.nextId-1,mode:'mine'});
  }
  act('setDispatchMode',{mode:'manual'});
  act('setDispatchOrder',{order:['mining','api','project','rental','training']});
  g.hour=heatStart;
  budget(g,290);
  g.challenge={id:'heat-week',version:1,room,startedAt:heatStart,deadline:heatStart+heatHours,
    baselineCash:g.cash,status:'active',reason:null,closedAt:null,lastObservedAt:g.hour,lastIssue:null,downtime:0,
    serviceId:model.id,minerIds:[2,3],minerHours:0,requests:0,paid:0,initialRequests:model.requests};
  return g;
}

function createMove(hooks){
  const {g,act}=startGame(hooks);
  for(const [index,expansion] of ['hall','expand'].entries()){
    act(expansion,{layout:index?'large':'standard'});
    for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot,zone:0});
    if(!index){
      act('build',{kind:'ups',slot:5,zone:0});
      act('build',{kind:'ups',slot:6,zone:0});
    }
    act('build',{kind:'cool',slot:7,zone:0});
    act('setDispatchMode',{mode:'critical'});
    act('setPowerMode',{enabled:true});
  }
  g.hour=moveStart-18;
  g.campaign={enabled:false,done:{garage:0,stableRack:2,settlement:18,incident:71,enterprise:140},
    steady:null,clients:{},checks:{},pending:[],unlockHour:140};
  const offer=hooks.enterpriseOffers(g).find(row=>row.key==='handover');
  if(!offer)throw Error('Не открылась заявка на перевод площадки.');
  act('enterpriseSign',{offerId:offer.id,rooms:[1,2]});
  hooks.advance(g,offer.pilot.hours);
  if(g.enterprise[0]?.phase!=='awaiting'||g.enterprise[0].pilotDown>eps)throw Error('Исходный пилот не принят.');
  const weak=g.systems[2];
  const feed=weak.units.find(unit=>unit.kind==='feed');
  Object.assign(feed,{slot:-1,legacy:true,capacity:2.4});
  weak.electricalPower.upsKWh=9.6;
  budget(g,390);
  g.challenge={id:'live-move',version:1,room:2,startedAt:moveStart,deadline:moveDeadline,
    baselineCash:g.cash,status:'active',reason:null,closedAt:null,lastObservedAt:g.hour,lastIssue:null,downtime:0,
    programId:offer.id,paid:0,initialPaid:g.enterprise[0].earned};
  return g;
}

export function createChallenge(id,hooks){
  if(id==='heat-week')return createHeat(hooks);
  if(id==='live-move')return createMove(hooks);
  throw Error('Неизвестное испытание.');
}

export function challengeRestriction(g,action,args={}){
  const s=g.challenge;
  if(!s)return null;
  if(s.status!=='active')return 'Испытание завершено. Начни заново или вернись к основной игре.';
  if(action==='room'&&(s.id==='heat-week'?args.room!==s.room:![1,2].includes(args.room)))
    return 'В испытании доступны только площадки договора.';
  if(sharedDenial.has(action))return 'В этом испытании нельзя менять исходные задачи, открывать помещения или покупать вычислители.';
  if(s.id==='heat-week'){
    if(action==='stopModel')return 'API должен оставаться доступным до конца испытания.';
    if(action==='build'&&args.kind!=='cool')return 'На этой площадке можно докупить только охлаждение.';
    if(action==='sellUnit'&&g.systems[s.room].units.some(u=>u.id===args.id&&u.kind!=='cool'))
      return 'Систему можно перестроить, но исходное оборудование не продаётся.';
  }
  return null;
}

export function challengeIncident(g,room){
  const s=g.challenge;
  if(s?.id!=='heat-week'||s.status!=='active'||s.room!==room)return undefined;
  return heatWaves.map(([offset,length])=>({type:'cool',start:s.startedAt+offset,length}))
    .find(event=>event.start+event.length>g.hour)??null;
}
function finish(g,s,status,reason=null){
  s.status=status;s.reason=reason;s.closedAt=g.hour;
}
function serviceIssue(state,roomStatus,workId){
  const all=roomStatus?.[state.room]??[];
  const workload=all.flatMap(row=>row.workloads??[]).find(w=>w.id===workId);
  if(workload?.reason&&zones.includes(workload.reason))return workload.reason;
  const zone=all[0];
  if(!zone)return null;
  if(!zone.mains)return 'grid-off';
  if(!zone.online)return 'power';
  if(!zone.network)return 'network';
  return null;
}
function moveIssue(g,s,roomStatus,program){
  const rooms=program.handover?.phase==='testing'||program.handover?.phase==='failed'?[s.room]:program.rooms;
  for(const room of rooms){
    const leg=g.contracts.find(row=>row.room===room&&row.enterpriseId===s.programId);
    if(!leg)continue;
    const issue=serviceIssue({room},roomStatus,'contract:'+leg.id);
    if(issue)return issue;
  }
  return null;
}

export function observeChallenge(g,step,{roomStatus,efficiency}={}){
  const s=g.challenge;
  if(!s||s.status!=='active'||g.hour<=s.lastObservedAt+eps)return;
  s.lastObservedAt=g.hour;
  if(s.id==='heat-week'){
    const model=g.models.find(r=>r.id===s.serviceId);
    if(model?.phase!=='live'){finish(g,s,'failed','missing-service');return;}
    s.requests=Math.max(0,model.requests-s.initialRequests);
    for(const rig of g.rigs.filter(r=>s.minerIds.includes(r.id)&&r.mode==='mine')){
      s.minerHours+=(efficiency?.get(rig.id)??0)*step;
    }
    if(!model.ids.some(id=>(efficiency?.get(id)??0)>eps)){
      s.downtime+=step;
      s.lastIssue=serviceIssue(s,roomStatus,'model:'+model.id)??'thermal-trip';
      if(s.downtime>heatDowntime+eps){finish(g,s,'failed','service-down');return;}
    }
    if(g.hour+eps>=s.deadline){
      if(s.minerHours+eps<miningGoal)finish(g,s,'failed','production');
      else finish(g,s,'won');
    }
    return;
  }
  const program=g.enterprise.find(row=>row.id===s.programId);
  if(!program){finish(g,s,'failed','withdrawn');return;}
  s.downtime=Math.max(s.downtime,program.down+(program.pilotDown??0));
  if(program.phase==='awaiting'){
    const room=program.rooms[0], leg=g.contracts.find(row=>row.room===room&&row.enterpriseId===s.programId);
    const zone=roomStatus?.[room]?.find(row=>row.zone===leg?.zone);
    const work=zone?.workloads?.find(row=>row.id==='contract:'+leg?.id);
    if(!leg||zone&&(!zone.online||!zone.network||zone.roomTemp>=56||work&&work.state!=='served'))s.downtime+=step;
  }
  s.paid=Math.max(0,program.earned-s.initialPaid);
  if(s.downtime>eps){
    s.lastIssue=moveIssue(g,s,roomStatus,program)??'power';
    finish(g,s,'failed','service-down');
  }else if(program.phase==='complete'&&program.handover?.phase==='passed'&&program.penalties===0){
    finish(g,s,'won');
  }else if(['failed','cancelled'].includes(program.phase)){
    finish(g,s,'failed',failures.includes(program.reason)?program.reason:'withdrawn');
  }else if(g.hour>s.deadline+eps){
    finish(g,s,'failed','deadline');
  }
}

export function challengeStatus(g){
  const s=g.challenge;
  if(!s||!isChallengeId(s.id))return null;
  const remaining=Math.max(0,s.deadline-(s.closedAt??g.hour));
  const common={id:s.id,title:challengeCatalog[s.id].title,status:s.status,reason:s.reason,lastIssue:s.lastIssue,
    room:s.room,startedAt:s.startedAt,deadline:s.deadline,remaining,downtime:s.downtime,profit:g.cash-s.baselineCash};
  if(s.id==='heat-week')return {...common,elapsed:Math.min(heatHours,(s.closedAt??g.hour)-s.startedAt),
    allowedDowntime:heatDowntime,minerHours:s.minerHours,targetMinerHours:miningGoal,requests:s.requests,
    waves:heatWaves.map(([offset,length])=>({start:s.startedAt+offset,length}))};
  const p=g.enterprise.find(row=>row.id===s.programId);
  return {...common,paid:s.paid,allowedDowntime:0,programPhase:p?.phase??null,programId:s.programId,
    handover:p?.handover?.phase??null,launchDeadline:p?.deadline??null,programRoom:p?.rooms?.[1]??s.room,
    elapsed:p?.elapsed??0,targetHours:p?.offer?.production?.hours??40};
}

export function validateChallenge(g,bounded=number){
  const s=g.challenge;
  if(s===undefined)return true;
  if(!s||g.scenario||!isChallengeId(s.id)||s.version!==1||!outcomes.includes(s.status)||
    !Number.isInteger(s.room)||!Array.isArray(g.systems[s.room]?.units)||
    !bounded(s.lastObservedAt,s.startedAt,g.hour)||!bounded(s.downtime,0,g.hour-s.startedAt+eps)||
    !bounded(s.paid)||!bounded(s.baselineCash)||
    (s.lastIssue!==null&&!zones.includes(s.lastIssue))||
    (s.status==='active'?s.closedAt!==null:s.closedAt!==s.lastObservedAt)||
    (s.status==='failed'?!failures.includes(s.reason):s.reason!==null))return false;
  if(s.id==='heat-week'){
    const model=g.models.find(row=>row.id===s.serviceId);
    return s.startedAt===heatStart&&s.room===1&&s.deadline===heatStart+heatHours&&s.baselineCash===290&&s.paid===0&&
      s.serviceId===1&&Array.isArray(s.minerIds)&&s.minerIds.length===2&&new Set(s.minerIds).size===2&&
      s.minerIds.every(id=>g.rigs.some(r=>r.id===id&&r.kind==='asic'))&&
      bounded(s.initialRequests)&&bounded(s.requests)&&bounded(s.minerHours,0,(g.hour-s.startedAt)*2+eps)&&
      (s.status==='failed'||model?.phase==='live'&&model.room===s.room)&&
      (s.status!=='won'||s.closedAt>=s.deadline-eps&&s.minerHours>=miningGoal-eps&&s.downtime<=heatDowntime+eps);
  }
  const program=g.enterprise.find(row=>row.id===s.programId);
  return s.startedAt===moveStart&&s.room===2&&s.deadline===moveDeadline&&s.baselineCash===390&&
    typeof s.programId==='string'&&/^enterprise:\d+:handover$/.test(s.programId)&&
    bounded(s.initialPaid,1,1e5)&&Boolean(program?.offer?.key==='handover'&&program?.rooms[0]===1&&program?.rooms[1]===2)&&
    (s.status!=='won'||s.downtime<=eps&&s.paid>0&&program?.phase==='complete'&&program?.handover?.phase==='passed');
}

function cleanRecord(record,id){
  if(!record||record.id!==id||record.version!==1||!number(record.hours,0,500)||
    !number(record.primary)||!number(record.secondary,-1e9,1e9)||!number(record.downtime,0,500))return null;
  return record;
}

export function betterChallengeRecord(g,previous){
  const s=challengeStatus(g);
  if(!s)return null;
  const best=cleanRecord(previous,s.id);
  if(s.status!=='won')return best;
  const heat=s.id==='heat-week';
  const record={id:s.id,version:1,hours:g.challenge.closedAt-s.startedAt,downtime:s.downtime,
    primary:heat?s.minerHours:s.paid,secondary:s.profit};
  if(!best)return record;
  if(heat&&Math.abs(record.primary-best.primary)>eps)return record.primary>best.primary?record:best;
  if(!heat&&Math.abs(record.hours-best.hours)>eps)return record.hours<best.hours?record:best;
  return record.secondary>best.secondary+eps?record:best;
}
