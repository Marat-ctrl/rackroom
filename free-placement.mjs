import {hallLayout,adjacentHallSlots} from './hall-layouts.mjs';

const quarter=Math.PI/2, circle=Math.PI*2;
const garageSlots=[[-3.1,-1.7],[0,-1.7],[3.1,-1.7],[-3.1,1.3],[0,1.3],[3.1,1.3]];
const wallSlots={[-1]:[-4.82,-4.40],[-2]:[4.88,-4.40],[-3]:[-4.95,-.86],[-4]:[-4.95,1.58]};
const box=(x,z,halfWidth,halfDepth,height=1,yaw=0)=>({x,z,halfWidth,halfDepth,height,yaw});
export const SITE_GEOMETRY=Object.freeze({
  bedroom:{
    halfWidth:3.77,halfDepth:3.05,
    supports:{desk:{...box(0,-.8,.9415,.5145),y:.73}},
    furniture:[box(-2.56,.43,.93,1.30,1.11),box(-1.38,-.76,.27,.27,.74),
      {...box(0,-.8,.9415,.5145,.73),supports:'desk'},box(0,.54,.32,.32,.99),box(2.75,-2.49,.76,.38,1.02)],
    props:{desk:[box(.775,-1.138,.102,.102),box(-.392,-.75,.36,.13),box(-.359,-.38,.28,.08),box(.089,-.394,.0825,.0975)]}
  },
  garage:{
    halfWidth:4.76,halfDepth:3.76,
    supports:{bench:{...box(1.68,-3.21,2.325,.425),y:.9265}},
    furniture:[{...box(1.68,-3.21,2.325,.425,.9265),supports:'bench'},box(-2.84,-3.31,.96,.37,2.25)],
    props:{bench:[box(-.39,-3.19,.13,.265),box(1.08,-3.39,.38,.12),box(.97,-2.977,.26,.08),
      box(2.44,-3.113,.17,.245),box(3.60,-3.037,.21,.13)]}
  }
});
const unitHeights={rack:2.2,feed:1.75,cool:1.57,ups:1.2,net:1.36,
  'feed-high':2.03,'ups-long':1.76,'cool-row':1.96,'cool-liquid':1.96};
const ventProtrusion={'feed-high':.72,'ups-long':.74,'cool-row':.71,'cool-liquid':.75};
export function placementFootprint(type,kind,surface='floor'){
  if(type==='furniture')return furnitureTypes[kind];
  if(type==='unit')return {halfWidth:.60,halfDepth:ventProtrusion[kind]??.69,height:unitHeights[kind]??1.7};
  if(surface!=='floor')return {halfWidth:.21,halfDepth:.31,height:.58};
  return {halfWidth:.72,halfDepth:.56,height:kind==='asic'?1.04:1.30};
}
const normalizedYaw=yaw=>((yaw%circle)+circle)%circle;
const hall=(g,room)=>Array.isArray(g.systems[room]?.units);
const [bed,stand,desk,chair,dresser]=SITE_GEOMETRY.bedroom.furniture;
const [bench,shelf]=SITE_GEOMETRY.garage.furniture;
const furnitureGroup=new Map([[bed,'bed'],[stand,'stand'],[desk,'desk'],[chair,'desk'],[dresser,'dresser'],[bench,'bench'],[shelf,'shelf']]);
export const furnitureTypes={
  bed:{...bed,name:'Кровать'},stand:{...stand,name:'Тумба с лампой'},desk:{...desk,height:1.52,name:'Стол с ПК и креслом'},
  dresser:{...dresser,name:'Комод'},rug:{...box(1.75,1.405,.83,1.12,.04),name:'Ковёр'},
  bench:{...bench,height:2.08,name:'Верстак с инструментами'},shelf:{...shelf,name:'Стеллаж'},
  cart:{...box(0,0,.48,.32,1.03),name:'Сервисная тележка'}
};
export function furnitureKeys(sys){
  return sys.site==='bedroom'?['desk','bed','stand','dresser','rug']:Array.isArray(sys.units)?['cart']:['bench','shelf'];
}
export function relocate(p,from,to){
  if(!p||!to)return p;
  const angle=to.yaw-from.yaw,c=Math.cos(angle),s=Math.sin(angle),x=p.x-from.x,z=p.z-from.z;
  return {...p,x:to.x+x*c+z*s,z:to.z+z*c-x*s,yaw:normalizedYaw((p.yaw??0)+angle)};
}
function furnished(base,layout){
  if(!layout)return base;
  const supports={},props={},furniture=[];
  for(const piece of base.furniture){
    const kind=furnitureGroup.get(piece);
    const move=p=>relocate(p,furnitureTypes[kind],layout[kind]);
    furniture.push(move(piece));
    if(piece.supports){
      supports[kind]=move(base.supports[kind]);
      props[kind]=base.props[kind].map(move);
    }
  }
  if(layout.cart)furniture.push({...furnitureTypes.cart,x:layout.cart.x,z:layout.cart.z,yaw:layout.cart.yaw});
  return {...base,supports,props,furniture};
}
function furnitureTrial(g,room,kind,point,quick){
  const sys=g.systems[room],base=furnitureTypes[kind],layout={...sys.furniture};
  if(!furnitureKeys(sys).includes(kind))return fail('Здесь нет такого предмета.');
  const from=layout[kind]??base;
  if(point)layout[kind]=point;else delete layout[kind];
  const to=point??base;
  const details={placement:{...to,y:0,surface:'floor'},footprint:base};
  const moved=g.rigs.map(r=>r.room===room&&r.placement?.surface===kind?{...r,placement:relocate(r.placement,from,to)}:r);
  const trial={...g,systems:g.systems.map((s,i)=>i===room?{...sys,furniture:layout}:s),rigs:moved};
  const bounds=placementBounds(trial,room),wall=box(0,0,bounds.halfWidth,bounds.halfDepth);
  const pieces=bounds.furniture,items=roomItems(trial,room),floor=items.filter(i=>i.surface==='floor');
  const obstacles=[...floor,...hallDividers(g,room),roomApron(bounds)];
  if(layout.rug&&!inside({...furnitureTypes.rug,...layout.rug},wall))return fail('Ковёр выходит за стены.',details);
  for(const [i,p] of pieces.entries()){
    if(!inside(p,wall,.005))return fail('Мебель выходит за стены.',details);
    // The original bed and nightstand share two centimetres of trim.
    if(pieces.slice(i+1).some(q=>!(p===bed&&q===stand)&&overlaps(p,q))||obstacles.some(q=>overlaps(p,q,0)))
      return fail('Здесь мебель, оборудование или проход. Выбери другое место.',details);
  }
  if(!quick&&kind!=='rug'){
    const old=placementBounds(g,room),before=checks(old,[...old.furniture,...floor]),after=checks(bounds,[...pieces,...floor]);
    for(const item of items){
      const previous=item.surface===kind?relocate(item,to,from):item;
      if(canApproach(previous,old,before)&&!canApproach(item,bounds,after))return fail('Оставь проход к оборудованию.',details);
    }
    const work=bounds.supports.desk??bounds.supports.bench;
    if(work&&![-.68,.68,0].some(x=>{const p=relocate({x,z:work.halfDepth+.42},box(0,0,0,0),work);return after(p.x,p.z)}))
      return fail('Оставь место перед рабочим столом.',details);
  }
  return {ok:true,...details,layout,moved};
}
export function moveFurniture(g,args,undo){
  const sys=g.systems[g.room],kind=undo?undo.id:args.kind;
  const result=undo?furnitureTrial(g,g.room,kind,undo.before,false):previewFreePlacement(g,{...args,room:g.room,type:'furniture',quick:false});
  if(!result.ok)return result.error;
  if(undo)delete g.freeUndo;
  else g.freeUndo={room:g.room,type:'furniture',id:kind,before:sys.furniture?.[kind]??null};
  sys.furniture=result.layout;
  for(const r of result.moved)if(r.room===g.room&&r.placement?.surface===kind)g.rigs.find(other=>other.id===r.id).placement=r.placement;
  return null;
}
export const validPose=p=>p&&Object.keys(p).length===3&&[p.x,p.z,p.yaw].every(Number.isFinite)&&p.yaw>=0&&p.yaw<circle;
export function placementBounds(g,room=g.room){
  if(g.systems[room]?.site==='bedroom')return furnished(SITE_GEOMETRY.bedroom,g.systems[room].furniture);
  if(!hall(g,room))return furnished(SITE_GEOMETRY.garage,g.systems[room]?.furniture);
  const layout=hallLayout(g,room);
  return furnished({halfWidth:layout.width/2-.23,halfDepth:layout.depth/2-.23,supports:{}, furniture:[],props:{}},g.systems[room].furniture);
}
export function legacyPlacement(g,entity,room=entity.room??g.room,type='rig'){
  const yaw=type==='unit'?(entity.rotation??0)*quarter:0;
  if(type==='rig'&&g.systems[room]?.site==='bedroom'&&entity.slot===0)return relocate({x:.32,z:-.8,y:.73,yaw,surface:'desk'},desk,g.systems[room].furniture?.desk);
  const point=hall(g,room)?(hallLayout(g,room).slots[entity.slot]??wallSlots[entity.slot]):garageSlots[entity.slot];
  return point?{x:point[0],z:point[1],y:0,yaw,surface:'floor'}:null;
}
export function placementFor(g,entity,room=entity.room??g.room,type='rig'){
  if(type==='rig'&&entity.rack!=null){
    const rack=g.systems[room]?.units?.find(unit=>unit.id===entity.rack);
    if(rack)return placementFor(g,rack,room,'unit');
  }
  return entity.placement??legacyPlacement(g,entity,room,type);
}

const axes=yaw=>[[Math.cos(yaw),-Math.sin(yaw)],[Math.sin(yaw),Math.cos(yaw)]];
const dot=([x,z],[a,b])=>x*a+z*b;
const axesFor=o=>o.axes??axes(o.yaw);
function extent(o,axis){
  const [u,v]=axesFor(o);
  return Math.abs(dot(u,axis))*o.halfWidth+Math.abs(dot(v,axis))*o.halfDepth;
}
function overlaps(a,b,clearance=.012){
  const offset=[a.x-b.x,a.z-b.z];
  return [...axesFor(a),...axesFor(b)].every(axis=>Math.abs(dot(offset,axis))<extent(a,axis)+extent(b,axis)+clearance);
}
function inside(a,b,padding=.02){
  if(b.yaw)return inside(relocate(a,b,{x:0,z:0,yaw:0}),{...b,x:0,z:0,yaw:0},padding);
  return Math.abs(a.x-b.x)+extent(a,[1,0])+padding<=b.halfWidth&&
         Math.abs(a.z-b.z)+extent(a,[0,1])+padding<=b.halfDepth;
}
function roomItems(g,room,skipType,skipId){
  const units=g.systems[room]?.units??[];
  const items=[];
  for(const [type,entities] of [['unit',units],['rig',g.rigs??[]]]){
    for(const entity of entities){
      if(type==='rig'&&(entity.room!==room||entity.rack!=null))continue;
      if(type===skipType&&entity.id===skipId)continue;
      const p=placementFor(g,entity,room,type);
      if(!p)continue;
      const footprint=placementFootprint(type,entity.variant??entity.kind,p.surface);
      items.push({...p,...footprint,axes:axes(p.yaw),type,id:entity.id,slot:entity.slot,kind:entity.kind});
    }
  }
  return items;
}
function hallDividers(g,room){
  if(!hall(g,room))return [];
  const layout=hallLayout(g,room);
  return (g.systems[room].airflow?.baffles??[]).flatMap(({a,b})=>{
    if(!adjacentHallSlots(layout,a,b))return [];
    const [x,z]=layout.slots[a],[nx,nz]=layout.slots[b],across=Math.abs(x-nx)>Math.abs(z-nz);
    return [box((x+nx)/2,(z+nz)/2,across?.035:.775,across?.775:.035,2.1)];
  });
}
const walkRadius=.22;
const roomApron=bounds=>box(0,bounds.halfDepth-.51,.55,.42);
const checks=(bounds,obstacles)=>{
  const stride=.23, x0=-bounds.halfWidth+walkRadius,z0=-bounds.halfDepth+walkRadius;
  const cols=Math.floor(-2*x0/stride)+1,rows=Math.floor(-2*z0/stride)+1;
  const visited=new Uint8Array(cols*rows),queue=[];
  const solid=obstacles.map(o=>({...o,axes:axesFor(o)}));
  const open=(x,z)=>!solid.some(o=>{
    const dx=x-o.x,dz=z-o.z,[[ux,uz],[vx,vz]]=o.axes;
    return Math.abs(dx*ux+dz*uz)<o.halfWidth+walkRadius&&Math.abs(dx*vx+dz*vz)<o.halfDepth+walkRadius;
  });
  const put=(col,row)=>{
    if(col<0||row<0||col>=cols||row>=rows)return;
    const i=row*cols+col;
    if(visited[i])return;
    if(!open(x0+col*stride,z0+row*stride)){visited[i]=2;return;}
    visited[i]=1;queue.push(i);
  };
  const entry=roomApron(bounds);
  put(Math.round((entry.x-x0)/stride),Math.round((entry.z-z0)/stride));
  for(let i=0;i<queue.length;i++){
    const c=queue[i]%cols,r=Math.floor(queue[i]/cols);
    put(c+1,r);put(c-1,r);put(c,r+1);put(c,r-1);
  }
  const near=(x,z,range=.35)=>{
    const col0=Math.round((x-x0)/stride),row0=Math.round((z-z0)/stride), span=Math.ceil(range/stride);
    for(let r=Math.max(0,row0-span);r<=Math.min(rows-1,row0+span);r++){
      for(let c=Math.max(0,col0-span);c<=Math.min(cols-1,col0+span);c++){
        if(visited[r*cols+c]===1&&Math.hypot(x0+c*stride-x,z0+r*stride-z)<=range)return true;
      }
    }
    return false;
  };
  return near;
};
function canApproach(item,bounds,reachable){
  const surface=item.surface!=='floor'?bounds.supports[item.surface]:undefined;
  const center=surface??item;
  const [[ux,uz],[vx,vz]]=surface?axesFor(surface):axesFor(item);
  if(surface)return [0,-.31,.31].some(offset=>{
    const d=center.halfDepth+.39-dot([item.x-center.x,item.z-center.z],[vx,vz]);
    return reachable(item.x+vx*d+ux*offset,item.z+vz*d+uz*offset);
  });
  const approach=[[vx,vz,item.halfDepth]];
  if(item.kind!=='rack')approach.push([-vx,-vz,item.halfDepth],[ux,uz,item.halfWidth],[-ux,-uz,item.halfWidth]);
  return approach.some(([x,z,d])=>reachable(item.x+x*(d+.39),item.z+z*(d+.39)));
}
function pathConflict(candidate,items,bounds,furniture){
  const floor=items.filter(o=>o.surface==='floor');
  const before=checks(bounds,[...furniture,...floor]);
  const after=candidate.surface==='floor'?checks(bounds,[...furniture,...floor,candidate]):before;
  if(!canApproach(candidate,bounds,after))
    return 'Не подойти к '+(candidate.kind==='rack'?'передней двери новой стойки. Оставь проход перед ней.':'новому устройству. Оставь проход со стороны доступа.');
  if(candidate.surface==='floor'){
    for(const item of items)if(canApproach(item,bounds,before)&&!canApproach(item,bounds,after)){
      if(item.kind==='rack')return 'Нет доступа к передней двери стойки '+String(item.slot+1).padStart(2,'0')+'.';
      return 'Нет доступа к оборудованию '+String(item.slot+1).padStart(2,'0')+'.';
    }
    for(const x of [-bounds.halfWidth+.63,bounds.halfWidth-.63]){
      if(before(x,-bounds.halfDepth+.63)&&!after(x,-bounds.halfDepth+.63))
        return 'Перекрыт дальний '+(x<0?'левый':'правый')+' проход. Из входа нет доступа.';
    }
  }
  return null;
}
const fail=(error,details={})=>({ok:false,error,...details});
export function previewFreePlacement(g,args){
  const {type='rig',id,room=g.room,quick=false}=args;
  if(!g.systems[room]||!['rig','unit','furniture'].includes(type))return fail('Неизвестная площадка.');
  const entity=type==='rig'?g.rigs?.find(e=>e.id===id):
    g.systems[room].units?.find(e=>e.id===id);
  if(entity?.rack!=null)return fail('Этот сервер закреплён в стойке. Перемести стойку или сначала сними сервер.');
  const kind=args.kind??entity?.kind;
  if(!kind)return fail('Не указано оборудование.');
  if(type==='unit'&&!hall(g,room))return fail('Инженерный модуль устанавливается только в машинном зале.');
  let {x,z,yaw=entity?.placement?.yaw??(type==='unit'?(entity?.rotation??0)*quarter:0)}=args;
  if(![x,z,yaw].every(Number.isFinite))return fail('Укажи координаты на плане.');
  if(args.snap){
    x=Math.round(x*4)/4;
    z=Math.round(z*4)/4;
    yaw=Math.round(yaw/quarter)*quarter;
  }
  yaw=normalizedYaw(yaw);
  if(type==='furniture')return furnitureTrial(g,room,kind,{x,z,yaw},quick);
  const bounds=placementBounds(g,room);
  const supportArg=args.support??'auto';
  const surface=supportArg==='auto'?Object.keys(bounds.supports).find(key=>inside(box(x,z,0,0),bounds.supports[key],0))??'floor':supportArg;
  const support=bounds.supports[surface];
  if(surface!=='floor'&&(!support||type!=='rig'||kind==='gpu-server'||kind==='gpu-inference'||kind==='asic'))return fail('Оборудование не подходит для этой поверхности.');
  const placement={x,z,y:support?.y??0,yaw,surface};
  const footprint=placementFootprint(type,entity?.variant??args.variant??kind,surface);
  const candidate={...placement,...footprint,axes:axes(yaw),type,kind};
  const details={placement,footprint};
  // Legacy wall and desktop props were authored before free placement. Undo can
  // return an old model to that exact anchor, but new placements cannot use it.
  const legacy=args.restoreLegacy&&entity
    ?legacyPlacement(g,{...entity,rotation:yaw/quarter},room,type):null;
  const restoring=legacy&&legacy.x===x&&legacy.z===z&&legacy.surface===surface&&legacy.yaw===yaw;
  if(!restoring&&!inside(candidate,support??box(0,0,bounds.halfWidth,bounds.halfDepth)))return fail(support?'Корпус выходит за край столешницы.':'Оборудование выходит за стены помещения.',details);
  const furniture=[...bounds.furniture,...hallDividers(g,room)];
  const occupied=roomItems(g,room,type,id);
  const fixed=surface==='floor'?[...furniture,roomApron(bounds)]:bounds.props[surface]??[];
  if((!restoring||surface==='floor'&&g.systems[room].furniture)&&fixed.some(item=>overlaps(candidate,item,surface==='floor'?.012:.004)))return fail(surface==='floor'?'Здесь стоит мебель, перегородка или начинается проход.':'На столешнице в этом месте уже есть предмет.',details);
  const conflict=occupied.find(item=>item.surface===surface&&overlaps(candidate,item));
  if(conflict)return fail(conflict.kind==='rack'?'Этот корпус пересекает стойку '+String(conflict.slot+1).padStart(2,'0')+'.':'Корпуса пересекаются: оборудование на месте '+String(conflict.slot+1).padStart(2,'0')+'.',details);
  if(!restoring&&!quick){
    const reason=pathConflict(candidate,occupied,bounds,furniture);
    if(reason)return fail(reason,details);
  }
  return {ok:true,error:null,...details};
}

export function validateFreePlacements(g){
  return g.systems.every((sys,room)=>{
    if(sys.furniture!==undefined){
      if(!sys.furniture||typeof sys.furniture!=='object'||Array.isArray(sys.furniture))return false;
      const keys=Object.keys(sys.furniture);
      if(keys.some(k=>!furnitureKeys(sys).includes(k)||!validPose(sys.furniture[k])))return false;
      if(keys.length&&!furnitureTrial(g,room,keys[0],sys.furniture[keys[0]],true).ok)return false;
    }
    for(const [type,entities] of [['unit',sys.units??[]],['rig',(g.rigs??[]).filter(r=>r.room===room)]]){
      for(const entity of entities){
        if(!Object.hasOwn(entity,'placement'))continue;
        const p=entity.placement;
        if(!p||![p.x,p.z,p.y,p.yaw].every(Number.isFinite)||p.yaw<0||p.yaw>=circle||
          !['floor','desk','bench'].includes(p.surface))return false;
        const result=previewFreePlacement(g,{type,room,id:entity.id,x:p.x,z:p.z,yaw:p.yaw,support:p.surface,quick:true});
        if(!result.ok||Math.abs(result.placement.y-p.y)>1e-6)return false;
      }
    }
    return true;
  });
}
