import {designWorkshopBuild,workshopParts} from './workshop.mjs';
import {shopQuote,stores} from './net-shops.mjs';
import {providerStatus} from './internet-providers.mjs';
import {liveRoomStatus,rackZone,roomLoad} from './sim.mjs';

export const upgradeWorkloads=Object.freeze({
  api:'Пиковая нагрузка API',
  training:'Обучение · данные читаются с диска',
  cached:'Обучение · данные уже в памяти',
  storage:'Хранилище · передача по сети',
  mining:'Добыча'
});
const arrays={gpu:'gpus',ram:'ram',drive:'drives'};
const n=x=>Math.round(x*100)/100;
const option=(id,label)=>({id,label});
export function upgradeSlots(g,buildId,partId){
  const build=g.workshop?.builds.find(row=>row.id===Number(buildId));
  const part=typeof partId==='string'&&Object.hasOwn(workshopParts,partId)?workshopParts[partId]:null;
  if(!build||!part)return [];
  const field=arrays[part.category];
  if(!field)return [option(0,'Заменить '+(workshopParts[build.config[part.category]]?.name??'деталь'))];
  return [...build.config[field].map((id,i)=>option(i,'Позиция '+(i+1)+' · '+workshopParts[id].name)),
    option(build.config[field].length,'Добавить ещё одну деталь')];
}
function network(g,build){
  const rig=g.rigs.find(r=>r.id===build.rigId);
  const room=rig?.room??g.room;
  const zone=rig?rackZone(g,rig):0;
  const port=roomLoad(g,room).zones.find(z=>z.zone===zone);
  const status=liveRoomStatus(g,room).find(z=>z.zone===zone);
  const own=g.models?.some(m=>m.phase==='live'&&m.ids?.includes(rig?.id))?1:0;
  return {room,installed:!!rig,line:providerStatus(g,room).limit,
    available:Math.max(0,Math.min(port?.net??0,status?.netAvailable??0)-Math.max(0,(port?.reservedNet??0)-own))};
}
function estimate(spec,workload,net){
  const gbps=Math.min(spec.networkGbps,net.available);
  const connection=net.line!==null&&net.line<=net.available+1e-8&&net.line<=spec.networkGbps
    ?'Канал провайдера':net.available<spec.networkGbps?'Свободная сеть площадки':'Интерфейс сборки';
  let local,value,unit,limit;
  switch(workload){
    case 'api': {
      // Fixed heavy-API scenario. This ceiling is a forecast, not an actual SLA or benchmark result.
      const linkRate=gbps*120;
      local=spec.compute*spec.apiFactor*32;
      value=Math.min(local,linkRate);
      unit='запр./ч';limit=linkRate<local-1e-8?connection:spec.bottlenecks.api==='Сетевой канал'?'Вычисления сборки':spec.bottlenecks.api;
      break;
    }
    case 'training':
    case 'cached': {
      const inMemory=workload==='cached';
      const factor=inMemory?Math.min(1.2,Math.max(.78,.74+spec.ramGb/320)):spec.trainFactor;
      value=local=spec.compute*factor;unit='ед./ч';
      limit=inMemory&&spec.bottlenecks.training==='Чтение набора данных'?'Вычисления GPU':spec.bottlenecks.training;
      break;
    }
    case 'storage':
      local=spec.readMBps;value=Math.min(local,gbps*125*.93);
      unit='МБ/с';limit=value<local-1e-8?connection:spec.drives.some(p=>p.media==='hdd')?'Накопители / задержка':'Массив и адаптер';
      break;
    case 'mining':
      local=value=spec.rate;unit='ед./ч';limit=spec.bottlenecks.mining;
  }
  return {value:n(value),local:n(local),unit,limit,gbps:n(gbps),spec};
}
export function previewUpgrade(g,{partId,buildId,workload='api',slot=0,store='retail'}={}){
  const build=g.workshop?.builds.find(row=>row.id===Number(buildId));
  const part=typeof partId==='string'&&Object.hasOwn(workshopParts,partId)?workshopParts[partId]:null;
  const qty=typeof store==='string'&&Object.hasOwn(stores,store)?shopQuote(g,partId,store):null;
  const quote={cost:qty?n(qty.unitCents*qty.min/100):null,minQty:qty?.min??null,available:qty?.open===true};
  const empty={build,part,workload,slot,...quote,network:null,before:null,after:null};
  const error=(message,extras={})=>({...empty,...extras,error:message});
  if(!part)return error('Выбери деталь в каталоге.');
  if(!build)return error('Сначала создай сборку в мастерской. Готовые устройства без списка деталей не сравниваются.');
  if(!Object.hasOwn(upgradeWorkloads,workload))return error('Выбери тип нагрузки.');
  const before=designWorkshopBuild(build.config).spec;
  if(!before)return error('Эту конфигурацию не удалось проверить.');
  const net=network(g,build), old=estimate(before,workload,net);
  const config={...build.config};
  const slots=upgradeSlots(g,buildId,partId);
  slot=Number(slot);
  if(!Number.isInteger(slot)||!slots.some(option=>option.id===slot))return error('Выбери позицию для детали.',{before:old,network:net});
  const field=arrays[part.category];
  let removed;
  if(field){
    config[field]=[...config[field]];
    removed=config[field][slot]??null;
    config[field][slot]=part.id;
  }else{
    removed=config[part.category]??null;
    config[part.category]=part.id;
  }
  const check=designWorkshopBuild(config);
  if(check.error)return error(check.error,{before:old,network:net,issues:check.issues});
  return {...empty,slot,network:net,removed,error:null,before:old,after:estimate(check.spec,workload,net)};
}
