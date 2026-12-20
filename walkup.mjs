import {toBoxSpace,fromBoxSpace} from './walk.mjs';

const reach=1.28;
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
function crossesBox(from,to,box){
  let near=0,far=1;
  from=toBoxSpace(from.x,from.z,box);to=toBoxSpace(to.x,to.z,box);
  for(const [axis,extent] of [['x','halfWidth'],['z','halfDepth']]){
    const base=from[axis],delta=to[axis]-base,min=-box[extent],max=box[extent];
    if(Math.abs(delta)<1e-8){
      if(base<=min||base>=max)return false;
      continue;
    }
    const a=(min-base)/delta,b=(max-base)/delta;
    near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));
    if(near>=far)return false;
  }
  return near<1-.01&&far>.01;
}
const isTarget=(box,target)=>box===target||
  box.id!==undefined&&box.id===target.id&&box.kind===target.kind||
  target.obstacle!==undefined&&box.name===target.obstacle;

export function nearbyEquipment(origin,yaw,items,obstacles){
  const fx=Math.sin(yaw),fz=-Math.cos(yaw);
  let nearest=null,score=Infinity;
  for(const item of items){
    const dx=item.x-origin.x,dz=item.z-origin.z,center=Math.hypot(dx,dz);
    if(center<1e-6||center>reach+2)continue;
    const facing=(dx*fx+dz*fz)/center;
    if(facing<.46)continue;
    const local=toBoxSpace(origin.x,origin.z,item);
    const point=fromBoxSpace(clamp(local.x,-item.halfWidth,item.halfWidth),
      clamp(local.z,-item.halfDepth,item.halfDepth),item);
    const gap=Math.hypot(point.x-origin.x,point.z-origin.z);
    const rank=gap+(1-facing)*.36;
    if(gap>reach||rank>=score)continue;
    if(obstacles.some(box=>!isTarget(box,item)&&crossesBox(origin,point,box)))continue;
    const rotation=item.yaw??(item.rotation??0)*Math.PI/2;
    const side=dx*Math.sin(rotation)+dz*Math.cos(rotation)>0?'rear':'front';
    nearest={...item,side};score=rank;
  }
  return nearest;
}

export function rackWalkStatus(id,rigs,issues){
  const working=rigs.some(rig=>rig.rack===id&&!rig.offline&&!rig.tripped&&
    (rig.mode!=='idle'||rig.diagnostic));
  const benchmarkRigId=rigs.find(rig=>rig.rack===id&&rig.mode==='bench')?.id??null;
  return {working,benchmarkRigId,issue:issues.find(issue=>issue.rack===id)??null};
}

export function rackWalkHint(target){
  const rack='Стойка '+String(target.slot+1).padStart(2,'0');
  if(target.issue)return 'E · '+rack+': '+target.issue.reason+' · '+target.issue.action;
  if(target.benchmarkRigId!==null&&target.benchmarkRigId!==undefined)return 'E · '+rack+': идёт тест · Открыть стенд';
  return 'E · '+rack+': '+(target.working?'работает':'простой')+' · '+(target.access?'Закрыть':'Открыть');
}
