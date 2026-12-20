import {adjacentHallSlots,hallLayout,layoutForSystem} from './hall-layouts.mjs';
import {clearWalkPoint,walkSpawn} from './walk.mjs';

export const floorPlanPrices=Object.freeze({supply:55,return:40});
export const floorPlanRoles=Object.freeze(['rack','engineering','aisle']);
const ventTypes=Object.keys(floorPlanPrices);
const own=(dict,k)=>Object.hasOwn(dict,k);
const blankPlan=()=>({roles:{},vents:{}});
const planOf=sys=>sys.floorPlan??blankPlan();
const slotValid=(layout,slot)=>Number.isInteger(slot)&&slot>=0&&slot<layout.slots.length;
const idFrom=(row,column)=>row+':'+column;
const samePair=(a,b,c,d)=>(a===c&&b===d)||(a===d&&b===c);
const roomOf=(g,index)=>g.systems[index];

export function layoutRole(layout,slot){
  const restricted=layout.constraints?.engineeringSlots;
  return restricted?(restricted.includes(slot)?'engineering':'rack'):'mixed';
}
export function floorPlanRole(g,slot,room=g.room){
  const system=roomOf(g,room);
  if(!Array.isArray(system?.units))return 'mixed';
  return system.floorPlan?.roles[slot]??layoutRole(layoutForSystem(system),slot);
}
function roleMatchesLayout(layout,slot,role){
  const fixed=layoutRole(layout,slot);
  return role===null||role==='aisle'||fixed==='mixed'||fixed===role;
}
export function floorPlanAllows(system,slot,kind){
  const role=system?.floorPlan?.roles[slot]??layoutRole(layoutForSystem(system),slot);
  return role==='mixed'||(role==='rack'?kind==='rack':role==='engineering'&&kind!=='rack');
}
export function ductNode(layout,row,column){
  const rows=layout.slots.length/layout.columns;
  if(!Number.isInteger(row)||row<0||row>=rows-1||!Number.isInteger(column)||column<0||column>=layout.columns)return null;
  const a=row*layout.columns+column,b=a+layout.columns;
  const first=layout.slots[a],second=layout.slots[b];
  return {id:idFrom(row,column),row,column,a,b,point:[(first[0]+second[0])/2,(first[1]+second[1])/2],width:.56,depth:.29};
}
function ventDefinitions(layout,plan){
  const cells=[];
  for(let row=0;row<layout.slots.length/layout.columns-1;row++)
    for(let column=0;column<layout.columns;column++){
      const node=ductNode(layout,row,column);
      cells.push({...node,vent:plan.vents[node.id]??null});
    }
  return cells;
}
export function floorPlanVentCells(g,room=g.room){
  const sys=roomOf(g,room);
  return Array.isArray(sys?.units)?ventDefinitions(hallLayout(g,room),planOf(sys)):[];
}
export function installedDucts(system){
  return ventDefinitions(layoutForSystem(system),planOf(system)).filter(c=>c.vent!==null);
}
export function grilleBlocksBaffle(system,a,b){
  return installedDucts(system).some(vent=>samePair(vent.a,vent.b,a,b));
}

// Match the collision bounds in the walk-through. A flush floor grille has no collision.
function floorObstacles(layout,units,baffles){
  return [
    ...units.filter(u=>slotValid(layout,u.slot)).map(u=>{
      const [x,z]=layout.slots[u.slot];
      return {x,z,halfWidth:.60,halfDepth:.69};
    }),
    ...baffles.flatMap(b=>{
      if(!adjacentHallSlots(layout,b.a,b.b))return [];
      const [x,z]=layout.slots[b.a],[tx,tz]=layout.slots[b.b], alongZ=Math.abs(x-tx)>Math.abs(z-tz);
      return [{x:(x+tx)/2,z:(z+tz)/2,halfWidth:alongZ?.035:.775,halfDepth:alongZ?.775:.035}];
    })
  ];
}

const walkMemo=new WeakMap();
function walkAccess(system,units,baffles){
  const layout=layoutForSystem(system);
  const stamp=JSON.stringify([layout.id,units.map(u=>[u.id,u.slot]),baffles.map(b=>[b.a,b.b])]);
  const memo=walkMemo.get(system)??new Map();
  if(memo.has(stamp))return memo.get(stamp);
  const bounds={halfWidth:layout.width/2-.23,halfDepth:layout.depth/2-.23};
  const blocks=floorObstacles(layout,units,baffles), entrance=walkSpawn(bounds,blocks);
  const stride=.22, x0=-bounds.halfWidth+.23,z0=-bounds.halfDepth+.23;
  const cols=Math.floor((bounds.halfWidth-.23-x0)/stride)+1,rows=Math.floor((bounds.halfDepth-.23-z0)/stride)+1;
  const known=new Uint8Array(cols*rows), queue=[];
  const pointFor=(col,row)=>({x:x0+col*stride,z:z0+row*stride});
  const enqueue=(col,row)=>{
    if(col<0||row<0||col>=cols||row>=rows)return;
    const i=row*cols+col;
    if(known[i]||!clearWalkPoint(pointFor(col,row),bounds,blocks))return;
    known[i]=1;queue.push(i);
  };
  if(entrance){
    const c=Math.round((entrance.x-x0)/stride),r=Math.round((entrance.z-z0)/stride);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const p=pointFor(c+i,r+j);
      if(Math.hypot(p.x-entrance.x,p.z-entrance.z)<=.30)enqueue(c+i,r+j);
    }
  }
  for(let cursor=0;cursor<queue.length;cursor++){
    const i=queue[cursor], row=Math.floor(i/cols), col=i%cols;
    enqueue(col-1,row);enqueue(col+1,row);enqueue(col,row-1);enqueue(col,row+1);
  }
  const approaches=units.filter(u=>slotValid(layout,u.slot)&&u.kind==='rack').map(u=>{
    const [x,z]=layout.slots[u.slot];
    const centerC=Math.round((x-x0)/stride),centerR=Math.round((z-z0)/stride);
    const directions=new Set();
    for(let row=Math.max(0,centerR-7);row<Math.min(rows,centerR+8);row++)for(let col=Math.max(0,centerC-7);col<Math.min(cols,centerC+8);col++){
      if(!known[row*cols+col])continue;
      const p=pointFor(col,row),dx=p.x-x,dz=p.z-z;
      if(Math.abs(dx)>.88&&Math.abs(dx)<1.36&&Math.abs(dz)<.47)directions.add(dx>0?'east':'west');
      if(Math.abs(dz)>.95&&Math.abs(dz)<1.44&&Math.abs(dx)<.47)directions.add(dz>0?'south':'north');
    }
    return {id:u.id,slot:u.slot,sides:directions.size};
  });
  const access={entrance:Boolean(entrance),approaches};
  memo.set(stamp,access);
  if(memo.size>12)memo.delete(memo.keys().next().value);
  walkMemo.set(system,memo);
  return access;
}
export function compareFloorWalk(system,units=system.units,baffles=system.airflow?.baffles??[]){
  const before=walkAccess(system,system.units,system.airflow?.baffles??[]);
  const after=units===system.units&&baffles===(system.airflow?.baffles??null)?before:walkAccess(system,units,baffles);
  const blocked=after.approaches.filter(newRack=>!newRack.sides&&
    (before.approaches.find(oldRack=>oldRack.id===newRack.id)?.sides??1)>0).map(r=>r.id);
  return {preserved:!(before.entrance&&!after.entrance)&&blocked.length===0,blocked,
    entrance:after.entrance,approaches:after.approaches,flushVents:true};
}

function slotLocks(g,room,slots){
  const sys=roomOf(g,room), racks=new Set(sys.units.filter(u=>u.kind==='rack'&&slots.includes(u.slot)).map(u=>u.id));
  const rigIds=new Set(g.rigs.filter(r=>r.room===room&&slots.includes(r.slot)).map(r=>r.id));
  return g.contracts.filter(c=>c.room===room&&(
    c.key==='room'||c.legacySlots?.some(i=>slots.includes(i))||c.mounts?.some(m=>racks.has(m.rack))||
    c.ids?.some(id=>rigIds.has(id))
  ));
}
export const floorContractId=contract=>contract.id??contract.offer?.id??contract.key;
const contractIds=cs=>[...new Set(cs.map(floorContractId))];
export function floorContractsAt(g,slots,room=g.room){
  return contractIds(slotLocks(g,room,slots));
}

function measure(layout,plan){
  const count={rack:0,engineering:0,mixed:0,aisle:0};
  for(let i=0;i<layout.slots.length;i++){
    const role=plan.roles[i]??layoutRole(layout,i);
    if(role==='rack'||role==='mixed')count.rack++;
    if(role==='engineering'||role==='mixed')count.engineering++;
    if(role==='aisle'||role==='mixed')count[role]++;
  }
  return count;
}
function delta(a,b){
  return Object.fromEntries(Object.keys(a).map(k=>[k,b[k]-a[k]]));
}
export function previewFloorChange(g,args={}){
  const room=g.room,sys=roomOf(g,room), current=planOf(sys),layout=layoutForSystem(sys);
  const prior=measure(layout,current), noChange={rack:0,engineering:0,mixed:0,aisle:0};
  const result={error:null,price:0,plan:current,capacityDelta:noChange,affectedContracts:[],ventPoint:null,ventCell:null,activateAirflow:false,walkThrough:null};
  const fail=(error,details={})=>({...result,error,...details});
  if(!Array.isArray(sys.units))return fail('Разметка пола доступна в машинном зале.');
  const plan={roles:{...current.roles},vents:{...current.vents}};
  const exclusive=g.contracts.filter(c=>c.room===room&&c.key==='room');
  if(exclusive.length)return fail('Арендатор занимает весь зал.',{affectedContracts:contractIds(exclusive)});
  let price=0,affectedContracts=[],ventCell=null;
  if(args.type==='role'){
    const {slot,role}=args;
    if(!slotValid(layout,slot)||!(role===null||floorPlanRoles.includes(role)))return fail('Выбери площадку и тип зоны.');
    if(!roleMatchesLayout(layout,slot,role))return fail('Этот ряд закреплён за стойками или инженерными модулями.');
    const protectedBy=slotLocks(g,room,[slot]);
    if(protectedBy.length&&role!==(current.roles[slot]??null))return fail('Площадка или стойка закреплена за действующим договором.',{affectedContracts:contractIds(protectedBy)});
    if(role===null)delete plan.roles[slot];else plan.roles[slot]=role;
    const module=sys.units.find(u=>u.slot===slot);
    if(module&&!floorPlanAllows({...sys,floorPlan:plan},slot,module.kind))
      return fail('Сначала перемести установленный модуль или оставь совместимый тип зоны.');
  }else if(args.type==='vent'){
    const {row,column,vent}=args;
    ventCell=ductNode(layout,row,column);
    if(!ventCell||!(vent===null||ventTypes.includes(vent)))return fail('Выбери точку между рядами и тип решётки.');
    const {id,a,b}=ventCell;
    affectedContracts=floorContractsAt(g,[a,b],room);
    if(vent!==null&&(sys.airflow?.baffles??[]).some(baffle=>samePair(baffle.a,baffle.b,a,b)))
      return fail('В этой точке стоит перегородка.',{affectedContracts,ventPoint:ventCell.point,ventCell});
    if(vent===null)delete plan.vents[id];
    else if(vent!==current.vents[id]){plan.vents[id]=vent;price=floorPlanPrices[vent];}
  }else return fail('Неизвестный тип правки.');
  if(price>g.cash)return fail('Не хватает денег.',{price,affectedContracts,ventPoint:ventCell?.point??null,ventCell});
  return {error:null,price,plan,capacityDelta:delta(prior,measure(layout,plan)),affectedContracts,
    ventPoint:ventCell?.point??null,ventCell,activateAirflow:args.type==='vent'&&args.vent!==null,walkThrough:compareFloorWalk(sys)};
}

export function validateFloorPlan(system){
  const plan=system.floorPlan, layout=layoutForSystem(system);
  if(plan===undefined)return true;
  if(!Array.isArray(system.units)||!plan||!plan.roles||!plan.vents||Array.isArray(plan.roles)||Array.isArray(plan.vents)||
    typeof plan.roles!=='object'||typeof plan.vents!=='object')return false;
  const indices=Object.keys(plan.roles);
  if(indices.length>layout.slots.length||indices.some(k=>!/^\d{1,2}$/.test(k)||String(Number(k))!==k||
    !slotValid(layout,Number(k))||!floorPlanRoles.includes(plan.roles[k])||!roleMatchesLayout(layout,Number(k),plan.roles[k])))return false;
  if(system.units.some(u=>u.slot>=0&&!floorPlanAllows(system,u.slot,u.kind)))return false;
  const cells=new Map(ventDefinitions(layout,blankPlan()).map(d=>[d.id,d]));
  const vents=Object.entries(plan.vents);
  return vents.length<=cells.size&&vents.every(([id,vent])=>{
    const cell=cells.get(id);
    return cell&&ventTypes.includes(vent)&&!(system.airflow?.baffles??[]).some(b=>samePair(b.a,b.b,cell.a,cell.b));
  });
}
