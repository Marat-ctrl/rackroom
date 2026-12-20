import {equipmentVariants,facilitySpec} from './equipment-catalog.mjs';
import {hallLayout,hallLayouts,hallPlacementAllowed} from './hall-layouts.mjs';
import {compareFloorWalk,floorPlanAllows} from './floor-plan.mjs';

export const yardTiles=hallLayouts.standard.slots.length;
export const rackUnits=24;
export const infrastructure={
  rack:{name:'Стойка 24U',price:90},
  feed:{name:'Электроввод',price:115,capacity:8},
  cool:{name:'Охладитель',price:95,capacity:4.2},
  ups:{name:'ИБП',price:120,capacity:4},
  net:{name:'Сетевой шкаф',price:60,capacity:5}
};
export const circuitKinds=['feed','cool','ups','net'];
export const infrastructureZones=[0,1,2];
const wallPosition={feed:-1,cool:-2,ups:-3,net:-4};
const rigSizes={'gpu-used':4,'gpu-efficient':4,'gpu-server':8,asic:4};
const housingActions=new Set(['build','moveUnit','rotateUnit','sellUnit','routeUnit']);
const unitZone=unit=>unit.zone??0;
const capacitySet=()=>({feed:0,cool:0,net:0,ups:0});

export function rackUnitInRoom(g,id,room=g.room) {
  return g.systems[room]?.units?.find(unit=>unit.kind==='rack'&&unit.id===id);
}

function capacities(units,layout) {
  const total=capacitySet(), zones=infrastructureZones.map(capacitySet);
  for(const unit of units) {
    if(unit.kind==='rack')continue;
    const capacity=unit.capacity??facilitySpec(unit)?.capacity??infrastructure[unit.kind].capacity;
    total[unit.kind]+=capacity;
    zones[unitZone(unit)][unit.kind]+=capacity;
  }
  const feedLimit=layout?.constraints?.feedKw;
  if(feedLimit!==undefined&&total.feed>feedLimit){
    const scale=feedLimit/total.feed;
    for(const zone of zones)zone.feed*=scale;
    total.feed=feedLimit;
  }
  return {...total,zones};
}
export function infrastructureCapacity(g,room=g.room) {
  const sys=g.systems[room];
  if(Array.isArray(sys.units))return capacities(sys.units,hallLayout(g,room));
  const oldGarage={
    feed:2.55+(sys.feed??0)*3.2,
    cool:1+(sys.cool??0)*2.35,
    net:1+(sys.net??0)*4,
    ups:0
  };
  return {...oldGarage,zones:[oldGarage,capacitySet(),capacitySet()]};
}
export function rigZone(g,rig) {
  return unitZone(rackUnitInRoom(g,rig.rack,rig.room)??{});
}
export function rigConnected(g,rig,requiresNetwork=false) {
  const sys=g.systems[rig.room];
  if(!sys?.power)return false;
  if(!Array.isArray(sys.units))return true;
  const rack=rackUnitInRoom(g,rig.rack,rig.room);
  if(rack&&rack.slot!==rig.slot||!rack&&!(rig.rack===undefined&&rig.placement?.surface==='floor'))return false;
  const zone=infrastructureCapacity(g,rig.room).zones[rack?unitZone(rack):0];
  return zone.feed>0&&(!requiresNetwork||zone.net>0);
}

function deviceSize(gearSizes,kind) {
  const spec=gearSizes?.[kind];
  return (typeof spec==='number'?spec:spec?.u)??rigSizes[kind]??equipmentVariants[kind]?.u;
}
function mountsIn(g,rackId,room,gearSizes) {
  return [
    ...g.rigs.filter(r=>r.room===room&&r.rack===rackId)
      .map(r=>({u:r.u,size:deviceSize(gearSizes,r.kind)})),
    ...g.contracts.filter(c=>c.room===room)
      .flatMap(c=>Array.isArray(c.mounts)?c.mounts.filter(m=>m.rack===rackId):[])
  ];
}
function collides(mounts,u,size){
  return mounts.some(m=>u<m.u+m.size&&m.u<u+size);
}

export function rackFreeUnits(g,rack,room=g.room,gearSizes) {
  if(!rackUnitInRoom(g,rack,room))return 0;
  return rackUnits-mountsIn(g,rack,room,gearSizes).reduce((sum,m)=>sum+m.size,0);
}

export function rackMount(g,{rack,slot,u,size,room=g.room,gearSizes}={}) {
  const failure=error=>({error,rack:null,slot:null,u:null,zone:null});
  const found=g.systems[room]?.units?.find(unit=>unit.kind==='rack'&&(rack!==undefined?unit.id===rack:unit.slot===slot));
  if(!found)return failure('Сначала поставь стойку и выбери её.');
  if(!Number.isInteger(size)||size<=0||size>rackUnits)return failure('Некорректная высота оборудования.');
  if(g.contracts.some(c=>c.room===room&&c.key==='room'))return failure('Весь зал уже забронирован клиентом.');
  const occupied=mountsIn(g,found.id,room,gearSizes);
  if(u===undefined)
    u=Array.from({length:rackUnits-size+1},(_,i)=>i).find(i=>!collides(occupied,i,size));
  if(!Number.isInteger(u)||u<0||u+size>rackUnits)return failure('В стойке нет подходящего диапазона U.');
  if(collides(occupied,u,size))return failure('Этот диапазон U занят оборудованием или клиентом.');
  return {error:null,rack:found.id,slot:found.slot,u,zone:unitZone(found)};
}

export function planColocation(g,{room=g.room,quantity,size=8,zone,gearSizes}={}) {
  const units=g.systems[room]?.units;
  if(!Array.isArray(units)||!Number.isInteger(quantity)||quantity<1||quantity>hallLayout(g,room).slots.length||
    !Number.isInteger(size)||size<1||size>rackUnits||
    (zone!==undefined&&!infrastructureZones.includes(zone))||
    g.contracts.some(c=>c.room===room&&c.key==='room'))return null;
  const racks=units.filter(unit=>unit.kind==='rack').sort((a,b)=>a.slot-b.slot);
  for(const candidate of zone===undefined?infrastructureZones:[zone]){
    const mounts=[];
    for(const rack of racks.filter(unit=>unitZone(unit)===candidate)){
      const occupied=mountsIn(g,rack.id,room,gearSizes);
      for(let u=0;u+size<=rackUnits;u++){
        if(collides(occupied,u,size))continue;
        const mount={rack:rack.id,u,size};
        mounts.push(mount);
        occupied.push(mount);
        if(mounts.length===quantity)return {zone:candidate,mounts};
      }
    }
  }
  return null;
}

const usableTile=(slot,count)=>Number.isInteger(slot)&&slot>=0&&slot<count;
const rotationAllowed=rotation=>Number.isInteger(rotation)&&rotation>=0&&rotation<4;
function newId(g,units) {
  let seq=1;
  while(units.some(unit=>unit.id==='m'+g.room+'-'+seq))seq++;
  return 'm'+g.room+'-'+seq;
}
function contractId(c){return c.id??c.key;}
function disruptiveChange(g,before,after,oldUnit,newUnit){
  const layout=hallLayout(g),was=capacities(before,layout).zones,now=capacities(after,layout).zones;
  const impactedZones=infrastructureZones.filter(zone=>circuitKinds.some(kind=>now[zone][kind]<was[zone][kind]));
  const roomRigs=g.rigs.filter(r=>r.room===g.room);
  const shiftedRack=oldUnit.kind==='rack'&&newUnit&&unitZone(newUnit)!==unitZone(oldUnit);
  const rackRisk=shiftedRack&&circuitKinds.some(kind=>now[unitZone(newUnit)][kind]<was[unitZone(oldUnit)][kind]);
  const affected=new Set(roomRigs.filter(r=>r.mode!=='idle'&&(
    impactedZones.includes(rigZone(g,r))||
    rackRisk&&r.rack===oldUnit.id
  )).map(r=>r.id));
  const contracts=g.contracts.filter(c=>c.room===g.room&&(
    c.ids?.some(id=>affected.has(id))||
    ((c.key==='colo'||c.key==='room'||c.mounts?.length)&&impactedZones.some(zone=>c.zone===undefined||c.zone===zone))
  )).map(contractId);
  const racks=before.filter(unit=>unit.kind==='rack'&&(impactedZones.includes(unitZone(unit))||rackRisk&&unit.id===oldUnit.id)).map(unit=>unit.id);
  return {rigs:[...affected],contracts,racks};
}

export function previewInfrastructure(g,action,args={}) {
  const {id,kind,slot,rotation,zone,variant}=args;
  const sys=g.systems[g.room],units=sys?.units,layout=hallLayout(g),tileCount=layout.slots.length;
  const empty=()=>({rigs:[],contracts:[],racks:[]});
  const failure=error=>({error,price:0,impact:empty(),unit:null});
  if(!Array.isArray(units))return failure('Конструктор доступен в машинном зале.');
  if(!housingActions.has(action))return failure('Неизвестное действие.');
  if(action==='build'&&g.contracts.some(c=>c.room===g.room&&c.key==='room'))return failure('Весь зал уже забронирован клиентом.');
  if(zone!==undefined&&!infrastructureZones.includes(zone))return failure('Выбери контур A, B или C.');
  if(action==='build'){
    if(!Object.hasOwn(infrastructure,kind))return failure('Выбери модуль.');
    if(!usableTile(slot,tileCount))return failure('Модуль должен стоять на площадке, не в проходе.');
    const spec=facilitySpec({kind,variant});
    if(variant!==undefined&&!spec)return failure('Вариант не подходит к типу модуля.');
    if(!hallPlacementAllowed(layout,slot,kind))return failure('Стойки и инженерные модули этого зала ставятся в разных рядах.');
    if(!floorPlanAllows(sys,slot,kind))return failure('Модуль не подходит к назначению площадки.');
    if(units.some(unit=>unit.slot===slot)||g.contracts.some(c=>c.room===g.room&&c.legacySlots?.includes(slot)))return failure('Площадка занята.');
    if(rotation!==undefined&&!rotationAllowed(rotation))return failure('Некорректный поворот.');
    const unit={id:newId(g,units),kind,slot,rotation:rotation??0,zone:zone??0,...(spec?{variant}:{})};
    const price=(spec??infrastructure[kind]).price;
    if((sys.airflow?.baffles?.length||sys.floorPlan)&&!compareFloorWalk(sys,[...units,unit]).preserved)
      return failure('Модуль перекроет доступ к стойке.');
    const error=g.cash<price?'Не хватает денег.':null;
    return {error,price,impact:disruptiveChange(g,units,[...units,unit],unit,null),unit};
  }
  const oldUnit=units.find(unit=>unit.id===id);
  if(!oldUnit)return failure('Выбери установленный модуль.');
  const rackReserved=oldUnit.kind==='rack'&&g.contracts.some(c=>c.room===g.room&&(
    c.key==='room'||c.mounts?.some(m=>m.rack===id)||c.ids?.some(rigId=>g.rigs.some(r=>r.id===rigId&&r.rack===id))
  ));
  if(rackReserved&&['moveUnit','sellUnit','routeUnit'].includes(action))return failure('Стойка закреплена за действующим договором.');
  const price=action==='sellUnit'?-Math.round((facilitySpec(oldUnit)??infrastructure[oldUnit.kind]).price*.6):0;
  let unit={...oldUnit};
  switch(action){
    case 'moveUnit':
      if(oldUnit.legacy)return failure('Наследованный модуль установлен на настенной секции.');
      if(!usableTile(slot,tileCount))return failure('Модуль должен стоять на площадке, не в проходе.');
      if(!hallPlacementAllowed(layout,slot,oldUnit.kind))return failure('Стойки и инженерные модули этого зала ставятся в разных рядах.');
      if(!floorPlanAllows(sys,slot,oldUnit.kind))return failure('Модуль не подходит к назначению площадки.');
      if(units.some(other=>other.id!==id&&other.slot===slot)||g.contracts.some(c=>c.room===g.room&&c.legacySlots?.includes(slot)))return failure('Площадка занята.');
      if(rotation!==undefined&&!rotationAllowed(rotation))return failure('Некорректный поворот.');
      unit.slot=slot;
      unit.rotation=rotation??oldUnit.rotation;
      break;
    case 'rotateUnit':
      if(rotation!==undefined&&!rotationAllowed(rotation))return failure('Некорректный поворот.');
      unit.rotation=rotation??(oldUnit.rotation+1)%4;
      break;
    case 'routeUnit':
      if(oldUnit.kind==='rack'&&unitZone(oldUnit)!==zone&&g.rigs.some(r=>r.room===g.room&&r.rack===id&&['train','serve'].includes(r.mode)))return failure('Сначала останови обучение или API на этой стойке.');
      if(zone===undefined)return failure('Выбери контур подключения.');
      unit.zone=zone;
      break;
    case 'sellUnit':
      if(oldUnit.kind==='rack'&&g.rigs.some(r=>r.room===g.room&&r.rack===id))return failure('Сначала освободи стойку от оборудования.');
      unit=null;
      break;
  }
  const after=units.flatMap(other=>other.id===id?(unit?[unit]:[]):[other]);
  if(action==='moveUnit'&&(sys.airflow?.baffles?.length||sys.floorPlan)&&!compareFloorWalk(sys,after).preserved)
    return failure('Модуль перекроет доступ к стойке.');
  return {error:null,price,unit,impact:disruptiveChange(g,units,after,oldUnit,unit)};
}

export function applyInfrastructure(g,action,args={},charge=(amount)=>{g.cash+=amount;}) {
  const candidate=previewInfrastructure(g,action,args);
  if(candidate.error)return candidate.error;
  const {unit,price,impact}=candidate;
  if(!args.proceed&&(impact.rigs.length||impact.contracts.length))
    return 'Изменение затронет '+impact.rigs.length+' устройств и '+impact.contracts.length+' договоров. Подтверди действие.';
  const sys=g.systems[g.room], units=sys.units;
  const changed=unit??units.find(other=>other.id===args.id);
  const {kind}=changed;
  const name=(facilitySpec(changed)??infrastructure[kind]).name;
  if(unit&&action==='build')units.push(unit);
  else {
    const index=units.findIndex(other=>other.id===args.id);
    if(unit)units[index]=unit;
    else units.splice(index,1);
    if(unit?.kind==='rack'&&action==='moveUnit'){
      for(const rig of g.rigs)if(rig.room===g.room&&rig.rack===unit.id)rig.slot=unit.slot;
    }
  }
  if(kind==='ups'&&sys.backups&&(action==='sellUnit'||action==='routeUnit')){
    const rated=capacities(units,hallLayout(g)).zones;
    for(const zone of infrastructureZones){
      if(Number.isFinite(sys.backups[zone]))sys.backups[zone]=Math.min(sys.backups[zone],rated[zone].ups);
    }
  }
  if(price)charge(-price,(price>0?'Установлен модуль: ':'Продан модуль: ')+name);
  return null;
}

export function migrateInfrastructure(g,gearSizes) {
  if(!g.stage)return g;
  for(let room=0;room<g.systems.length;room++){
    const sys=g.systems[room];
    if(Array.isArray(sys.units))continue;
    const legacy={feed:8+(sys.feed??0)*3.2,cool:4.2+(sys.cool??0)*2.35,ups:sys.ups?4+sys.ups*4:0,net:5+(sys.net??0)*4};
    sys.units=circuitKinds.filter(kind=>legacy[kind]>0).map(kind=>({
      id:'legacy-'+kind,kind,slot:wallPosition[kind],rotation:0,zone:0,capacity:legacy[kind],legacy:true
    }));
    for(const rig of g.rigs.filter(r=>r.room===room)){
      const rack='legacy-rack-'+rig.slot;
      sys.units.push({id:rack,kind:'rack',slot:rig.slot,rotation:0,zone:0});
      rig.rack=rack;
      rig.u=0;
      if(!deviceSize(gearSizes,rig.kind))throw Error('Неизвестное оборудование старого сейва.');
    }
  }
  return g;
}

export function validateInfrastructure(g,gearSizes) {
  for(let room=0;room<g.systems.length;room++){
    const units=g.systems[room].units;
    if(units===undefined){
      if(g.rigs.some(r=>r.room===room&&(r.rack!==undefined||r.u!==undefined)))return false;
      continue;
    }
    const layout=hallLayout(g,room),tileCount=layout.slots.length;
    if(!g.stage||!Array.isArray(units)||units.length>tileCount+circuitKinds.length)return false;
    const ids=new Set(),tiles=new Set();
    for(const unit of units) {
      if(!unit||typeof unit.id!=='string'||!/^[a-z0-9-]{1,42}$/.test(unit.id)||ids.has(unit.id)||
        !Object.hasOwn(infrastructure,unit.kind)||!rotationAllowed(unit.rotation)||!infrastructureZones.includes(unitZone(unit))||
        tiles.has(unit.slot))return false;
      if(unit.legacy===true){
        if(unit.variant!==undefined||layout.constraints||!circuitKinds.includes(unit.kind)||unit.slot!==wallPosition[unit.kind]||
          !Number.isFinite(unit.capacity)||unit.capacity<=0||unit.capacity>25)return false;
      }else if(!usableTile(unit.slot,tileCount)||!hallPlacementAllowed(layout,unit.slot,unit.kind)||
        (unit.variant!==undefined&&!facilitySpec(unit))||Object.hasOwn(unit,'capacity')||unit.legacy!==undefined)return false;
      ids.add(unit.id);tiles.add(unit.slot);
    }
    for(const r of g.rigs)if(r.room===room){
      const rack=rackUnitInRoom(g,r.rack,room);
      if(!rack&&r.rack===undefined&&r.u===undefined&&r.placement?.surface==='floor'&&r.slot>=100&&r.slot<=127)continue;
      if(!rack||rack.slot!==r.slot||!deviceSize(gearSizes,r.kind))return false;
    }
    for(const c of g.contracts)if(c.room===room&&c.mounts!==undefined){
      if(!Array.isArray(c.mounts)||c.mounts.length>tileCount*rackUnits||
        c.mounts.some(m=>!m||!rackUnitInRoom(g,m.rack,room)))return false;
    }
    for(const rack of units.filter(unit=>unit.kind==='rack')){
      const occupied=mountsIn(g,rack.id,room,gearSizes).sort((a,b)=>a.u-b.u);
      let end=0;
      for(const m of occupied){
        if(!Number.isInteger(m.u)||!Number.isInteger(m.size)||m.size<=0||m.u<end||m.u+m.size>rackUnits)return false;
        end=m.u+m.size;
      }
    }
  }
  return true;
}
