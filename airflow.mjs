import {adjacentHallSlots,hallLayouts,layoutForSystem} from './hall-layouts.mjs';
import {compareFloorWalk,grilleBlocksBaffle,installedDucts} from './floor-plan.mjs';

export const airflowPrices={blanking:40,baffle:75};
export const initialAirflow=()=>({enabled:true,blanked:[],baffles:[]});

const flows=[[0,1],[1,0],[0,-1],[-1,0]];
export const hallAirflowPoint=slot=>hallLayouts.standard.slots[slot];
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const minus=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const flip=v=>[-v[0],-v[1]];
const length=v=>Math.hypot(...v);
const round=n=>Math.round(n*100)/100;
function facing(unit){
  return unit.placement?[Math.sin(unit.placement.yaw),Math.cos(unit.placement.yaw)]:flows[unit.rotation??0]??flows[0];
}
function key(a,b){return Math.min(a,b)+':'+Math.max(a,b);}

export function previewTreatment(sys,action,args={}){
  const before=sys.airflow??{enabled:false,blanked:[],baffles:[]};
  const failed=error=>({error,price:0,config:before});
  if(!Array.isArray(sys.units))return failed('Схема потоков доступна в машинном зале.');
  const config={enabled:true,blanked:[...before.blanked],baffles:[...before.baffles]};
  if(action==='airflowMode'){
    if(typeof args.on!=='boolean')return failed('Выбери режим потоков.');
    config.enabled=args.on;
    return {error:null,price:0,config};
  }
  if(action==='blankRack'){
    if(!sys.units.some(unit=>unit.kind==='rack'&&unit.id===args.id))return failed('Выбери стойку.');
    if(config.blanked.includes(args.id))return failed('На этой стойке уже есть заглушки.');
    config.blanked.push(args.id);
    return {error:null,price:airflowPrices.blanking,config};
  }
  if(action==='baffleAisle'){
    const {a,b}=args;
    if(!adjacentHallSlots(layoutForSystem(sys),a,b))return failed('Выбери две соседние площадки, между которыми проходит проход.');
    if(!sys.units.some(unit=>unit.kind==='rack'&&(unit.slot===a||unit.slot===b)))return failed('Рядом с перегородкой должна быть стойка.');
    if(config.baffles.some(item=>key(item.a,item.b)===key(a,b)))return failed('Здесь уже стоит перегородка.');
    if(grilleBlocksBaffle(sys,a,b))return failed('Сначала убери напольную решётку из этого прохода.');
    config.baffles.push({a:Math.min(a,b),b:Math.max(a,b)});
    if(!compareFloorWalk(sys,sys.units,config.baffles).preserved)return failed('Перегородка перекроет доступ к стойке.');
    return {error:null,price:airflowPrices.baffle,config};
  }
  return failed('Неизвестное изменение схемы потоков.');
}
export function validateAirflow(sys){
  const state=sys.airflow;
  if(state===undefined)return true;
  const layout=layoutForSystem(sys), rows=layout.slots.length/layout.columns;
  const aisleCount=rows*(layout.columns-1)+(rows-1)*layout.columns;
  if(!Array.isArray(sys.units)||!state||typeof state.enabled!=='boolean'||
    !Array.isArray(state.blanked)||state.blanked.length>layout.slots.length||
    !Array.isArray(state.baffles)||state.baffles.length>aisleCount)return false;
  const blanks=new Set(state.blanked);
  if(blanks.size!==state.blanked.length||[...blanks].some(id=>!sys.units.some(u=>u.kind==='rack'&&u.id===id)))return false;
  const baffles=new Set();
  for(const barrier of state.baffles){
    if(!barrier||!adjacentHallSlots(layout,barrier.a,barrier.b))return false;
    const token=key(barrier.a,barrier.b);
    if(baffles.has(token))return false;
    baffles.add(token);
  }
  return true;
}

function coolCoverage(rack,coolers){
  let uncovered=1;
  for(const cooler of coolers){
    if(cooler.zone!==rack.zone)continue;
    const ray=minus(rack.point,cooler.point), d=length(ray);
    if(d===0||d>8.5)continue;
    const outlet=dot(ray,flip(cooler.front))/d, intake=dot(flip(ray),rack.front)/d;
    if(outlet<.8||intake<.15)continue;
    const strength=.70*outlet*intake*clamp(1.0-d/12,0,1)*cooler.operatingFraction;
    uncovered*=1-strength;
  }
  return 1-uncovered;
}
function ductDelivery(vent,zone,coolers){
  return Math.max(0,...coolers.filter(cooler=>cooler.zone===zone).map(cooler=>{
    const route=minus(vent.point,cooler.point), d=length(route);
    if(!(d>0&&d<=8.5))return 0;
    const heading=dot(route,flip(cooler.front))/d;
    // A branch can turn, but a grille in the discharge direction gets more flow.
    return (.28+.72*Math.max(0,heading)**2)*clamp(1-d/10.5,0,1)*cooler.operatingFraction;
  }));
}
function ductCoverage(rack,ducts,coolers,type){
  let uncovered=1;
  for(const vent of ducts){
    if(vent.vent!==type)continue;
    const ray=minus(vent.point,rack.point), d=length(ray);
    if(!(d>0&&d<3.6))continue;
    const bearing=dot(ray,type==='supply'?rack.front:flip(rack.front))/d;
    if(bearing<.15)continue;
    const drop=clamp(1-(d-1.10)/3.2,0,1);
    const strength=ductDelivery(vent,rack.zone,coolers)*bearing**2*drop*(type==='supply'?.42:.43);
    uncovered*=1-strength;
  }
  return 1-uncovered;
}
function exchangePlume(source,receiver,barriers){
  const ray=minus(receiver.point,source.point), d=length(ray);
  if(!(d>0&&d<=8.5))return 0;
  const rear=dot(ray,flip(source.front))/d, intake=dot(flip(ray),receiver.front)/d;
  const direct=Math.max(0,rear)**3*Math.max(0,intake)**2*Math.min(1,(2.55/d)**1.65);
  const mixing=.22/(1+d/2.5);
  const separated=barriers.has(key(source.slot,receiver.slot))?.20:1;
  return source.kw*(direct*13.5+mixing)*separated*(source.blanked?.89:1)*(receiver.blanked?.80:1)*(1-source.ductReturn);
}

const cached=new WeakMap();
const empty=Object.freeze({enabled:false,rows:Object.freeze([]),baffles:Object.freeze([]),vents:Object.freeze([])});
export function solveAirflow(system,{units=system.units,gears,zones,config=system.airflow,point}={}){
  if(!Array.isArray(units))return empty;
  const layout=layoutForSystem(system), coordinate=point??(slot=>layout.slots[slot]);
  const enabled=Boolean(config?.enabled), blanked=config?.blanked??[], baffles=config?.baffles??[];
  const shelves=units.filter(u=>u.kind==='rack'&&u.slot>=0);
  const usableCoolers=units.filter(u=>u.kind==='cool'&&u.slot>=0);
  const ducts=system.floorPlan?installedDucts(system):[];
  const rackPowers=shelves.map(unit=>{
    const zone=zones.find(z=>z.zone===(unit.zone??0));
    return gears.reduce((n,r)=>n+(r.rack===unit.id&&r.active&&(zone?.online??false)&&(!r.requiresNetwork||zone.network&&zone.net>0)?r.kw:0),0);
  });
  const stamp=JSON.stringify([layout.id,enabled,blanked,baffles,system.floorPlan?.vents,units.map(u=>[u.id,u.kind,u.slot,u.rotation,u.zone,u.placement]),rackPowers,
    zones.map(z=>[z.zone,z.roomTemp,z.online,z.cool,z.cooling])]);
  const prev=cached.get(system);
  if(prev?.stamp===stamp&&prev.point===point)return prev.report;
  const barriers=new Set(baffles.map(b=>key(b.a,b.b)));
  const racks=shelves.map((u,i)=>({...u,zone:u.zone??0,point:u.placement?[u.placement.x,u.placement.z]:coordinate(u.slot),front:facing(u),blanked:blanked.includes(u.id),kw:rackPowers[i]}));
  const coolers=usableCoolers.map(u=>{
    const zone=zones.find(z=>z.zone===(u.zone??0));
    return {...u,zone:u.zone??0,point:u.placement?[u.placement.x,u.placement.z]:coordinate(u.slot),front:facing(u),
      operatingFraction:zone?.online&&zone.cool>0?clamp(zone.cooling/zone.cool,0,1):0};
  });
  for(const rack of racks){
    rack.ductSupply=enabled?ductCoverage(rack,ducts,coolers,'supply'):0;
    rack.ductReturn=enabled?ductCoverage(rack,ducts,coolers,'return'):0;
  }
  const rows=racks.map(rack=>{
    const roomTemp=zones.find(z=>z.zone===rack.zone)?.roomTemp??22;
    const fanCoverage=enabled?coolCoverage(rack,coolers):0;
    const incoming=(1-fanCoverage)*(1-rack.ductSupply);
    const contributors=[];
    if(enabled)for(const source of racks){
      if(source===rack||source.kw===0)continue;
      const degrees=exchangePlume(source,rack,barriers)*incoming;
      if(degrees>=.04)contributors.push(Object.freeze({id:source.id,slot:source.slot,degrees:round(degrees)}));
    }
    contributors.sort((a,b)=>b.degrees-a.degrees||a.slot-b.slot);
    const ownSpill=enabled?rack.kw*(rack.blanked?.23:.85)*incoming*(1-rack.ductReturn):0;
    const recirculation=clamp(contributors.reduce((n,x)=>n+x.degrees,ownSpill),0,56);
    const inlet=round(roomTemp+recirculation);
    const exhaust=round(inlet+(rack.kw>0?Math.min(42,8+rack.kw*10):0));
    return Object.freeze({id:rack.id,slot:rack.slot,rotation:rack.rotation,zone:rack.zone,kw:round(rack.kw),blanked:rack.blanked,
      inlet,exhaust,recirculation:round(recirculation),fanCoverage:round(fanCoverage),ductSupply:round(rack.ductSupply),ductReturn:round(rack.ductReturn),contributors:Object.freeze(contributors)});
  });
  const report=Object.freeze({enabled,rows:Object.freeze(rows),baffles:Object.freeze(baffles.map(b=>Object.freeze({...b}))),
    vents:Object.freeze(ducts.map(node=>Object.freeze({...node,point:Object.freeze(node.point)})))});
  cached.set(system,{stamp,point,report});
  return report;
}
