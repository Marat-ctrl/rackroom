const radius=.22;

export function toBoxSpace(x,z,box,offset=true){
  if(offset){x-=box.x;z-=box.z;}
  if(!box.yaw)return {x,z};
  const c=Math.cos(box.yaw),s=Math.sin(box.yaw);
  return {x:c*x-s*z,z:s*x+c*z};
}

export function fromBoxSpace(x,z,box){
  if(!box.yaw)return {x:x+box.x,z:z+box.z};
  const c=Math.cos(box.yaw),s=Math.sin(box.yaw);
  return {x:box.x+c*x+s*z,z:box.z-s*x+c*z};
}

export function clearWalkPoint({x,z},{halfWidth,halfDepth},obstacles){
  if(Math.abs(x)>halfWidth-radius||Math.abs(z)>halfDepth-radius)return false;
  return !obstacles.some(box=>{
    const local=toBoxSpace(x,z,box);
    return Math.abs(local.x)<box.halfWidth+radius&&Math.abs(local.z)<box.halfDepth+radius;
  });
}

export function moveWalker(origin,delta,limit,obstacles){
  const pos={...origin};
  const subdivisions=Math.max(1,Math.ceil(Math.hypot(delta.x,delta.z)/.11));
  const dx=delta.x/subdivisions,dz=delta.z/subdivisions;
  for(let i=0;i<subdivisions;i++){
    const x={x:pos.x+dx,z:pos.z};
    if(clearWalkPoint(x,limit,obstacles))pos.x=x.x;
    const z={x:pos.x,z:pos.z+dz};
    if(clearWalkPoint(z,limit,obstacles))pos.z=z.z;
  }
  return pos;
}

export function walkSpawn(limit,obstacles){
  const front=limit.halfDepth-.48;
  for(const z of [front,front-.9,front-1.6,0]){
    for(const x of [limit.halfWidth-.55,0,-limit.halfWidth+.55,limit.halfWidth*.53,-limit.halfWidth*.53]){
      const candidate={x,z};
      if(clearWalkPoint(candidate,limit,obstacles))return candidate;
    }
  }
  for(let z=front;z> -front;z-=.3)for(let x=-limit.halfWidth+.35;x<limit.halfWidth-.25;x+=.3){
    if(clearWalkPoint({x,z},limit,obstacles))return {x,z};
  }
  return null;
}

export function walkDirections(yaw,forward,strafe,scale){
  const n=Math.hypot(forward,strafe)||1;
  const along=forward*scale/n, across=strafe*scale/n;
  const x=Math.sin(yaw),z=-Math.cos(yaw);
  return {x:x*along-z*across,z:z*along+x*across};
}

function entryToBox(aim,delta,box){
  let entry=0,exit=1;
  for(const axis of ['x','y','z']){
    const value=delta[axis], start=aim[axis], [low,high]=box[axis];
    if(Math.abs(value)<1e-8){
      if(start<low||start>high)return Infinity;
      continue;
    }
    const a=(low-start)/value,b=(high-start)/value;
    entry=Math.max(entry,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
    if(entry>exit)return Infinity;
  }
  return entry;
}
export function solveFollowCamera(aim,desired,room,obstacles,maxTravel=Infinity){
  const cameraRadius=.12;
  const x=desired.x-aim.x,y=desired.y-aim.y,z=desired.z-aim.z;
  const length=Math.hypot(x,y,z);
  if(length<1e-5)return {...aim,distance:0};
  const dx=Math.abs(x)>1e-8?(Math.sign(x)*(room.halfWidth-cameraRadius)-aim.x)/x:1;
  const dz=Math.abs(z)>1e-8?(Math.sign(z)*(room.halfDepth-cameraRadius)-aim.z)/z:1;
  const dy=y>0?(2.56-aim.y)/y:y<0?(.20-aim.y)/y:1;
  const walls=Math.max(0,Math.min(1,dx,dz,dy));
  let limit=Math.min(length*walls,maxTravel);
  for(const b of obstacles){
    const local=toBoxSpace(aim.x,aim.z,b), direction=toBoxSpace(x,z,b,false);
    const t=entryToBox({...local,y:aim.y},{...direction,y},{
      x:[-b.halfWidth-cameraRadius,b.halfWidth+cameraRadius],
      z:[-b.halfDepth-cameraRadius,b.halfDepth+cameraRadius],
      y:[Math.max(0,(b.y??0)-cameraRadius),(b.y??0)+(b.height??2.45)+cameraRadius]
    });
    if(Number.isFinite(t))limit=Math.min(limit,Math.max(0,t*length-.02));
  }
  const fraction=limit/length;
  return {x:aim.x+x*fraction,y:aim.y+y*fraction,z:aim.z+z*fraction,distance:limit};
}
