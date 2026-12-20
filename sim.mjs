import {equipDisplay,validDisplays} from './monitors.mjs';
import {validateAchievements} from './achievements.mjs';
import {dayContractAction,stepDayContract,validateDayContract,dayContractBusy,dayContractMode,dayContractWorkloads,dayContractIncident} from './day-contract.mjs';
import {benchAction,benchBusy,benchDraw,tickBench,validateBench} from './bench.mjs';
import {capProviderZones,changeProvider,providerStatus,stepProviders,validateProviders} from './internet-providers.mjs';
import {usedGpuAction,usedGpuLocks,usedGpuTesting,tickUsedGpu,validUsedGpu} from './used-gpu.mjs';
import {freeActions,freeBuildAction,isFloorSlot,validateFreeUndo} from './free-build.mjs';
import {legacyPlacement,previewFreePlacement,validateFreePlacements} from './free-placement.mjs';
import {garageClientAction,stepGarageClient,garageClientDraw,validateGarageClient} from './garage-client.mjs';
import {careerAction,stepCareer,noteCareer,validateCareer} from './career-paths.mjs';
import {postWorldMail} from './net-world.mjs';
import {createNetwork,validateNetwork,networkAction,networkHooks,stepNetwork,netJournal,splitCash} from './net-state.mjs';
import {workshopReservations,workshopStorageStatus,workshopStorageAction,previewWorkshopContract,
  signWorkshopContract,stepWorkshopContracts,validateWorkshopContracts,forgetWorkshopHardware,seedWorkshopWear} from './workshop-contracts.mjs';
import {workshopBuildSpec,workshopQuote,workshopParts,dispatchWorkshop,validateWorkshop} from './workshop.mjs';
import {createChallenge,challengeRestriction,challengeIncident,observeChallenge,validateChallenge} from './challenges.mjs';
import {equipmentVariants,facilityVariants,facilitySpec,equipmentOverhead} from './equipment-catalog.mjs';
import {specialOffers,previewSpecial,signSpecial,stepSpecial,validateSpecial,peakLatency} from './special-contracts.mjs';
import {configureOldHallPower,createOldHallScenario,observeOldHall,oldHallRestriction,validateOldHall,scheduleOldHall,applyOldHallSchedule} from './old-hall.mjs';
import {changePower, electricalPower, planPower, stepPower, validateElectricalPower, tenantPowerLoads} from './power-control.mjs';
import {dispatchMaintenance, stepMaintenance, validateMaintenance, maintenanceLocked, maintenanceOffline as partOffline,
  maintenanceCondition, maintenanceEfficiency, maintenanceWarm, maintenancePreview, recordMaintenanceSettlement} from './maintenance.mjs';
import {decode as decodeLegacy, contracts as legacyContracts} from './backups/sim-v1.mjs';
import {models,datasets,migrateModels,dispatchModel,stepModels,validateModels} from './models.mjs';
import {infrastructure,rackUnits,previewInfrastructure,applyInfrastructure,infrastructureCapacity,rigConnected,rackMount,migrateInfrastructure,validateInfrastructure,rackFreeUnits,planColocation} from './infra.mjs';
import {offers,negotiate,contractPenalty,finance,record,knownClientId} from './commerce.mjs';
import {airflowPrices,initialAirflow,previewTreatment,solveAirflow,validateAirflow} from './airflow.mjs';
import {floorContractsAt,floorPlanPrices,floorPlanRole,floorPlanRoles,floorPlanVentCells,previewFloorChange,validateFloorPlan} from './floor-plan.mjs';
import {adjacentHallSlots,hallLayout,hallLayoutPrice,hallLayouts,standardHallPrice} from './hall-layouts.mjs';
import {dispatchProgram,enterpriseOffers,enterpriseStandby,previewProgram,stepEnterprise,validateEnterprise} from './enterprise.mjs';
import {campaignStatus,observeCampaign,recordCampaignSettlement,setCampaignVisibility,validateCampaign} from './campaign.mjs';
import {allocateDispatch,changeDispatch,criticalDispatchOrder,dispatchCategories,dispatchConfig,dispatchReasons,
  noteContractDown,recordDispatchSettlement,stepDispatchReport,updateDispatchWaiting,validateDispatch} from './dispatch-control.mjs';
export {legacyContracts as contracts,models,datasets,infrastructure,rackUnits,previewInfrastructure,rackFreeUnits,offers,negotiate,finance,airflowPrices,
  adjacentHallSlots,hallLayout,hallLayoutPrice,hallLayouts,enterpriseOffers,campaignStatus,criticalDispatchOrder,dispatchCategories,dispatchReasons,
  floorPlanPrices,floorPlanRole,floorPlanRoles,floorPlanVentCells};
export {equipmentVariants,facilityVariants,facilitySpec,specialOffers};
export const rigs = {
  ...equipmentVariants,
  'gpu-used': {name:'GPU Б/У', price:170, kw:.64, rate:11, compute:1, vram:8, u:4},
  'gpu-efficient': {name:'GPU 16 ГБ', price:285, kw:.40, rate:13, compute:1.75, vram:16, u:4},
  'gpu-server': {name:'Сервер GPU 48 ГБ', price:565, kw:.82, rate:18, compute:4.2, vram:48, u:8, hall:true},
  asic: {name:'ASIC', price:420, kw:1.15, rate:20, hashrate:160, compute:0, vram:0, u:4, hall:true}
};
const profileForBuild=workshopBuildSpec;
export function rigSpec(g,rig){
  if(Object.hasOwn(rigs,rig?.kind))return rigs[rig.kind];
  const build=g.workshop?.builds?.find(b=>rig.kind==='workshop-'+b.id&&b.rigId===rig.id);
  return profileForBuild(build);
}
export function gearTable(g){
  if(!g.workshop?.builds?.length)return rigs;
  return Object.assign({},rigs,Object.fromEntries(g.workshop.builds.flatMap(build=>{
    const spec=profileForBuild(build);
    return build.rigId&&spec?[['workshop-'+build.id,spec]]:[];
  })));
}
export const garagePrice=100, hallPrice=standardHallPrice, roomPrice=hallLayoutPrice('standard',true), loanTerms={principal:260,rate:.12,duration:44};
export const isHall=(g,room=g.room)=>Array.isArray(g.systems[room]?.units);
export const isBedroom=(g,room=g.room)=>g.systems[room]?.site==='bedroom';
export const garageUnlocked=g=>!isBedroom(g,0)||g.systems[1]?.site==='garage';
export const roomLimit=g=>isBedroom(g,0)?6:5;
export const slotCount=(g,room=g.room)=>isHall(g,room)?hallLayout(g,room).slots.length:isBedroom(g,room)?1:6;
const channels=['mining','rental','ai','facility'];
const emptyOperations=()=>Object.fromEntries(channels.map(k=>[k,{income:0,energy:0,overhead:0,penalty:0,inputs:0}]));
const channelByMode={bench:'facility',idle:'facility',mine:'mining',rent:'rental',train:'ai',serve:'ai'};
const modes=['idle','mine','rent','train','serve','bench'];
const freshRoom=(hall=false)=>({power:true,feed:0,cool:0,ups:0,net:0,backup:4,...(hall?{units:[],backups:{},faults:{},airflow:initialAirflow()}:{})});
export function newGame({start='garage'}={}){
  const bedroom=start==='bedroom', cash=bedroom?215:455;
  const initialRoom=bedroom?{...freshRoom(),site:'bedroom'}:freshRoom();
  return {cash,openingCash:cash,net:createNetwork(),alt:0,btc:0,hour:0,stage:0,rooms:1,room:0,systems:[initialRoom],rigs:[],nextId:1,
    contracts:[],enterprise:[],models:[],nextModelId:1,loan:null,loanUsed:false,ledger:[],marks:{bought:false,mined:false,sold:false,rented:false,served:false},
    last:{income:0,power:0,upkeep:0}, totals:{revenue:0,costs:0}, operations:emptyOperations()};
}
export function newOldHall(){return createOldHallScenario({newGame,dispatch,offers,configurePower:configureOldHallPower});}
export function newChallenge(id){return createChallenge(id,{newGame,dispatch,advance,enterpriseOffers,offers});}
export const finite=(n,min=0,max=1e12)=>Number.isFinite(n)&&n>=min&&n<=max;

export function market(g){
  return {
    btc:69000*(1+.155*Math.sin(g.hour/27)+.087*Math.sin(g.hour/8)),
    difficulty:1+.16*Math.sin(g.hour/17)+Math.min(.4,g.hour/880),
    altToBtc:.0000176*(1+.13*Math.cos(g.hour/13)),
    tariff:.64+.22*(1+Math.sin((g.hour-4)*Math.PI/12))/2
  };
}
export const homePowerPrice=g=>180*((g.systems[g.room].homePower??0)+1);
export function upgradePrice(g,key){return key==='cool'?82*(1+g.systems[g.room].cool):0;}
const sum=(list,fn)=>list.reduce((n,x)=>n+fn(x),0);
const own=(dict,k)=>Object.hasOwn(dict,k);
const roomModels=(g,room)=>g.models.filter(m=>m.room===room&&m.phase==='live');
export const roomContracts=(g,room=g.room)=>g.contracts.filter(c=>c.room===room);
export const offerFor=c=>c.offer??legacyContracts[c.key];
export const contractId=c=>c.id??c.offer?.id;
export const rackZone=(g,rig)=>g.systems[rig.room]?.units?.find(u=>u.id===rig.rack)?.zone??0;
const contractZone=c=>c.zone??0;
const unitsOf=g=>g.systems[g.room].units??[];
const storageWorking=(g,r)=>r.kind.startsWith('workshop-')&&r.mode==='idle'&&workshopReservations(g,r.id).busy;
const idleDraw=(g,r)=>rigSpec(g,r).idleKw??.023;
function watts(g,r){
  const gear=rigSpec(g,r);
  if(r.mode==='idle'&&dayContractMode(g,r.id))return gear.apiKw??gear.kw;
  if(r.mode==='bench')return benchDraw(g,r,gear);
  if(usedGpuTesting(g,r.id))return gear.kw;
  if(r.usedGpuLimited&&r.mode!=='idle')return gear.kw*.68;
  if(r.mode==='idle')return storageWorking(g,r)?(gear.storageKw??Math.max(.023,gear.kw*.45)):idleDraw(g,r);
  if(r.mode==='mine')return gear.mineKw??gear.kw;
  if(r.mode==='train')return gear.trainKw??gear.kw;
  if(r.mode==='serve')return gear.apiKw??gear.kw;
  return gear.kw;
}
export function roomLoad(g,room=g.room){
  const sys=g.systems[room], onsite=g.rigs.filter(x=>x.room===room), clients=roomContracts(g,room);
  const hall=isHall(g,room), placed=hall?infrastructureCapacity(g,room):null;
  const source=placed?Array.from(placed.zones??[]).map((z,i)=>({zone:z.zone??i,...z})):
    [{zone:0,feed:isBedroom(g,room)?1.10+(sys.homePower??0)*1.5:2.55,cool:isBedroom(g,room)?.80+(sys.homePower??0)*1.5:1+sys.cool*2.35,net:1,ups:0}];
  if(!source.length)source.push({zone:0,feed:0,cool:0,net:0,ups:0});
  const allZones=new Set([...source.map(z=>z.zone),...onsite.map(r=>rackZone(g,r)),...clients.map(contractZone)]);
  let zones=Array.from(allZones).sort((a,b)=>a-b).map(zone=>{
    const cap=source.find(z=>z.zone===zone)??{zone,feed:0,cool:0,net:0,ups:0};
    const scope=clients.filter(c=>contractZone(c)===zone);
    const reservedKw=sum(scope,c=>offerFor(c).kw||0);
    const reservedNet=sum(scope,c=>offerFor(c).net||0)+roomModels(g,room).filter(m=>rackZone(g,g.rigs.find(r=>r.id===m.ids[0])||{room})===zone).length;
    const facilityDraw=hall?equipmentOverhead(sys.units.filter(u=>(u.zone??0)===zone)).drawKw:0;
    return {...cap,zone,facilityDraw,feed:cap.feed||0,cool:cap.cool||0,net:cap.net||0,ups:cap.ups||0,reservedKw,reservedNet,
      kw:reservedKw+(zone===0?garageClientDraw(g,room):0)+sum(onsite.filter(r=>rackZone(g,r)===zone),r=>watts(g,r))};
  });
  const line=providerStatus(g,room);
  zones=capProviderZones(zones,line.limit);
  const held=clients.some(c=>c.key==='room')?Array.from({length:slotCount(g,room)},(_,i)=>i):clients.flatMap(c=>c.legacySlots??[]);
  return {zones,kw:sum(zones,z=>z.kw),feed:sum(zones,z=>z.feed),cool:sum(zones,z=>z.cool),net:sum(zones,z=>z.net),
    reservedKw:sum(zones,z=>z.reservedKw),reservedNet:sum(zones,z=>z.reservedNet),
    reservedSlots:held.length,held,used:hall?sys.units.filter(u=>u.slot>=0).length:onsite.length,up:sys.power};
}
function log(g,label,amount,bucket=null){
  const row=bucket===null?null:g.ledger.find(r=>r.label===label&&r.hour===bucket);
  if(row)row.sum+=amount;
  else g.ledger.unshift({label,sum:amount,hour:bucket??g.hour});
  if(g.ledger.length>110)g.ledger.length=110;
}
const category=(label,amount)=>{
  if(label==='Продажа BTC')return 'mining';
  if(label?.startsWith('Аренда:')||label?.startsWith('Оплата:'))return 'rental';
  if(label?.startsWith('Штраф'))return 'penalty';
  if(label==='Запросы к модели'||label==='Подписки на модель')return 'api';
  if(label?.startsWith('Электричество'))return 'electricity';
  if(label==='Аренда помещения')return 'premises';
  if(label==='Замена вентилятора видеокарты'||label==='Обслуживание'||label?.startsWith('Запчасть:')||label?.startsWith('Ремонт:'))return 'maintenance';
  if(label?.startsWith('Датасет'))return 'data';
  if(label?.startsWith('Интернет:'))return 'other';
  if(label?.startsWith('Кредит')||label?.startsWith('Погашение'))return 'loan';
  return amount>=0?'resale':'capital';
};
function economic(g,amount,label,bucket=null){
  if(!amount)return;
  const line=category(label,amount);
  if(['mining','rental','api'].includes(line))g.operations[line==='api'?'ai':line].income+=amount;
  if(line==='data')g.operations.ai.inputs-=amount;
  if(line==='penalty'&&amount<0)g.operations.rental.penalty-=amount;
  if(amount>0)g.totals.revenue+=amount;else g.totals.costs-=amount;
  record(g,line,amount);
  if(label)log(g,label,amount,bucket);
}
function internetHooks(g){
  return networkHooks(g,{cash:(amount,label,bucket)=>cash(g,amount,label,bucket),
    main:(amount,label)=>economic(g,amount,label)});
}
function cash(g,amount,label,bucket=null){
  if(!amount)return;
  const type=category(label,amount);
  const route=type==='electricity'&&amount<0?'utility':type==='rental'&&amount>0?'payout':null;
  const wallet=route?splitCash(g,amount,label,route,internetHooks(g)):amount;
  g.cash+=wallet;
  netJournal(g,'wallet',wallet,label,'',bucket);
  economic(g,amount,label,bucket);
}
function garageHooks(g,powered){
  return {
    credit:(amount,label)=>cash(g,amount,label),
    log:(label,amount=0)=>log(g,label,amount),
    mail:message=>postWorldMail(g,message),
    powered
  };
}
function idle(g,ids){for(const rig of g.rigs)if(ids.includes(rig.id))rig.mode='idle';}
function selectGPU(g,ids,minVram=1){
  if(!Array.isArray(ids)||ids.length===0||new Set(ids).size!==ids.length)return null;
  const picked=ids.map(id=>g.rigs.find(r=>r.id===id));
  if(!picked.every(r=>r&&!dayContractBusy(g,r.id)&&!maintenanceLocked(g,r.id)&&!maintenanceOffline(g,r.id)&&!workshopReservations(g,r.id).busy&&r.room===g.room&&rigSpec(g,r).vram>=minVram&&!r.tripped&&['idle','mine'].includes(r.mode)))return null;
  if(new Set(picked.map(r=>rackZone(g,r))).size!==1)return null;
  return picked;
}
function powerCheck(g,picked,needNetwork=false){
  if(!g.systems[g.room].power)return 'Включи питание.';
  if(isHall(g)&&picked.some(r=>!rigConnected(g,r,needNetwork)))return 'Подключи стойку к группе с питанием'+(needNetwork?' и сетью.':'.');
  const current=roomLoad(g), zone=rackZone(g,picked[0]??{room:g.room});
  const cap=current.zones.find(z=>z.zone===zone);
  const extra=sum(picked,r=>r.mode==='idle'?rigSpec(g,r).kw-idleDraw(g,r):0);
  if(!cap||cap.kw+extra>cap.feed+1e-8)return 'На вводе этой группы не хватает мощности.';
  if(isHall(g)&&cap.cool<=0)return 'Установи охладитель в этот контур, прежде чем запускать оборудование.';
  if(needNetwork&&cap.reservedNet+1>cap.net)return 'В этой группе нет свободной сети.';
  return null;
}
function pass(g,offer,picked,mounts){
  const wantedZone=picked.length?rackZone(g,picked[0]):mounts.length?unitsOf(g).find(u=>u.id===mounts[0].rack)?.zone??0:0;
  const zones=roomLoad(g).zones, zone=zones.find(z=>z.zone===wantedZone);
  if(offer.key==='room'){
    if(!g.systems[g.room].power)return {error:'Включи питание зала перед передачей арендатору.'};
    if(g.rigs.some(r=>r.room===g.room)||roomContracts(g).length)return {error:'Для аренды всего зала вынеси своё оборудование и дождись других договоров.'};
    const combined=zones.find(z=>z.feed>=offer.kw&&z.cool>=offer.kw&&z.net>=offer.net);
    if(!combined)return {error:'Для аренды зала нужна группа с питанием, охлаждением и сетью под нагрузку клиента.'};
    return {zone:combined.zone};
  }
  if(!zone)return {error:'Укажи подключённую группу.'};
  const power=zone.kw+(offer.kw||0)+sum(picked,r=>r.mode==='idle'?rigSpec(g,r).kw-idleDraw(g,r):0);
  if(!g.systems[g.room].power||power>zone.feed+1e-8||power>zone.cool+1e-8||zone.reservedNet+(offer.net||0)>zone.net)
    return {error:'Для SLA не хватает питания, охлаждения или сети в этой группе.'};
  return {zone:wantedZone};
}
function reserveContract(g,a){
  if(!isHall(g))return 'Договоры доступны в машинном зале.';
  let offer;
  if(a.offerId){
    const proposal=negotiate(g,a.offerId,a.terms||{});
    if(proposal.status!=='accepted')return proposal.reason??'Предложение не принято.';
    offer=proposal.offer;
  } else return 'Выбери актуальное предложение.';
  if(roomContracts(g).some(c=>c.key==='room'||c.offer?.id===offer.id))return 'Часть мощностей уже зарезервирована этим договором.';
  const selected=offer.key==='gpu'?selectGPU(g,a.ids||[],offer.vram):[];
  if(!selected||offer.key==='gpu'&&selected.length!==(offer.gpus??1))return 'Выбери нужное число свободных GPU в одной группе.';
  if(selected.some(r=>!rigConnected(g,r,true)))return 'Подключи выбранные стойки к сети и вводу.';
  const wanted=offer.key==='colo'?Math.max(1,offer.u||offer.slots||4):0;
  let mounts=[], cap;
  if(wanted){
    for(const zone of [0,1,2]){
      const trial=planColocation(g,{quantity:offer.quantity??1,size:8,zone,gearSizes:gearTable(g)});
      if(!trial)continue;
      cap=pass(g,offer,selected,trial.mounts);
      if(!cap.error){mounts=trial.mounts;break;}
    }
    if(!mounts.length)return cap?.error??'Нет нужных свободных блоков по 8U в одной группе.';
  } else cap=pass(g,offer,selected,mounts);
  if(cap.error)return cap.error;
  for(const rig of selected)rig.mode='rent';
  g.contracts.push({id:offer.id,key:offer.key,offer,zone:cap.zone,room:g.room,ids:selected.map(r=>r.id),mounts,elapsed:0,down:0});
  log(g,'Подписан договор: '+offer.name,0);g.marks.rented=true;return null;
}
function planEnterpriseLeg(g,room,offer,ids){
  const fail=(error,candidates=[])=>({error,leg:null,candidates});
  if(!isHall(g,room))return fail('Выбери машинный зал.');
  if(roomContracts(g,room).some(c=>c.key==='room'))return fail('Зал целиком передан другому клиенту.');
  if(!g.systems[room].power)return fail('Включи питание площадки.');
  if(g.contracts.length>68)return fail('Нет места для новых договоров.');
  const scope={...g,room};
  const conditions=liveRoomStatus(g,room);
  const allowed=zone=>conditions.find(z=>z.zone===zone&&z.ups>=offer.ups&&z.online&&z.network&&z.roomTemp<56);
  if(!conditions.some(z=>z.ups>=offer.ups))
    return fail('Добавь ИБП с резервом '+offer.ups+' ч в рабочий контур.');
  const makeLeg=(zone,selected=[],mounts=[],candidates=[])=>({error:null,candidates,
    leg:{id:offer.id,key:offer.key,offer,room,zone,ids:selected.map(r=>r.id),mounts,elapsed:0,down:0}});
  if(offer.key==='gpu'){
    const candidates=g.rigs.filter(r=>r.room===room&&allowed(rackZone(g,r))&&rigConnected(g,r,true)&&
      !r.tripped&&!maintenanceLocked(g,r.id)&&!maintenanceOffline(g,r.id)&&['idle','mine'].includes(r.mode)&&rigSpec(g,r).vram>=offer.vram).map(r=>r.id);
    const selected=selectGPU(scope,ids,offer.vram);
    if(!selected||selected.length!==offer.gpus||!selected.every(r=>candidates.includes(r.id)))
      return fail('Выбери '+offer.gpus+' свободный GPU от '+offer.vram+' ГБ с подключёнными питанием, сетью и ИБП.',candidates);
    const cap=pass(scope,offer,selected,[]);
    if(cap.error)return fail(cap.error,candidates);
    const zone=allowed(cap.zone);
    if(zone.reservedNet+offer.net>zone.netAvailable||zone.kw+sum(selected,r=>r.mode==='idle'?rigSpec(g,r).kw-idleDraw(g,r):0)>zone.cooling+1e-8)
      return fail('В рабочем контуре сейчас не хватает охлаждения или полосы сети.',candidates);
    return makeLeg(cap.zone,selected,[],candidates);
  }
  let error='Не хватает свободных блоков по 8U в контуре с работающими сетью, питанием, охлаждением и ИБП.';
  for(const z of conditions){
    if(!allowed(z.zone))continue;
    const trial=planColocation(g,{room,quantity:offer.quantity,size:8,zone:z.zone,gearSizes:gearTable(g)});
    if(!trial)continue;
    const cap=pass(scope,offer,[],trial.mounts);
    if(cap.error){error=cap.error;continue;}
    if(z.reservedNet+offer.net>z.netAvailable||z.kw+offer.kw>z.cooling+1e-8){
      error='В рабочем контуре сейчас не хватает охлаждения или полосы сети.';continue;
    }
    return makeLeg(z.zone,[],trial.mounts);
  }
  return fail(error);
}
function health(g,leg,roomStatus,efficiency){
  const sys=g.systems[leg.room], mode=sys.dispatchControl?.mode;
  let zones=roomStatus?.[leg.room];
  if(!zones){
    const physical=liveRoomStatus(g,leg.room);
    zones=(mode&&mode!=='off'||electricalPower(sys).enabled)?workAllocation(g,leg.room,physical,roomWorkloads(g,leg.room,market(g)),nextIncident(g,leg.room)).zones:physical;
  }
  const zone=zones.find(z=>z.zone===contractZone(leg));
  const spec=offerFor(leg);
  const assignment=zone?.controlled?zone.workloads.find(w=>w.id===leaseWorkId(leg)):null;
  return Boolean((!zone?.controlled||assignment?.state==='served')&&zone?.online&&zone.network&&zone.roomTemp<56&&zone.ups>=(spec.ups??0)&&
    leg.ids.every(id=>efficiency?(efficiency.get(id)||0)>.74:!g.rigs.find(r=>r.id===id)?.tripped&&!maintenanceOffline(g,id)));
}
const enterpriseHooks={ plan:planEnterpriseLeg, healthy:health, cash, log,
  reserve:(g,leg)=>{for(const r of g.rigs)if(leg.ids.includes(r.id))r.mode='rent';},
  release:(g,leg)=>idle(g,leg.ids) };
export function previewEnterprise(g,args={}){return previewProgram(g,args,enterpriseHooks);}
export function previewServiceContract(g,args={}){return previewSpecial(g,args,enterpriseHooks);}

function maintenanceHooks(g){
  return {
    gear:gearTable(g),
    cash:(amount,label)=>cash(g,amount,label),
    log:(label,amount)=>log(g,label,amount),
    sameZone:(source,target)=>source.room===target.room&&rackZone(g,source)===rackZone(g,target),
    available:rig=>{
      const zone=liveRoomStatus(g,rig.room).find(z=>z.zone===rackZone(g,rig));
      if(electricalPower(g.systems[rig.room]).enabled&&maintenanceWarm(g,rig.id))
        return dispatchStatus(g,rig.room).electrical?.eligibleTaskIds.includes('warm:'+rig.id)??false;
      return Boolean(zone?.mains&&zone.powerOn&&zone.cooling>0&&(!isHall(g,rig.room)||rigConnected(g,rig,true)));
    },
    fits:(source,target)=>{
      const zone=liveRoomStatus(g,source.room).find(z=>z.zone===rackZone(g,source));
      if(!zone?.powerOn||!zone.mains||zone.cooling<=0||zone.netAvailable<zone.reservedNet)return false;
      const demand=zone.kw-(source.mode==='idle'?.023:rigSpec(g,source).kw)+rigSpec(g,target).kw-.023;
      return demand<=zone.feed+1e-8&&demand<=zone.cooling+1e-8;
    },
  };
}
export function previewMaintenance(g,args){return maintenancePreview(g,args,maintenanceHooks(g));}
export {maintenanceCondition,maintenanceLocked};
export function maintenanceOffline(g,id){
  const rig=g.workshop?g.rigs.find(r=>r.id===id):null;
  return Boolean(rig?.serviceUntil>g.hour+1e-8)||partOffline(g,id);
}
function workshopContractHooks(g){
  return {...enterpriseHooks,
    profile:(game,id)=>{
      const r=game.rigs.find(r=>r.id===id);
      if(!r?.kind.startsWith('workshop-'))return null;
      const spec=rigSpec(game,r);
      return spec?{id:r.id,room:r.room,...spec}:null;
    },
    plan:(game,profile,offer)=>{
      if(profile.room!==game.room)return {error:'Перейди на площадку готовой сборки.'};
      const r=game.rigs.find(r=>r.id===profile.id);
      if(!isHall(game,profile.room)||!r||r.mode!=='idle'||dayContractBusy(game,r.id)||maintenanceLocked(game,r.id)||maintenanceOffline(game,r.id))
        return {error:'Нужен свободный подключённый сервер в машинном зале.'};
      const z=liveRoomStatus(game,r.room).find(z=>z.zone===rackZone(game,r));
      if(!z?.online||!rigConnected(game,r,true)||z.reservedNet+offer.net>z.netAvailable||
        z.kw+profile.kw-.023>Math.min(z.feed,z.cooling)+1e-8)
        return {error:'Сборке и заказу сейчас не хватает питания, охлаждения или сети.'};
      return {leg:{id:offer.id,key:'gpu',offer,room:r.room,zone:rackZone(game,r),ids:[r.id],mounts:[],elapsed:0,down:0}};
    },
    storageReady:(game,id,{network=false}={})=>{
      const r=game.rigs.find(x=>x.id===id);
      if(!r||r.tripped||maintenanceOffline(game,id))return false;
      const zone=liveRoomStatus(game,r.room).find(row=>row.zone===rackZone(game,r));
      return Boolean(zone?.online&&(!network||zone.network&&zone.netAvailable>0));
    }
  };
}
export function previewWorkshopLease(g,args){return previewWorkshopContract(g,args,workshopContractHooks(g));}
export function inspectWorkshopStorage(g,id){return workshopStorageStatus(g,id,workshopContractHooks(g));}
function workshopHooks(g,free=false){
  const charge=(amount,label)=>cash(g,amount,label);
  const scope=()=>g.stage?2:garageUnlocked(g)?1:0;
  const install=(_game,build,spec,args)=>{
    const hall=isHall(g), room=g.room;
    if(free){
      if(spec.u>0||!args.placement||!isFloorSlot(args.slot)||g.rigs.some(r=>r.room===room&&r.slot===args.slot))return {error:'Эта сборка требует установки в стойку или свободного места.'};
      const id=g.nextId++;
      g.rigs.push({id,room,slot:args.slot,kind:'workshop-'+build.id,buildId:build.id,mode:'idle',temp:23,tripped:false,placement:args.placement});
      g.marks.bought=true;return {rigId:id};
    }
    if(Boolean(spec.u>0)!==hall)return {error:hall?'Для стойки нужно рэковое шасси.':'Шасси для стойки можно установить только в машинном зале.'};
    const slot=args.slot??0;
    let mount={slot};
    if(hall){
      mount=rackMount(g,{rack:args.rack,slot,u:args.u,size:spec.u,gearSizes:gearTable(g)});
      if(mount.error)return {error:mount.error};
    }else if(!Number.isInteger(slot)||slot<0||slot>=slotCount(g)||g.rigs.some(r=>r.room===room&&r.slot===slot)){
      return {error:'Выбери свободное место в комнате или гараже.'};
    }
    if(!hall){
      const collision=checkLegacyClear(g,room,'rig',{id:-1,room,slot:mount.slot,kind:spec.renderKind});
      if(collision)return {error:collision};
    }
    const id=g.nextId++;
    g.rigs.push({id,room,slot:mount.slot,kind:'workshop-'+build.id,buildId:build.id,mode:'idle',temp:23,tripped:false,
      ...(hall?{rack:mount.rack,u:mount.u}:{})});
    g.marks.bought=true;
    return {rigId:id};
  };
  const guard=(rigId)=>{
    const r=g.rigs.find(r=>r.id===rigId);
    if(!r||r.room!==g.room)return 'Переключись на площадку этой сборки.';
    if(r.mode!=='idle'||dayContractBusy(g,r.id)||maintenanceLocked(g,r.id)||maintenanceOffline(g,r.id))
      return 'Сначала останови нагрузку и дождись конца обслуживания; действующий договор нельзя снять.';
    if(workshopReservations(g,rigId).locked)return 'Сохрани или удали данные тома и завершённые резервы перед разборкой.';
    return null;
  };
  const preserveWear=(build,id)=>{
    const storage=inspectWorkshopStorage(g,id);
    if(storage)build.driveWear=storage.drives.map(drive=>drive.wear);
  };
  return {level:scope(),charge,onInstalled:(_game,build)=>seedWorkshopWear(g,workshopContractHooks(g).profile(g,build.rigId),build.driveWear),log:(label,amount)=>log(g,label,amount),install,
    uninstall:(_game,_build,rig)=>{
      const error=guard(rig?.id);if(error)return error;
      preserveWear(_build,rig.id);
      if(!forgetWorkshopHardware(g,rig.id))return 'Данные ещё зарезервированы.';
      g.rigs=g.rigs.filter(r=>r.id!==rig.id);return null;
    },
    resize:(_game,build,spec,args)=>{
      const rigId=build.rigId;
      const error=guard(rigId);if(error)return error;
      const r=g.rigs.find(r=>r.id===rigId);
      const edited=workshopQuote(g,args.config,args.presetId,build.config).config;
      const changed=edited&&JSON.stringify(edited)!==JSON.stringify(build.config);
      const finish=()=>{
        preserveWear(build,rigId);
        forgetWorkshopHardware(g,rigId);
        if(changed){
          r.serviceUntil=g.hour+.5;
          log(g,'Проверка после замены · 30 мин: '+build.name,0);
        }
        return null;
      };
      if(!r.rack)return spec.u>0?'Это шасси нужно ставить в стойку.':finish();
      const check=rackMount({...g,rigs:g.rigs.filter(item=>item!==r)},
        {rack:r.rack,room:r.room,u:r.u,size:spec.u,gearSizes:gearTable(g)});
      return check.error??finish();
    }
  };
}
function checkLegacyClear(g,room,type,entity){
  const sys=g.systems[room];
  const customRigs=g.rigs.filter(r=>r.room===room&&r.placement&&!r.rack&&!(type==='rig'&&r.id===entity.id));
  const customUnits=(sys.units??[]).filter(u=>u.placement&&!(type==='unit'&&u.id===entity.id));
  if(!sys.furniture&&!customRigs.length&&!customUnits.length)return null;
  const {placement:ignored,...anchor}=entity;
  const at=legacyPlacement(g,anchor,room,type);
  if(!at)return null;
  const trial={...g,rigs:[...customRigs,...(type==='rig'?[anchor]:[])],systems:g.systems.map((s,i)=>i!==room?s:
    Array.isArray(s.units)?{...s,units:[...customUnits,...(type==='unit'?[anchor]:[])]}:s)};
  const probe=previewFreePlacement(trial,{type,id:anchor.id,kind:anchor.kind,room,...at,support:at.surface,quick:true,restoreLegacy:true});
  return probe.ok?null:probe.error;
}
function installFreeUnit(g,placement,args){
  for(let slot=0;slot<slotCount(g);slot++){
    const a={kind:args.kind,variant:args.variant,zone:args.zone??0,slot,rotation:((Math.round(placement.yaw/(Math.PI/2))%4)+4)%4,proceed:true};
    const probe=previewInfrastructure(g,'build',a);
    if(!probe.unit)continue;
    if(probe.error)return probe.error;
    if(probe.impact?.contracts?.length)return 'Изменение затронет действующие договоры.';
    const error=applyInfrastructure(g,'build',a,(amount,label)=>cash(g,amount,label||'Инфраструктура'));
    if(error)return error;
    g.systems[g.room].units.find(u=>u.id===probe.unit.id).placement=placement;
    return null;
  }
  return 'Достигнут предел инженерных модулей этой площадки или нет совместимого контура.';
}
function freeGameHooks(g){
  return {rigs,rigLocked:id=>dayContractBusy(g,id)||maintenanceLocked(g,id)||workshopReservations(g,id).locked,
    cash:(amount,label)=>cash(g,amount,label),installUnit:(placement,args)=>installFreeUnit(g,placement,args),
    workshopSpec:id=>{const build=g.workshop?.builds.find(x=>x.id===Number(id)&&x.rigId===null);return build?workshopBuildSpec(build):null;},
    installWorkshop:(id,slot,placement)=>dispatchWorkshop(g,'workshopInstall',{id,slot,placement},workshopHooks(g,true))};
}
function installStandardRig(g,a,paid){
  const hall=isHall(g);
  const offer=rigs[a.kind];
  if(!own(rigs,a.kind)||offer.hall&&!hall)return 'Это оборудование доступно в машинном зале.';
  const price=paid??offer.price;
  if(g.cash<price)return 'Не хватает денег.';
  let mount={slot:a.slot};
  if(hall){
    if(roomContracts(g).some(c=>c.key==='room'))return 'Зал целиком передан арендатору.';
    mount=rackMount(g,{rack:a.rack,slot:a.slot,u:a.u,size:offer.u,gearSizes:gearTable(g)});
    if(mount.error)return mount.error;
  }else if(!Number.isInteger(a.slot)||a.slot<0||a.slot>=slotCount(g)||g.rigs.some(x=>x.room===g.room&&x.slot===a.slot))return 'Выбери свободное место.';
  if(!hall){
    const collision=checkLegacyClear(g,g.room,'rig',{id:-1,room:g.room,slot:mount.slot,kind:a.kind});
    if(collision)return collision;
  }
  cash(g,-price,offer.name);
  g.rigs.push({id:g.nextId++,kind:a.kind,slot:mount.slot,room:g.room,mode:'idle',temp:23,tripped:false,...(hall?{rack:mount.rack,u:mount.u}:{})});
  g.marks.bought=true;return null;
}
function benchMetricsSpec(g,rig){
  const gear=rigSpec(g,rig),build=g.workshop?.builds.find(b=>b.rigId===rig.id);
  if(!build)return gear;
  const kits=build.config.ram.map(id=>workshopParts[id]).filter(Boolean);
  return {...gear,memoryMHz:Math.min(...kits.map(k=>k.speed)),memoryChannels:Math.min(2,sum(kits,k=>k.modules))};
}
function benchEligible(g,rig){
  return !dayContractBusy(g,rig.id)&&!maintenanceLocked(g,rig.id)&&!maintenanceOffline(g,rig.id)&&!workshopReservations(g,rig.id).locked&&!usedGpuLocks(g,rig.id)&&!rig.tripped;
}
function benchPower(g,rig){
  if(!g.systems[rig.room].power)return 'Включи питание площадки.';
  if(isHall(g)&&!rigConnected(g,rig,false))return 'Подключи стойку к питанию.';
  return null;
}
export function dispatch(g,action,a={}){
  const scenarioLimit=oldHallRestriction(g,action,a)||challengeRestriction(g,action,a);
  if(scenarioLimit)return scenarioLimit;
  if(action==='displayBuy'||action==='displayEquip')return equipDisplay(g,a.id,action==='displayBuy',(v,label)=>cash(g,v,label));
  if(typeof action==='string'&&action.startsWith('bench'))return benchAction(g,action,a,{
    eligible:rig=>benchEligible(g,rig),power:rig=>benchPower(g,rig),gear:rig=>rigSpec(g,rig),log:(label,amount)=>log(g,label,amount)
  });
  if(typeof action==='string'&&action.startsWith('dayContract'))return dayContractAction(g,action,a,{
    gear:r=>rigSpec(g,r),eligible:r=>benchEligible(g,r),
    check:selected=>new Set(selected.map(r=>rackZone(g,r))).size>1?'Выбери серверы одного сетевого контура.':powerCheck(g,selected,true),
    cash:(amount,label)=>cash(g,amount,label),log:(label,amount)=>log(g,label,amount)
  });
  const rigOwner=action==='freeUndo'?g.freeUndo?.id:a.id;
  const protectedRig=id=>id!=null&&(benchBusy(g,id)||dayContractBusy(g,id));
  if(['mode','sellRig','moveRig','mountExisting','freeMove','freeUndo','scheduleMaintenance'].includes(action)&&
      [rigOwner,a.targetId].some(protectedRig))return 'Сборка занята тестом на «Стенде» или дневным контрактом.';
  if(['workshopVolume','workshopBackup','workshopRestore','workshopRebuild','workshopDropStorage','workshopSign'].includes(action)&&
      [a.rigId,a.targetId].some(protectedRig))return 'Сборка занята тестом на «Стенде» или дневным контрактом.';
  if(typeof action==='string'&&action.startsWith('usedGpu')){
    const prior=g.nextId;
    return usedGpuAction(g,action,{home:isBedroom(g),
      purchase:()=>({error:installStandardRig(g,{kind:'gpu-used',slot:0},0),id:prior}),
      canTest:id=>g.systems[g.room].power?powerCheck(g,g.rigs.filter(r=>r.id===id),false):'Сначала включи питание комнаты.',
      cash:(amount,label)=>cash(g,amount,label),note:label=>log(g,label,0)});
  }
  if(['mode','sellRig','moveRig','mountExisting','freeMove','freeUndo','scheduleMaintenance'].includes(action)&&
      usedGpuLocks(g,action==='freeUndo'?g.freeUndo?.id:a.id))
    return 'Сначала закончи диагностику видеокарты на домашнем столе.';
  if(typeof action==='string'&&action.startsWith('provider'))return changeProvider(g,action,a);
  if(freeActions.includes(action))return freeBuildAction(g,action,a,freeGameHooks(g));
  if(typeof action==='string'&&/^(client|career)/.test(action)){
    if(g.scenario||g.challenge)return 'Эта механика недоступна внутри отдельного испытания.';
    return action.startsWith('client')?garageClientAction(g,action,a,garageHooks(g)):
      careerAction(g,action,a,{cash:(amount,label)=>cash(g,amount,label)});
  }
  if(typeof action==='string'&&/^(shop|bank|world|netBookmark)/.test(action)){
    if(g.scenario||g.challenge)return 'В испытании интернет недоступен: действуют условия сценария.';
    return networkAction(g,action,a,internetHooks(g));
  }
  if(typeof action==='string'&&action.startsWith('workshop')){
    if(g.scenario||g.challenge)return 'В испытании доступно только исходное оборудование.';
    if(action==='workshopSign'){
      const error=signWorkshopContract(g,a,workshopContractHooks(g));
      const site=g.systems[g.room];
      if(!error&&(!site.dispatchControl||site.dispatchControl.mode==='off'))changeDispatch(site,'setDispatchMode',{mode:'manual'});
      return error;
    }
    if(['workshopVolume','workshopBackup','workshopRestore','workshopRebuild','workshopDropStorage'].includes(action)){
      const source=g.rigs.find(r=>r.id===a.rigId);
      if(!source||source.room!==g.room)return 'Перейди на площадку этой сборки.';
      if(!['workshopRebuild','workshopRestore'].includes(action)&&source.mode!=='idle')return 'Сначала останови работу устройства.';
      if(action==='workshopBackup'){
      const dest=g.rigs.find(r=>r.id===a.targetId);
      if(!dest||dest.mode!=='idle')return 'Для копии нужен другой свободный сервер.';
    }
    return workshopStorageAction(g,action,a,workshopContractHooks(g));
    }
    const hooks=workshopHooks(g);
    const tier=hooks.level;
    const locked=id=>workshopParts[id]?.level>tier;
    if(action==='workshopBuyPart'&&locked(a.id))return 'Этот компонент появится после открытия новой площадки.';
    if((action==='workshopBuild'||action==='workshopSwap')&&a.buyMissing===true){
      const prior=g.workshop?.builds.find(row=>action==='workshopSwap'&&row.id===Number(a.id));
      const quote=workshopQuote(g,a.config,a.presetId,prior?.config);
      if(quote.missing.some(item=>locked(item.id)))return 'Некоторые детали пока недоступны на этом этапе.';
    }
    const result=dispatchWorkshop(g,action,a,hooks);
    if(!result&&action==='workshopSwap'){
      const changed=g.workshop.builds.find(b=>b.id===Number(a.id));
      if(changed?.rigId)hooks.onInstalled(g,changed);
    }
    return result;
  }
  if((g.scenario||g.challenge)&&action==='specialSign')return 'В этом сценарии действует только исходный договор.';
  if(action==='oldHallSchedule')return scheduleOldHall(g,a);
  const sys=g.systems[g.room], hall=isHall(g), rig=g.rigs.find(x=>x.id===a.id&&x.room===g.room);
  if(['setPowerMode','assignPowerRack','setPowerLimit','setPowerPriority','installGenerator','armGenerator','refuelGenerator'].includes(action)){
    if(action==='setPowerPriority'&&a.priority!==null&&!roomWorkloads(g,g.room,market(g)).some(w=>w.id===a.id))
      return 'Эта задача не работает в выбранном зале.';
    const error=changePower(sys,action,a,{cash:g.cash,charge:(amount,label)=>cash(g,amount,label)});
    if(!error&&electricalPower(sys).enabled&&!sys.dispatchControl)changeDispatch(sys,'setDispatchMode',{mode:'manual'});
    return error;
  }
  if(['buyPart','scheduleMaintenance','cancelMaintenance'].includes(action))return dispatchMaintenance(g,action,a,maintenanceHooks(g));
  if(['sellRig','mode','moveRig','mountExisting'].includes(action)&&(maintenanceLocked(g,a.id)||workshopReservations(g,a.id).locked))
    return 'Устройство зарезервировано обслуживанием.';
  if(['sellUnit','moveUnit','routeUnit'].includes(action)&&g.rigs.some(r=>r.room===g.room&&r.rack===a.id&&(maintenanceLocked(g,r.id)||protectedRig(r.id))))
    return 'Сначала закончи обслуживание в этой стойке.';
  if(['build','moveUnit','rotateUnit','sellUnit','routeUnit'].includes(action)){
    if(roomContracts(g).some(c=>c.key==='room')&&action==='build')return 'Зал целиком передан арендатору.';
    const item=sys.units?.find(u=>u.id===a.id);
    if(action==='rotateUnit'&&item?.placement)return freeBuildAction(g,'freeMove',{type:'unit',id:item.id,...item.placement,
      yaw:a.rotation!==undefined?a.rotation*Math.PI/2:item.placement.yaw+Math.PI/2},freeGameHooks(g));
    if(action==='build'||action==='moveUnit'||action==='rotateUnit'){
      const preview=previewInfrastructure(g,action,a);
      if(preview.unit&&!preview.error){const collision=checkLegacyClear(g,g.room,'unit',preview.unit);if(collision)return collision;}
    }
    const error=applyInfrastructure(g,action,a,(amount,label)=>cash(g,amount,label||'Инфраструктура'));
    if(!error&&action==='moveUnit'){
      const moved=sys.units.find(u=>u.id===a.id);
      if(moved)delete moved.placement;
    }
    if(!error&&action==='sellUnit'&&sys.electricalPower?.racks[a.id])changePower(sys,'clearPowerRack',{id:a.id});
    if(!error&&action==='sellUnit'&&sys.airflow)sys.airflow.blanked=sys.airflow.blanked.filter(id=>id!==a.id);
    return error;
  }
  switch(action){
    case 'editFloorPlan':{
      const change=previewFloorPlan(g,a);
      if(change.error)return change.error;
      if(change.warmedContracts.length&&a.proceed!==true)return 'Температура у клиента может вырасти. Подтверди изменение.';
      sys.floorPlan=change.plan;
      if(change.activateAirflow)sys.airflow=sys.airflow?{...sys.airflow,enabled:true}:initialAirflow();
      if(change.price>0)cash(g,-change.price,a.vent==='return'?'Вытяжная решётка':'Приточная решётка');
      return null;
    }
    case 'campaignToggle':return setCampaignVisibility(g,a.on);
    case 'setDispatchMode':
    case 'setDispatchOrder':
    case 'setDispatchCap':return changeDispatch(sys,action,a);
    case 'airflowMode':
    case 'blankRack':
    case 'baffleAisle':{
      const change=previewTreatment(sys,action,a);
      if(change.error)return change.error;
      if(change.price>0&&g.cash<change.price)return 'Не хватает денег.';
      sys.airflow=change.config;
      if(change.price>0)cash(g,-change.price,action==='blankRack'?'Заглушки стойки':'Перегородка прохода');
      else log(g,a.on?'Учитываются потоки между стойками':'Геометрия воздушных потоков отключена',0);
      return null;
    }
    case 'buy':return installStandardRig(g,a);
    case 'moveRig':{
      const moving=g.rigs.find(r=>r.id===a.id&&!maintenanceOffline(g,r.id));
      if(!moving||rigSpec(g,moving).hall||isHall(g,moving.room)||!['idle','mine'].includes(moving.mode))return 'Между комнатой и гаражом переносится только свободное оборудование.';
      if(!Number.isInteger(a.room)||a.room<0||a.room>=g.rooms||isHall(g,a.room))return 'Выбери комнату или гараж.';
      if(!Number.isInteger(a.slot)||a.slot<0||a.slot>=slotCount(g,a.room)||g.rigs.some(r=>r.room===a.room&&r.slot===a.slot))return 'Выбери свободное место.';
      const collision=checkLegacyClear(g,a.room,'rig',{...moving,room:a.room,slot:a.slot});
      if(collision)return collision;
      Object.assign(moving,{room:a.room,slot:a.slot,mode:'idle'});
      delete moving.placement;
      if(g.freeUndo?.type==='rig'&&g.freeUndo.id===moving.id)delete g.freeUndo;
      log(g,'Перенос: '+rigSpec(g,moving).name,0);return null;
    }
    case 'mountExisting':{
      const moving=g.rigs.find(r=>r.id===a.id&&!maintenanceOffline(g,r.id));
      if(!moving||!isHall(g)||!rigSpec(g,moving).u||!['idle','mine'].includes(moving.mode))return 'Переносятся только свободные устройства или устройства в майнинге.';
      if(moving.room===g.room&&moving.rack===a.rack&&moving.u===a.u)return 'Устройство уже стоит здесь.';
      const list=g.rigs.filter(r=>r.id!==moving.id);
      const mount=rackMount({...g,rigs:list},{rack:a.rack,u:a.u,size:rigSpec(g,moving).u,gearSizes:gearTable(g)});
      if(mount.error)return mount.error;
      Object.assign(moving,{rack:mount.rack,slot:mount.slot,u:mount.u,room:g.room,mode:'idle'});
      delete moving.placement;
      if(g.freeUndo?.type==='rig'&&g.freeUndo.id===moving.id)delete g.freeUndo;
      log(g,'Перенос: '+rigSpec(g,moving).name,0);return null;
    }
    case 'mode':{
      if(!rig)return 'Выбери оборудование.';
      if(!['idle','mine'].includes(a.mode)||!['idle','mine'].includes(rig.mode))return 'Оборудование уже выделено задаче.';
      if(a.mode==='mine'){
        if(!(rigSpec(g,rig).rate>0))return 'У этой сборки нет ускорителя для майнинга.';
        if(rig.tripped||maintenanceOffline(g,rig.id))return 'Устройство остывает, неисправно или обслуживается.';
        const issue=powerCheck(g,[rig],hall);if(issue)return issue;
      }
      rig.mode=a.mode;return null;
    }
    case 'sellRig':{
      if(!rig||!['idle','mine'].includes(rig.mode))return 'Сначала освободи устройство от задачи.';
      if(rig.kind.startsWith('workshop-'))return 'Модульную сборку сначала сними на верстаке, затем продай детали.';
      cash(g,Math.round(rigSpec(g,rig).price*.60),'Продажа оборудования');
      g.rigs=g.rigs.filter(x=>x.id!==rig.id);return null;
    }
    case 'swap':
      if(g.alt<.01)return 'Пока нечего обменивать.';
      g.btc+=g.alt*market(g).altToBtc;log(g,'Обмен RCK на BTC',0);g.alt=0;return null;
    case 'sellCoins':
      if(g.btc<1e-8)return 'Нет BTC для продажи.';
      cash(g,g.btc*market(g).btc,'Продажа BTC');g.btc=0;g.marks.sold=true;observeCampaign(g);return null;
    case 'garage':
      if(garageUnlocked(g))return 'Гараж уже открыт.';
      if(!g.marks.sold)return 'Обменяй первую добычу на BTC и продай её, чтобы открыть гараж.';
      if(g.cash<garagePrice)return 'На гараж нужно '+garagePrice+' $.';
      cash(g,-garagePrice,'Открытие гаража');g.room=g.rooms++;g.systems.push({...freshRoom(),site:'garage'});observeCampaign(g);
      postWorldMail(g,{id:'garage-client-invite',title:'Первый заказ в гараже',body:'Студия ищет место для обработки архива. Сравни сроки и накопители до подписания.',page:'client',cta:'Открыть заказ',hour:g.hour});
      return null;
    case 'hall':
    case 'expand':{
      if(!garageUnlocked(g))return 'Сначала открой гараж.';
      if((action==='hall')===Boolean(g.stage)||g.rooms>=roomLimit(g))return 'Сейчас нельзя открыть ещё один зал этим способом.';
      const key=a.layout===undefined?'standard':a.layout;
      if(typeof key!=='string'||!own(hallLayouts,key))return 'Выбери доступный план зала.';
      const price=hallLayoutPrice(key,action==='expand');
      if(g.cash<price)return 'Нужно '+price+' $.';
      cash(g,-price,action==='hall'?'Открытие машинного зала':'Дополнительный зал');
      g.stage=1;g.room=g.rooms++;g.systems.push({...freshRoom(true),layout:key});return null;
    }
    case 'room':
      if(!Number.isInteger(a.room)||a.room<0||a.room>=g.rooms)return 'Такого зала нет.';
      g.room=a.room;return null;
    case 'power':
      sys.power=Boolean(a.on);log(g,sys.power?'Питание включено':'Питание отключено',0);return null;
    case 'homePower':{
      if(!isBedroom(g)||g.challenge||g.scenario)return 'Улучшение доступно только дома.';
      const level=sys.homePower??0;
      if(level>=3)return 'Достигнут предел домашнего ввода.';
      const price=homePowerPrice(g);
      if(g.cash<price)return 'Не хватает денег на модернизацию.';
      sys.homePower=level+1;cash(g,-price,'Питание и охлаждение комнаты');return null;
    }
    case 'upgrade':{
      if(isBedroom(g))return 'Улучшения охлаждения доступны в гараже.';
      if(hall||a.key!=='cool'||sys.cool>=3)return 'В зале улучшения размещаются в режиме «Стройка».';
      const price=upgradePrice(g,a.key);if(g.cash<price)return 'Не хватает денег на улучшение.';
      sys.cool++;cash(g,-price,'Охлаждение гаража');return null;
    }
    case 'contract':return reserveContract(g,a);
    case 'specialSign':{
      const error=signSpecial(g,a,enterpriseHooks);
      if(!error)for(const room of a.rooms){
        const site=g.systems[room];
        if(!site.dispatchControl||site.dispatchControl.mode==='off')changeDispatch(site,'setDispatchMode',{mode:'manual'});
      }
      return error;
    }
    case 'enterpriseSign':
    case 'enterpriseLaunch':
    case 'enterpriseHandover':
    case 'enterpriseCancel':return dispatchProgram(g,action,a,enterpriseHooks);
    case 'renewContract':{
      const contract=g.contracts.find(c=>c.room===g.room&&contractId(c)===a.offerId);
      if(!contract)return 'Договор уже закончился.';
      if(contract.enterpriseId||contract.specialId||contract.workshopId)return 'Управляй этой заявкой через многоэтапную программу.';
      if(!a.on){contract.renewal=false;return null;}
      const spec=offerFor(contract);
      if(spec.hours-contract.elapsed>Math.max(8,spec.hours/3))return 'Продление открывается к концу срока.';
      if(1-contract.down/spec.hours+1e-8<spec.sla)return 'Клиент не продлит договор: SLA уже нарушен.';
      contract.renewal=true;return null;
    }
    case 'endContract':{
      const contract=g.contracts.find(c=>c.room===g.room&&contractId(c)===a.offerId);
      if(!contract||!a.proceed)return 'Подтверди досрочное завершение.';
      if(contract.enterpriseId||contract.specialId||contract.workshopId)return 'Нельзя отдельно завершить площадку многоэтапной программы.';
      const spec=offerFor(contract), penalty=Math.round(spec.pay*.18);
      cash(g,-penalty,'Штраф: досрочный выход');idle(g,contract.ids);
      recordCampaignSettlement(g,{occurrence:campaignTerm(contract),clientId:knownClientId(spec),client:spec.client,paid:0,penalty,cancelled:true});
      g.contracts=g.contracts.filter(c=>c!==contract);return null;
    }
    case 'train':
    case 'deploy':
    case 'stopModel':
    case 'forgetModel':
    case 'issueKey':
    case 'revokeKey':
    case 'modelPricing':
      if(!hall&&['train','deploy'].includes(action))return 'Модели доступны в машинном зале.';
      return dispatchModel(g,action,a,{
        selectGPU:(ids,vram)=>selectGPU(g,ids,vram),
        checkPower:selected=>powerCheck(g,selected),
        checkNetwork:selected=>powerCheck(g,selected,true),
        cash:(...args)=>cash(g,...args),log:(...args)=>log(g,...args),idle:ids=>idle(g,ids)
      });
    case 'loan':
      if(!garageUnlocked(g))return 'Резервный кредит доступен после открытия гаража.';
      if(g.net?.banks?.loan?.amountCents>0)return 'У тебя уже оформлен банковский кредит.';
      if(g.loanUsed||g.cash>280)return 'Один резервный кредит на игру, доступен при кассе до 280 $.';
      g.loanUsed=true;g.loan={balance:loanTerms.principal*(1+loanTerms.rate),due:g.hour+loanTerms.duration};
      cash(g,loanTerms.principal,'Кредит: резерв');return null;
    case 'repay':
      if(!g.loan?.balance||g.cash<=0)return 'Нет долга или свободных денег.';
      repay(g,Math.min(g.cash,g.loan.balance));return null;
    default:return 'Неизвестное действие.';
  }
}
function repay(g,amount){
  cash(g,-amount,'Погашение кредита',Math.floor(g.hour));
  g.loan.balance-=amount;if(g.loan.balance<1e-8)g.loan=null;
}
export function nextIncident(g,room=g.room){
  if(!isHall(g,room))return null;
  const custom=challengeIncident(g,room);
  if(custom!==undefined)return custom;
  const seq=[{start:66,type:'grid',length:2},{start:114,type:'cool',length:2},{start:162,type:'net',length:2}];
  const cycle=180,base=Math.floor(g.hour/cycle);
  const periodic=[...new Set([Math.max(0,base-1),base,base+1])].flatMap(c=>seq.map(e=>({...e,start:e.start+c*cycle+room*3,length:e.type==='grid'&&c%2===1?5:e.length})));
  return [...periodic,dayContractIncident(g,room)].filter(e=>e&&e.start+e.length>g.hour).sort((a,b)=>a.start-b.start)[0]??null;
}
function incidentAt(g,room){
  const issue=nextIncident(g,room);
  return issue&&issue.start<=g.hour?issue.type:null;
}
function physicalStatus(g,room,problem,chargeFor=0){
  const sys=g.systems[room], load=roomLoad(g,room), line=providerStatus(g,room);
  const standby=roomContracts(g,room).filter(c=>enterpriseStandby(g,c));
  return load.zones.map(z=>{
    const resting=standby.filter(c=>contractZone(c)===z.zone);
    const standbyKw=sum(resting,c=>offerFor(c).kw??0);
    const standbyNet=sum(resting,c=>offerFor(c).net??0);
    const demandKw=z.kw-standbyKw;
    const reserve=Math.min(z.ups,(sys.backups?.[z.zone]??z.ups)+chargeFor);
    const mains=problem!=='grid'||reserve>1e-8;
    const online=sys.power&&mains&&z.feed>0&&demandKw<=z.feed+1e-8;
    const cooling=z.cool*(problem==='cool'?.32:1);
    const netAvailable=problem==='net'?(line.active?z.net*line.active.backup:Math.floor(z.net*.25)):z.net;
    const network=netAvailable>=z.reservedNet-standbyNet&&(line.limit===null||netAvailable>0);
    return {...z,online,cooling,network,netAvailable,mains,reserve,standbyKw,onBackup:problem==='grid',
      powerOn:sys.power,roomTemp:22+Math.max(0,demandKw-cooling)*65};
  });
}
export function liveRoomStatus(g,room=g.room){
  return physicalStatus(g,room,incidentAt(g,room));
}
const leaseWorkId=c=>'contract:'+(contractId(c)??c.key);
const campaignTerm=c=>c.room+':'+leaseWorkId(c)+':term:'+(c.term??0);
function roomWorkloads(g,room,prices){
  const hardware=g.rigs.filter(r=>r.room===room), byId=new Map(hardware.map(r=>[r.id,r]));
  const jobs=[];
  const profile=ids=>{
    const equipment=ids.map(id=>byId.get(id)).filter(Boolean);
    return {kw:sum(equipment,r=>watts(g,r)),compute:sum(equipment,r=>rigSpec(g,r).compute),
      tripped:equipment.some(r=>r.tripped),maintenance:equipment.some(r=>maintenanceOffline(g,r.id))};
  };
  const add=job=>jobs.push({seq:jobs.length,tenantKw:0,opportunity:0,...job});
  for(const c of roomContracts(g,room)){
    if(enterpriseStandby(g,c))continue;
    const spec=offerFor(c), drawn=profile(c.ids);
    add({id:leaseWorkId(c),rack:c.mounts?.[0]?.rack,auxLoads:tenantPowerLoads(spec.kw??0,c.mounts),category:c.specialId?.endsWith(':batch')?'training':c.enterpriseId||c.specialId||c.workshopId?'project':'rental',zone:contractZone(c),
      label:spec.name,rigIds:c.ids,kw:drawn.kw+(spec.kw??0),tenantKw:spec.kw??0,net:spec.net??0,
      requiresNetwork:!c.specialId?.endsWith(':batch'),tripped:drawn.tripped,maintenance:drawn.maintenance});
  }
  for(const m of roomModels(g,room)){
    const spec=models[m.key], drawn=profile(m.ids);
    add({id:'model:'+m.id,category:'api',zone:rackZone(g,byId.get(m.ids[0])??{room}),
      label:spec.name,rigIds:m.ids,kw:drawn.kw,net:m.net??1,requiresNetwork:true,tripped:drawn.tripped,maintenance:drawn.maintenance,
      opportunity:Math.min(drawn.compute*32,spec.demand*m.score/86)*spec.price});
  }
  for(const r of hardware){
    const gear=rigSpec(g,r), local={id:'rig:'+r.id,zone:rackZone(g,r),label:gear.name,rigIds:[r.id],kw:watts(g,r),net:0,tripped:r.tripped,maintenance:maintenanceOffline(g,r.id)};
    if(electricalPower(g.systems[room]).enabled&&maintenanceWarm(g,r.id)){
      const job=g.maintenance.jobs.find(j=>j.targetId===r.id&&j.phase==='warming');
      add({...local,id:'warm:'+r.id,kw:.023,category:job.ownerKind==='contract'?'rental':'api',
        label:'Подготовка резерва · #'+r.id,warm:true,requiresNetwork:false});
    }
    if(storageWorking(g,r))add({...local,id:'storage:'+r.id,kw:watts(g,r),category:'api',
      label:'Том и копии · '+gear.name,requiresNetwork:workshopReservations(g,r.id).networkBusy,net:workshopReservations(g,r.id).networkBusy?1:0,storage:true});
    if(r.mode==='bench')add({...local,id:'bench:'+r.id,category:'mining',requiresNetwork:false,label:'Стенд · '+gear.name});
    if(r.mode==='train')add({...local,category:'training',requiresNetwork:false});
    if(r.mode==='mine'){
      const rate=gear.rate/prices.difficulty*(r.kind==='asic'?.0000176:prices.altToBtc)*prices.btc;
      add({...local,category:'mining',requiresNetwork:true,opportunity:rate});
    }
  }
  for(const entry of dayContractWorkloads(g,room,r=>{
    const gear=rigSpec(g,r);
    return {zone:rackZone(g,r),label:gear.name,rigIds:[r.id],kw:watts(g,r),net:0,tripped:r.tripped,maintenance:maintenanceOffline(g,r.id)};
  }))add(entry);
  return jobs;
}
export function outageElectrical(event){
  const grid=event?.type==='grid';
  return {gridAvailable:!grid||event.length<=2,failedCircuits:grid&&event.length<=2?['A']:[]};
}
function workAllocation(g,room,natural,tasks,event,{step=.125,forecast=false}={}){
  const sys=g.systems[room], config=dispatchConfig(sys), circuit=electricalPower(sys);
  if(!circuit.enabled){
    const managed=config.mode!=='off';
    return {electrical:null,managed,zones:sys.dispatchControl?allocateDispatch(config,natural,tasks,{step,forecast})
      .map(z=>({...z,controlled:managed})):natural};
  }
  const activeEvent=event&&(forecast||g.hour>=event.start)?event:null;
  const installedKw=sum(natural,z=>z.feed);
  const preference=config.mode==='off'?{...config,mode:'manual',waiting:{}}:config;
  const artificial=natural.map(z=>({...z,feed:installedKw+1,mains:true,online:sys.power,onBackup:false,
    controlCapKw:Math.max(0,Math.min(z.cooling,((circuit.limits.shared??installedKw)-.07)/1.26))}));
  const priority=circuit.priorities;
  const gearById=new Map(g.rigs.filter(r=>r.room===room).map(r=>[r.id,r]));
  const blocked=new Map(), facility=natural.filter(z=>z.feed>0);
  const sources={installedKw,step,order:config.order,loadFactor:1.26,
    overheadKw:sum(facility,z=>.07+z.ups*.01+z.facilityDraw),
    upsCapacityKWh:sum(natural,z=>z.feed*z.ups),initialUpsKWh:sum(natural,z=>z.feed*z.reserve),
    ...outageElectrical(activeEvent)};
  let electrical,previous='';
  for(let pass=0;pass<Math.min(tasks.length+1,12);pass++){
    const reachable=allocateDispatch(preference,artificial,tasks,{step,forecast:true,priority,
      powerAllowed:new Set(tasks.filter(t=>!blocked.has(t.id)).map(t=>t.id))});
    const candidates=reachable.flatMap(z=>z.workloads.filter(w=>w.state==='served').map(w=>({
      ...w,auxKw:w.tenantKw,rigs:w.rigIds.map(id=>gearById.get(id)).filter(Boolean)
        .map(r=>({id:r.id,rack:r.rack,kw:w.warm?idleDraw(g,r):watts(g,r),dual:r.kind==='gpu-server'||rigSpec(g,r).dual===true}))
    })));
    const key=candidates.map(j=>j.id).join('|');
    if(electrical&&key===previous)break;
    previous=key;
    electrical=planPower(sys,{...sources,tasks:candidates});
    const denied=electrical.assignments.filter(a=>a.state==='paused');
    if(!denied.length||electrical.source==='none')break;
    for(const job of denied)blocked.set(job.id,job);
  }
  const allowed=new Set(electrical.eligibleTaskIds);
  const used=allocateDispatch(preference,artificial,tasks,{step,forecast,priority,powerAllowed:allowed});
  const computed=new Map([...blocked,...electrical.assignments.map(a=>[a.id,a])]);
  electrical.assignments=used.flatMap(z=>z.workloads).map(w=>{
    const route=computed.get(w.id);
    return {...(route??{id:w.id,category:w.category,label:w.label,electricalKw:w.kw*1.26,routes:[]}),
      state:w.state,reason:w.state==='served'?null:route?.reason??w.reason};
  });
  electrical.routes=electrical.assignments.flatMap(a=>a.routes);
  electrical.eligibleTaskIds=electrical.assignments.filter(a=>a.state==='served').map(a=>a.id);
  let facilityLeft=electrical.facilityKw;
  const zones=used.map(z=>{
    const real=natural.find(r=>r.zone===z.zone), live=electrical.source!=='none'&&sys.power;
    const facilityKw=live&&real.feed>0?Math.min(facilityLeft,.07+real.ups*.01+real.facilityDraw):0;
    facilityLeft-=facilityKw;
    return {...z,feed:real.feed,controlled:true,online:live&&(real.feed>0||z.allocatedKw>0),mains:live,
      facilityKw,spareKw:0,allocatedSupplyKw:z.allocatedItKw*1.26+facilityKw,availableSupply:electrical.capacityKw,
      onBackup:electrical.source==='ups',workloads:z.workloads.map(job=>({...job,
        electricalIssue:electrical.assignments.find(a=>a.id===job.id)?.reason??null}))};
  });
  return {electrical,managed:true,zones};
}
export function dispatchStatus(g,room=g.room){
  const sys=g.systems[room], config=dispatchConfig(sys), incident=nextIncident(g,room);
  const tasks=roomWorkloads(g,room,market(g)), natural=liveRoomStatus(g,room);
  const current=workAllocation(g,room,natural,tasks,incident);
  const now=sys.dispatchControl||current.electrical?current.zones:allocateDispatch(config,natural,tasks);
  const projected=incident?physicalStatus(g,room,incident.type,Math.max(0,incident.start-g.hour)):natural;
  const remaining=incident?incident.start+incident.length-Math.max(g.hour,incident.start):0;
  const possible=workAllocation(g,room,projected,tasks,incident,{forecast:true});
  const forecast=(sys.dispatchControl||possible.electrical?possible.zones:allocateDispatch(config,projected,tasks,{forecast:true})).map(z=>{
    if(!z.onBackup)return z;
    const rate=config.mode==='off'?(z.powerOn?1:0):z.feed>0?Math.min(1,z.allocatedSupplyKw/z.feed):0;
    const reserveAtEnd=Math.max(0,z.reserve-remaining*rate);
    return {...z,reserveAtEnd,exhaustsReserve:z.reserve>0&&rate>0&&reserveAtEnd<=1e-8};
  });
  const reports=(sys.dispatchReports??[]).map(r=>({...r,active:g.hour>=r.start&&g.hour<r.end}));
  return {mode:config.mode,order:[...config.order],caps:{...config.caps},zones:now,now,forecast,incident,reports,
    electrical:current.electrical,electricalForecast:possible.electrical,assignments:now.flatMap(z=>z.workloads.map(({seq,...job})=>job))};
}
function activeInDispatch(zones,rig){
  const circuit=zones.find(z=>z.workloads?.some(w=>w.rigIds.includes(rig.id)));
  return !circuit?.controlled||circuit.workloads.some(w=>w.state==='served'&&w.rigIds.includes(rig.id));
}
export function rackAirflow(g,room=g.room,zones){
  const sys=g.systems[room];
  if(zones===undefined){
    const natural=liveRoomStatus(g,room), config=dispatchConfig(sys);
    zones=config.mode==='off'&&!electricalPower(sys).enabled?natural:workAllocation(g,room,natural,roomWorkloads(g,room,market(g)),nextIncident(g,room)).zones;
  }
  return solveAirflow(sys,{
    zones,
    gears:g.rigs.filter(r=>r.room===room).map(r=>({rack:r.rack,kw:rigSpec(g,r).kw,
      active:r.mode!=='idle'&&!r.tripped&&!maintenanceOffline(g,r.id)&&activeInDispatch(zones,r),requiresNetwork:['mine','rent','serve'].includes(r.mode)}))
  });
}
function airflowChanges(before,after){
  return after.rows.flatMap(row=>{
    const old=before.rows.find(x=>x.id===row.id);
    if(!old||Math.abs(row.inlet-old.inlet)<.1)return [];
    return [{id:row.id,slot:row.slot,from:old.inlet,to:row.inlet,delta:Math.round((row.inlet-old.inlet)*100)/100}];
  }).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
}
export function previewFloorPlan(g,args={}){
  const before=rackAirflow(g), sys=g.systems[g.room];
  const edit=previewFloorChange(g,args);
  if(edit.error)return {...edit,before,after:before,changes:[],warmedContracts:[]};
  const trialSys={...sys,floorPlan:edit.plan};
  if(edit.activateAirflow)trialSys.airflow=sys.airflow?{...sys.airflow,enabled:true}:initialAirflow();
  const after=rackAirflow({...g,systems:g.systems.map((s,i)=>i===g.room?trialSys:s)});
  const changes=airflowChanges(before,after);
  const related=changes.length?floorContractsAt(g,changes.map(c=>c.slot)):[];
  const warmed=changes.filter(c=>c.delta>.5);
  const warmedContracts=warmed.length?floorContractsAt(g,warmed.map(c=>c.slot)):[];
  return {...edit,before,after,changes,warmedContracts,affectedContracts:[...new Set([...edit.affectedContracts,...related])]};
}
export function previewAirflow(g,action,args={}){
  const before=rackAirflow(g), sys=g.systems[g.room];
  let trialSys,error,price;
  if(['airflowMode','blankRack','baffleAisle'].includes(action)){
    const plan=previewTreatment(sys,action,args);
    ({error,price}=plan);
    if(price>0&&g.cash<price)error='Не хватает денег.';
    trialSys={...sys,airflow:plan.config};
  }else{
    const plan=previewInfrastructure(g,action,args);
    ({error,price}=plan);
    if(!error){
      const units=action==='build'?[...sys.units,plan.unit]:
        sys.units.flatMap(u=>u.id!==args.id?[u]:plan.unit?[plan.unit]:[]);
      trialSys={...sys,units};
    }
  }
  if(error)return {error,price,before,after:before,changes:[]};
  const trial={...g,systems:g.systems.map((s,i)=>i===g.room?trialSys:s)};
  const after=rackAirflow(trial);
  return {error:null,price,before,after,changes:airflowChanges(before,after)};
}
function tick(g,step){
  if(!g.scenario&&!g.challenge)stepProviders(g,{pay:(cost,label)=>cash(g,-cost,label),note:label=>log(g,label,0)});
  if(g.scenario)applyOldHallSchedule(g,g.hour-step);
  const prices=market(g), efficiency=new Map(), diagnosticPower=new Set();
  let benchSample=null;
  const dayGrid=new Map(),dayDraw=new Map();
  let totalPower=0, gridPower=0, upkeep=0;
  const powerByUse=Object.fromEntries(channels.map(k=>[k,0]));
  const incidentReports=new Map(), readerOnline=new Set();
  const roomStatus=g.systems.map((sys,idx)=>{
    const natural=liveRoomStatus(g,idx), event=nextIncident(g,idx), line=providerStatus(g,idx);
    const running=event&&event.start<=g.hour?event:null, problem=running?.type??null;
    const {zones,electrical,managed}=(sys.dispatchControl||sys.electricalPower?.enabled)?
      workAllocation(g,idx,natural,roomWorkloads(g,idx,prices),running,{step}):{zones:natural,electrical:null,managed:false};
    const fromGrid=!electrical||electrical.source==='grid';
    if(g.dayContract?.room===idx)dayGrid.set(idx,fromGrid);
    const inlets=sys.airflow?.enabled?new Map(rackAirflow(g,idx,zones).rows.map(r=>[r.id,r.inlet])):null;
    let roomPower=0;
    for(const zone of zones){
      if(isHall(g,idx)){
        sys.backups??={};
        const held=sys.backups[zone.zone]??zone.ups;
        if(!managed&&!electrical)sys.backups[zone.zone]=problem==='grid'&&sys.power?Math.max(0,held-step):Math.min(zone.ups,held+step);
      }
      const onsite=g.rigs.filter(r=>r.room===idx&&rackZone(g,r)===zone.zone);
      const draw=Object.fromEntries(channels.map(k=>[k,0]));
      const allowed=new Set(managed?zone.workloads.filter(w=>w.state==='served').flatMap(w=>w.rigIds):[]);
      let idleBudget=managed?zone.spareKw:Infinity, supplied=0;
      const clientDraw=[];
      for(const rig of onsite){
        const gear=rigSpec(g,rig),storage=storageWorking(g,rig),diagnostic=usedGpuTesting(g,rig.id),dayMode=rig.mode==='idle'&&dayContractMode(g,rig.id),active=rig.mode!=='idle'||storage||diagnostic||dayMode,offline=maintenanceOffline(g,rig.id);
        const inlet=inlets?.get(rig.rack)??zone.roomTemp;
        const operating=active&&!offline&&(!managed||allowed.has(rig.id)||diagnostic&&zone.spareKw>=watts(g,rig));
        const target=managed?(!zone.online?18:rig.tripped?Math.min(62,inlet):!operating?Math.max(24,inlet):inlet+watts(g,rig)*44):
          (!zone.online?18:!operating?24:rig.tripped?Math.min(62,inlet):inlet+watts(g,rig)*44);
        rig.temp+=(target-rig.temp)*(1-Math.exp(-step*.70));
        if(rig.temp>=96)rig.tripped=true;if(rig.temp<=63)rig.tripped=false;
        const networkRequired=storage&&workshopReservations(g,rig.id).networkBusy||['mine','rent','serve'].includes(rig.mode);
        const connected=!offline&&zone.online&&(managed?(allowed.has(rig.id)||diagnostic&&zone.spareKw>=watts(g,rig)):!networkRequired||zone.network&&(!isHall(g,idx)||zone.net>0));
        const factor=!connected||rig.tripped?0:Math.min(1,Math.max(.4,1-(rig.temp-74)*.031))*maintenanceEfficiency(g,rig.id)*(rig.usedGpuLimited?.70:1)*
          (line.limit!==null&&['mine','serve'].includes(rig.mode)?Math.min(1,zone.netAvailable):1);
        if(rig.mode==='bench'){
          const task=zone.workloads?.find(w=>w.rigIds?.includes(rig.id));
          const power=zone.online&&zone.powerOn&&!['power','grid-off','cap','stabilizing','maintenance'].includes(task?.reason);
          const reason=!power?(!zone.online||!zone.powerOn?(zone.powerOn&&zone.feed>0&&zone.kw>zone.feed?'не хватает мощности ввода':'нет питания'):task?.reason==='maintenance'?'обслуживание':'ограничено диспетчерской'):
            rig.tripped?'тепловая защита отключила сборку':task?.reason==='cooling'?'недостаточно охлаждения':offline?'обслуживание':null;
          const spareNet=zone.network?Math.max(0,zone.netAvailable-(managed?zone.allocatedNet??0:zone.reservedNet)):0;
          benchSample={rig,gear,temp:rig.temp,counts:power,factor,net:spareNet,kw:connected&&!rig.tripped?watts(g,rig):0,reason,fromGrid};
        }
        if(diagnostic&&factor>0)diagnosticPower.add(rig.id);
        efficiency.set(rig.id,factor);
        if(zone.online){
          if(!active||rig.tripped||!connected){
            if(!offline&&(!managed||!active)){
              const warm=electrical&&maintenanceWarm(g,rig.id)&&allowed.has(rig.id);
              const idleKw=idleDraw(g,rig);
              if(warm||idleBudget>=idleKw){draw.facility+=idleKw;if(!warm)idleBudget-=idleKw;}
            }
          }else if(dayMode){
            const unit=watts(g,rig);draw.rental+=unit;clientDraw.push([rig.id,unit]);
          }else draw[channelByMode[rig.mode]]+=watts(g,rig);
        }
        if(rig.mode==='mine'){
          if(rig.kind==='asic')g.btc+=gear.rate*.0000176*factor*step/prices.difficulty;
          else g.alt+=gear.rate*factor*step/prices.difficulty;
          if(factor>0)g.marks.mined=true;
        }
      }
      if(zone.online){
        const reader=zone.zone===0?garageClientDraw(g,idx):0;
        if(reader&&zone.kw<=zone.feed+1e-8&&zone.cooling>=reader){
          draw.rental+=reader;readerOnline.add(idx);
        }
        draw.rental+=managed?sum(zone.workloads,w=>w.state==='served'?w.tenantKw:0):zone.reservedKw-zone.standbyKw;
        const it=sum(channels,k=>draw[k]), facility=managed?zone.facilityKw:.07+zone.ups*.01+zone.facilityDraw;
        const cooling=Math.min(zone.cooling,it)*.26;
        for(const [id,power] of clientDraw)dayDraw.set(id,it>0?power*(1+cooling/it):power);
        if(benchSample?.rig.room===idx&&rackZone(g,benchSample.rig)===zone.zone){
          benchSample.cost=fromGrid&&it>0?benchSample.kw*(1+cooling/it)*step*prices.tariff:0;
        }
        if(fromGrid)for(const k of channels)powerByUse[k]+=draw[k]+(it>0?cooling*(draw[k]/it):0);
        supplied=it+cooling+facility;
        if(fromGrid){powerByUse.facility+=facility;gridPower+=supplied;}
        totalPower+=supplied;roomPower+=supplied;
      }
      if(managed&&!electrical){
        const held=zone.reserve, share=zone.feed>0?Math.min(1,supplied/zone.feed):0;
        sys.backups[zone.zone]=problem==='grid'?Math.max(0,held-step*share):Math.min(zone.ups,held+step);
      }
    }
    if(electrical){
      const recorded=stepPower(sys,electrical,{step,actualKw:roomPower});
      const charge=recorded.rechargeKWh/step;
      if(charge>0){powerByUse.facility+=charge;gridPower+=charge;totalPower+=charge;}
    }
    if(sys.dispatchControl){
      updateDispatchWaiting(sys,zones,step);
      const estimatedLost=running?sum(zones,z=>sum(z.workloads,w=>w.state==='paused'?w.opportunity*step:0)):0;
      const report=stepDispatchReport(sys,running,zones,step,{estimatedLost,energy:roomPower*step,tariff:fromGrid?prices.tariff:0});
      if(report)incidentReports.set(idx,report);
    }
    upkeep+=isHall(g,idx)?(hallLayout(g,idx).constraints?.siteCost??1.8)+equipmentOverhead(sys.units).maintenancePerHour:isBedroom(g,idx)?.08:.22;return zones;
  });
  if(g.campaign?.unlockHour==null){
    const stable=[];
    if(g.campaign?.done?.stableRack===undefined){
      for(const [room,sys] of g.systems.entries()){
        for(const rack of sys.units?.filter(unit=>unit.kind==='rack')??[]){
          const active=g.rigs.filter(r=>r.room===room&&r.rack===rack.id&&r.mode!=='idle');
          const circuit=roomStatus[room].find(z=>z.zone===(rack.zone??0));
          if(circuit?.cooling>0&&active.length&&active.every(r=>!r.tripped&&r.temp<=74&&efficiency.get(r.id)>=1-1e-8))
            stable.push({room,id:rack.id});
        }
      }
    }
    const incidents=[];
    if(g.campaign?.done?.incident===undefined){
      const before={...g,hour:g.hour-step};
      for(const [room,sys] of g.systems.entries()){
        if(!Array.isArray(sys.units)||!g.contracts.some(c=>c.room===room&&!c.enterpriseId&&!c.specialId))continue;
        const event=nextIncident(before,room);
        if(!event||event.start>=g.hour-1e-8)continue;
        const overlap=Math.min(g.hour,event.start+event.length)-Math.max(before.hour,event.start);
        if(overlap<=1e-8)continue;
        let observed=roomStatus;
        if(g.hour>=event.start+event.length-1e-8){
          const physical=physicalStatus(g,room,event.type);
          const endpoint=workAllocation(g,room,physical,roomWorkloads(g,room,prices),event,{forecast:true,step}).zones;
          observed=roomStatus.slice();observed[room]=endpoint;
        }
        const healthyIds=roomContracts(g,room).filter(c=>!c.enterpriseId&&!c.specialId&&
          offerFor(c).hours-c.elapsed+1e-8>=overlap&&health(g,c,observed,efficiency)).map(campaignTerm);
        incidents.push({...event,room,healthyIds});
      }
    }
    observeCampaign(g,step,{stable,incidents});
  }
  const scenarioSettlements=g.scenario?[]:null;
  g.contracts=g.contracts.filter(c=>{
    if(c.enterpriseId||c.specialId||c.workshopId)return true;
    const spec=offerFor(c), good=health(g,c,roomStatus,efficiency);
    const contractStep=Math.min(step,spec.hours-c.elapsed);
    const report=incidentReports.get(c.room), id=contractId(c)??c.key;
    c.elapsed+=contractStep;
    if(!good){c.down+=contractStep;noteContractDown(report,id,contractStep);}
    if(c.elapsed+1e-9<spec.hours)return true;
    cash(g,spec.pay,'Аренда: '+spec.name);
    const penalty=contractPenalty(spec,c.down);
    if(penalty>0)cash(g,-penalty,'Штраф SLA: '+spec.name);
    noteCareer(g,'rental',{id:String(contractId(c)??c.key)+':'+(c.term??0),client:spec.client??spec.name,paid:spec.pay,penalty,uptime:1-c.down/spec.hours,
      backup:(roomStatus[c.room]?.find(z=>z.zone===contractZone(c))?.ups??0)>0});
    recordMaintenanceSettlement(g,id,{payout:spec.pay,penalty});
    if(g.scenario?.contractId===id)scenarioSettlements.push({id,paid:spec.pay,penalty,down:c.down});
    if(report){report.cashIn+=spec.pay;report.penalties+=penalty;}
    recordDispatchSettlement([g.systems[c.room]],[id],g.hour,spec.pay,penalty);
    recordCampaignSettlement(g,{occurrence:campaignTerm(c),clientId:knownClientId(spec),client:spec.client,paid:spec.pay,penalty});
    if(c.renewal&&penalty===0){
      c.renewal=false;c.elapsed=0;c.down=0;c.term=(c.term??0)+1;log(g,'Договор продлён: '+spec.name,0);return true;
    }
    if(c.renewal)log(g,'Продление отклонено: '+spec.name,0);
    idle(g,c.ids);return false;
  });
  if(g.workshopContracts?.length||g.workshopStorage?.length){
    const hooks=workshopContractHooks(g);
    stepWorkshopContracts(g,step,{...hooks,
      healthy:leg=>health(g,leg,roomStatus,efficiency),
      storageReady:(game,id,options)=>{
        const rig=game.rigs.find(r=>r.id===id);
        return Boolean(rig&&hooks.storageReady(game,id,options)&&(rig.mode!=='idle'||storageWorking(game,rig)?(efficiency.get(id)??0)>0:true));
      },
      settled:(contract,paid,penalty)=>recordDispatchSettlement(g.systems,[contract.id],g.hour,paid,penalty)
    });
  }
  if(g.specialContracts?.length){
    const specialPerformance=leg=>leg.ids.length?sum(leg.ids,id=>efficiency.get(id)??0)/leg.ids.length:1;
    stepSpecial(g,step,{...enterpriseHooks,
      healthy:leg=>{
        if(!leg.specialId.endsWith(':batch'))return health(g,leg,roomStatus,efficiency);
        const status=roomStatus[leg.room].find(z=>z.zone===leg.zone);
        return Boolean(status?.online&&(!status.controlled||status.workloads.find(w=>w.id===leaseWorkId(leg))?.state==='served')&&leg.ids.some(id=>(efficiency.get(id)??0)>0));
      },
      performance:specialPerformance,
      latency:leg=>{
        const zone=roomStatus[leg.room].find(z=>z.zone===leg.zone);
        return peakLatency({servedNet:zone?.allocatedNet??zone?.reservedNet??0,netAvailable:zone?.netAvailable??0,performance:specialPerformance(leg)});
      },
      settled:(program,paid,penalty)=>recordDispatchSettlement(g.systems,[program.id],g.hour,paid+penalty,penalty)
    });
  }
  const programs=g.systems.some(s=>s.dispatchReports?.length)?new Map((g.enterprise??[]).map(p=>[p.id,[p.earned,p.penalties]])):null;
  const projectHealth=new Map(g.contracts.filter(c=>c.enterpriseId).map(leg=>{
    const good=health(g,leg,roomStatus,efficiency);
    if(!good&&!enterpriseStandby(g,leg))noteContractDown(incidentReports.get(leg.room),leg.enterpriseId,step);
    return [leg,good];
  }));
  stepEnterprise(g,step,{...enterpriseHooks,isOnline:leg=>projectHealth.get(leg)??false});
  if(g.campaign?.done?.enterprise===undefined&&g.enterprise?.some(p=>p.phase==='complete'))observeCampaign(g);
  if(programs)for(const p of g.enterprise??[]){
    const baseline=programs.get(p.id);
    if(!baseline)continue;
    const earned=p.earned-baseline[0], penalty=p.penalties-baseline[1];
    if(earned>0||penalty>0)recordDispatchSettlement(p.rooms.map(room=>g.systems[room]),[p.id],g.hour,earned,penalty);
  }
  const earningsBefore=incidentReports.size?new Map(g.models.map(m=>[m.id,m.earned])):null;
  const revenue=stepModels(g,step,efficiency,gearTable(g),(...args)=>cash(g,...args),(...args)=>log(g,...args),{tariff:prices.tariff})||0;
  if(earningsBefore)for(const m of g.models){
    const report=incidentReports.get(m.room);
    if(report)report.cashIn+=m.earned-(earningsBefore.get(m.id)??0);
  }
  if(g.models.some(m=>m.requests>0))g.marks.served=true;
  const electricity=gridPower*prices.tariff*step,rent=upkeep*step;
  for(const k of channels){
    g.operations[k].energy+=powerByUse[k]*prices.tariff*step;
    g.operations[k].overhead+=gridPower>0?rent*(powerByUse[k]/gridPower):k==='facility'?rent:0;
  }
  cash(g,-electricity,'Электричество',Math.floor(g.hour));
  cash(g,-rent*.72,'Аренда помещения',Math.floor(g.hour));
  cash(g,-rent*.28,'Обслуживание',Math.floor(g.hour));
  if(!g.scenario&&!g.challenge){
    stepNetwork(g,internetHooks(g));
    const cardPhase=g.usedGpu?.phase;
    tickUsedGpu(g,step,{powered:diagnosticPower,note:label=>log(g,label,0)});
    if(cardPhase==='ordered'&&g.usedGpu?.phase==='delivered'){
      postWorldMail(g,{id:'home-gpu-delivery',title:'Карта доставлена',body:'Коробка на столе дома. Открой «Железо», чтобы распаковать карту.',page:'used',cta:'Открыть барахолку',hour:g.hour});
    }
    stepGarageClient(g,step,garageHooks(g,room=>readerOnline.has(room)));
    stepCareer(g,step,{efficiency,rigSpec,watts});
  }
  stepDayContract(g,step,{efficiency,zones:room=>roomStatus[room],gear:r=>rigSpec(g,r),zone:r=>rackZone(g,r),
    grid:room=>dayGrid.get(room)??false,tariff:prices.tariff,cash:(amount,label)=>cash(g,amount,label),energyFor:id=>dayDraw.get(id)??0});
  if(g.bench?.active){
    const rig=g.rigs.find(r=>r.id===g.bench.active.rigId);
    tickBench(g,step,{rig,gear:rig?benchMetricsSpec(g,rig):null,reading:benchSample,log:(label,amount)=>log(g,label,amount)});
  }
  if(g.loan&&g.hour>=g.loan.due&&g.cash>40)repay(g,Math.min(g.loan.balance,g.cash-40));
  if(g.rigs.length||g.maintenance)stepMaintenance(g,step,efficiency,maintenanceHooks(g));
  if(g.challenge)observeChallenge(g,step,{roomStatus,efficiency});
  if(g.scenario)observeOldHall(g,step,{roomStatus,settlements:scenarioSettlements});
  g.last={income:revenue/step,power:totalPower,upkeep:upkeep+gridPower*prices.tariff+
    sum(g.systems,(_,idx)=>{const isp=providerStatus(g,idx);return isp.active&&!isp.suspended?isp.active.price/24:0;})};
}
export function advance(g,hours){
  if(!finite(hours,0,500))return;
  for(let left=hours;left>1e-8&&(!g.scenario||g.scenario.status==='active')&&(!g.challenge||g.challenge.status==='active');){
    const step=Math.min(.25,left);g.hour+=step;tick(g,step);left-=step;
  }
}
export function encode(g){return JSON.stringify({version:2,game:g});}
export function decode(json){
  if(typeof json!=='string'||json.length>640000)throw Error('Файл слишком большой.');
  const payload=JSON.parse(json), fail=()=>{throw Error('Сохранение Rackroom повреждено или не поддерживается.');};
  if(payload?.version===1){
    const g=decodeLegacy(json);g.openingCash=g.cash-g.totals.revenue+g.totals.costs;g.loan=null;g.loanUsed=false;
    migrateInfrastructure(g,rigs);migrateModels(g);
    for(const sys of g.systems)if(Array.isArray(sys.units))sys.backups={0:sys.backup};
    g.operations=emptyOperations();g.enterprise=[];delete g.campaign;
    for(let i=0;i<g.rooms;i++){
      const clients=g.contracts.filter(c=>c.room===i), oldUsed=new Set(g.rigs.filter(r=>r.room===i).map(r=>r.slot));
      for(const [index,c] of clients.entries()){
        c.id='legacy-'+i+'-'+index+'-'+c.key;c.zone=0;c.mounts=[];
        if(c.key==='colo'){
          c.legacySlots=[];
          for(let slot=0;slot<12&&c.legacySlots.length<legacyContracts.colo.slots;slot++){
            if(oldUsed.has(slot))continue;oldUsed.add(slot);c.legacySlots.push(slot);
          }
        }
      }
    }
    g.net=createNetwork();
    return g;
  }
  const g=payload?.game;
  if(!validDisplays(g?.monitors))fail();
  if(payload?.version!==2||!g||!finite(g.cash,-1e9)||!finite(g.openingCash,-1e9)||
    !finite(g.alt)||!finite(g.btc)||!finite(g.hour)||![0,1].includes(g.stage)||
    !Number.isInteger(g.rooms)||g.rooms<1||g.rooms>6||!Number.isInteger(g.room)||g.room<0||g.room>=g.rooms||
    !Array.isArray(g.systems)||g.systems.length!==g.rooms||!Array.isArray(g.rigs)||g.rigs.length>391||
    !Array.isArray(g.contracts)||g.contracts.length>70||!Array.isArray(g.ledger)||g.ledger.length>110||
    !Number.isSafeInteger(g.nextId)||g.nextId<1||typeof g.loanUsed!=='boolean'||(g.loan!==null&&
      (!g.loan||!finite(g.loan.balance,0,loanTerms.principal*(1+loanTerms.rate)+.01)||!finite(g.loan.due)))||
    !g.marks||!Object.keys(newGame().marks).every(k=>typeof g.marks[k]==='boolean')||
    !g.last||!['income','power','upkeep'].every(k=>finite(g.last[k]))||
    !g.totals||!finite(g.totals.revenue)||!finite(g.totals.costs)||
    !g.systems.every(s=>s&&(s.homePower===undefined||(s.site==='bedroom'&&Number.isInteger(s.homePower)&&s.homePower>=0&&s.homePower<=3))&&typeof s.power==='boolean'&&Number.isInteger(s.cool)&&s.cool>=0&&s.cool<=3&&
      (s.backups===undefined||s.backups&&Object.entries(s.backups).every(([k,n])=>['0','1','2'].includes(k)&&finite(n,0,100)))))fail();
  const bedroom=isBedroom(g,0);
  if(g.rooms>roomLimit(g)||(!g.stage&&g.rooms!==(bedroom&&garageUnlocked(g)?2:1))||
    (bedroom&&g.stage&&(!garageUnlocked(g)||g.rooms<3||g.systems.slice(2).some((_,i)=>!isHall(g,i+2))))||
    g.systems.some((sys,i)=>sys.site!==undefined&&(isHall(g,i)||!(
      bedroom&&i===0&&sys.site==='bedroom'||bedroom&&i===1&&sys.site==='garage'
    ))))fail();
  if(g.systems.some((sys,i)=>sys.layout!==undefined&&(!isHall(g,i)||typeof sys.layout!=='string'||!own(hallLayouts,sys.layout)))||
    !g.systems.every(s=>validateAirflow(s)&&validateDispatch(s)&&validateFloorPlan(s)&&validateElectricalPower(s)))fail();
  if(g.rigs.some(r=>!r||typeof r!=='object')||!validateWorkshop(g,finite))fail();
  const ids=new Map(), slots=new Set(), locked=new Set();
  for(const r of g.rigs){
    if(!r||!Number.isSafeInteger(r.id)||r.id<=0||r.id>=g.nextId||ids.has(r.id)||!rigSpec(g,r)||
      !Number.isInteger(r.room)||r.room<0||r.room>=g.rooms||!Number.isInteger(r.slot)||r.slot<0||r.slot>=slotCount(g,r.room)&&(!r.placement||!isFloorSlot(r.slot))||
      !modes.includes(r.mode)||!finite(r.temp,-20,350)||typeof r.tripped!=='boolean'||
      r.serviceUntil!==undefined&&(!r.kind.startsWith('workshop-')||!finite(r.serviceUntil,0,g.hour+.5+1e-8)))fail();
    const key=r.room+':'+r.slot;if((!isHall(g,r.room)||!r.rack)&&slots.has(key))fail();
    slots.add(key);ids.set(r.id,r);
  }
  const links=(list,room,mode,minVram=1)=>{
    if(!Array.isArray(list))fail();
    for(const id of list){
      const r=ids.get(id);
      if(!r||locked.has(id)||r.room!==room||r.mode!==mode||rigSpec(g,r).vram<minVram)fail();
      locked.add(id);
    }
    return true;
  };
  const existing=new Set(), legacyHolds=new Set();
  for(const c of g.contracts){
    if(!c||!own(legacyContracts,c.key)||!Number.isInteger(c.room)||c.room<0||c.room>=g.rooms||
      !Number.isInteger(c.zone)||c.zone<0||c.zone>6||!Array.isArray(c.mounts)||
      (c.id!==undefined&&(typeof c.id!=='string'||!/^[a-z0-9:-]{1,120}$/.test(c.id)))||
      (c.renewal!==undefined&&typeof c.renewal!=='boolean')||
      (c.term!==undefined&&(!Number.isSafeInteger(c.term)||!finite(c.term,0,1e9))))fail();
    const spec=offerFor(c);
    if(c.offer&&(typeof spec.id!=='string'||!/^[a-z0-9:-]{1,120}$/.test(spec.id)||spec.key!==c.key||
      typeof spec.name!=='string'||spec.name.length>120||typeof spec.client!=='string'||spec.client.length>120||
      !finite(spec.hours,1,160)||!finite(spec.pay,1,20000)||!finite(spec.sla,.5,1)||
      ![spec.net,spec.kw??0].every(n=>finite(n,0,100))||
      c.key==='gpu'&&(!Number.isInteger(spec.gpus)||!finite(spec.gpus,1,3)||!finite(spec.vram,1,128))||
      c.key==='colo'&&(!Number.isInteger(spec.u)||!finite(spec.u,1,72)||!finite(spec.kw,0,100))||
      existing.has(spec.id)))fail();
    if(c.offer)existing.add(spec.id);
    if(c.legacySlots!==undefined){
      if(c.key!=='colo'||c.offer||!Array.isArray(c.legacySlots)||c.legacySlots.length>3||
        c.legacySlots.some(slot=>!Number.isInteger(slot)||slot<0||slot>=slotCount(g,c.room)||g.systems[c.room].units?.some(u=>u.slot===slot)))fail();
      for(const slot of c.legacySlots){
        const held=c.room+':'+slot;if(legacyHolds.has(held))fail();legacyHolds.add(held);
      }
    }
    if(c.key==='room'&&(g.rigs.some(r=>r.room===c.room)||g.contracts.some(other=>other!==c&&other.room===c.room)))fail();
    if(c.offer&&c.key==='colo'){
      const systems=g.systems[c.room].units;
      if(!Array.isArray(systems)||sum(c.mounts,m=>m?.size??0)!==spec.u||
        c.mounts.some(m=>!m||systems.find(u=>u.id===m.rack&&u.kind==='rack')?.zone!==c.zone))fail();
    }
    if(!finite(c.elapsed,0,spec.hours)||!finite(c.down,0,c.elapsed+1e-6)||
      !Array.isArray(c.ids)||c.ids.length!==(c.key==='gpu'?(spec.gpus??1):0))fail();
    links(c.ids,c.room,'rent',c.workshopId?0:spec.vram??1);
  }
  if(!validateAchievements(g)||!validateDayContract(g)||!validateBench(g)||!validateProviders(g)||!validUsedGpu(g)||!validateNetwork(g)||!validateGarageClient(g)||!validateCareer(g)||!validateFreePlacements(g)||!validateFreeUndo(g))fail();
  if(g.operations===undefined)g.operations=emptyOperations();
  if(!g.operations||channels.some(k=>!g.operations[k]||Object.keys(emptyOperations()[k]).some(field=>!finite(g.operations[k][field]))))fail();
  if(g.enterprise===undefined)g.enterprise=[];
  if(!validateWorkshopContracts(g,workshopContractHooks(g))||!validateChallenge(g,finite)||!validateSpecial(g,finite)||!validateOldHall(g,finite)||!validateMaintenance(g)||!validateCampaign(g,finite)||!validateEnterprise(g,finite)||!validateInfrastructure(g,gearTable(g))||!validateModels(g,links,finite)||
    g.rigs.some(r=>['rent','train','serve'].includes(r.mode)&&!locked.has(r.id))||
    g.ledger.some(row=>!row||typeof row.label!=='string'||row.label.length>120||!finite(row.sum,-1e12)||!finite(row.hour))||
    (g.finance!==undefined&&(!g.finance||Array.isArray(g.finance)||Object.values(g.finance).some(row=>!row||!finite(row.income)||!finite(row.expense)))))fail();
  return g;
}
