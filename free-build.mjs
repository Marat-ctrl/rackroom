import {moveFurniture,furnitureKeys,validPose,placementFor,previewFreePlacement} from './free-placement.mjs';

export const freeActions=Object.freeze(['furnitureMove','freeBuy','freeMove','freeUndo','freeWorkshop']);
export const isFloorSlot=n=>Number.isInteger(n)&&n>=100&&n<=127;
const nextFloorSlot=(g,room)=>{
  const busy=new Set(g.rigs.filter(r=>r.room===room).map(r=>r.slot));
  for(let i=100;i<=127;i++)if(!busy.has(i))return i;
  return null;
};
function find(g,type,id,room){
  const pool=type==='unit'?g.systems[room].units??[]:g.rigs.filter(r=>r.room===room);
  return pool.find(r=>type==='unit'?r.id===id:r.id===Number(id));
}
function blockMove(g,type,entity,room,h){
  if(type==='rig'){
    if(entity.rack||Number.isInteger(entity.u))return 'Смонтированное устройство перемещается вместе со стойкой или на другой U.';
    if(!['idle','mine'].includes(entity.mode)||h.rigLocked(entity.id))return 'Устройство занято клиентом, моделью, хранилищем или обслуживанием.';
  }else if(entity.legacy)return 'Этот модуль закреплён на стене.';
  else if(g.rigs.some(r=>r.room===room&&r.rack===entity.id&&(!['idle','mine'].includes(r.mode)||h.rigLocked(r.id)))||
    g.contracts.some(c=>c.room===room&&(c.key==='room'||c.mounts?.some(m=>m.rack===entity.id))))return 'Модуль защищён действующим заказом или обслуживанием.';
  if(type==='unit'&&entity.kind!=='rack'&&g.contracts.some(c=>c.room===room))return 'Сначала закончи действующие договоры, прежде чем передвигать инженерное оборудование.';
  return null;
}
export function freeBuildAction(g,action,args,h){
  const room=g.room, hall=Array.isArray(g.systems[room].units);
  if(g.scenario||g.challenge)return 'Свободная стройка доступна в основной игре.';
  if(g.contracts.some(c=>c.room===room&&c.key==='room'))return 'Зал целиком передан арендатору.';
  const reversing=action==='freeUndo', remembered=reversing?g.freeUndo:null;
  if(reversing&&(!remembered||remembered.room!==room))return 'Здесь ещё нет переноса для отмены.';
  if(action==='furnitureMove'||remembered?.type==='furniture')return moveFurniture(g,args,remembered);
  const type=reversing?remembered.type:action==='freeWorkshop'?'rig':args.type;
  if(type!=='rig'&&type!=='unit')return 'Выбери тип оборудования.';
  const id=reversing?remembered.id:args.id;
  const moving=reversing||action==='freeMove', isWorkshop=action==='freeWorkshop';
  const unit=moving?find(g,type,id,room):null;
  if(moving&&!unit)return 'Оборудование не найдено на этой площадке.';
  if(unit){
    const reason=blockMove(g,type,unit,room,h);if(reason)return reason;
  }
  const offer=type==='rig'&&!moving?(isWorkshop?h.workshopSpec(args.id):Object.hasOwn(h.rigs,args.kind)?h.rigs[args.kind]:null):null;
  const kind=unit?.kind??(offer?.renderKind??args.kind);
  if(type==='rig'&&!moving&&!offer)return 'Выбери готовое устройство или собранный компьютер.';
  if(type==='unit'&&!hall)return 'Стойки и инженерные модули устанавливаются в машинном зале.';
  if(offer&&isWorkshop&&offer.u>0)return 'Это шасси должно быть установлено в стойку по высоте U.';
  const target=reversing?remembered.before:args;
  const query={...target,room,type,kind,id:moving?unit.id:undefined,support:target.surface??target.support,restoreLegacy:reversing&&!remembered.explicit};
  const trial=previewFreePlacement(g,query);
  if(!trial.ok)return trial.error??'Здесь нельзя поставить оборудование.';
  const placement=trial.placement;
  if(moving){
    const before=placementFor(g,unit,room,type), original=Object.hasOwn(unit,'placement');
    if(reversing&&!remembered.explicit)delete unit.placement;else unit.placement=placement;
    if(type==='unit')unit.rotation=((Math.round(placement.yaw/(Math.PI/2))%4)+4)%4;
    if(reversing)delete g.freeUndo;
    else g.freeUndo={room,type,id:unit.id,before,explicit:original};
    return null;
  }
  if(action!=='freeBuy'&&!isWorkshop)return 'Неизвестный режим стройки.';
  if(type==='unit')return h.installUnit(placement,args);
  const slot=nextFloorSlot(g,room);
  if(slot===null)return 'На этой площадке установлено слишком много отдельных устройств.';
  if(isWorkshop)return h.installWorkshop(args.id,slot,placement);
  if(g.cash<offer.price)return 'Не хватает денег.';
  h.cash(-offer.price,offer.name);
  g.rigs.push({id:g.nextId++,kind:args.kind,slot,room,mode:'idle',temp:23,tripped:false,placement});
  g.marks.bought=true;
  return null;
}
export function validateFreeUndo(g){
  const u=g.freeUndo;
  if(u===undefined)return true;
  if(u?.type==='furniture')return Number.isInteger(u.room)&&!!g.systems[u.room]&&furnitureKeys(g.systems[u.room]).includes(u.id)&&(u.before===null||validPose(u.before));
  return Boolean(u&&(u.type==='unit'?typeof u.id==='string'&&u.id.length<=42:u.type==='rig'&&Number.isSafeInteger(u.id)&&u.id>0)&&
    Number.isInteger(u.room)&&u.room>=0&&u.room<g.rooms&&typeof u.explicit==='boolean'&&u.before&&
    ['floor','desk','bench'].includes(u.before.surface)&&['x','z','y','yaw'].every(key=>Number.isFinite(u.before[key])&&Math.abs(u.before[key])<100));
}
