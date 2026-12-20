import {displayFor} from './monitors.mjs';
import {rotorGeometry} from './hardware-detail.mjs';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {getDecalMaterial,getHardwareDecalMaterial,hardwareDecalGeometry} from './decals.mjs';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {rackUnits} from './infra.mjs';
import {placementFor, placementFootprint, furnitureTypes, placementBounds, relocate} from './free-placement.mjs';
import {getSurface,contactMaterial,makeRoomLighting} from './look.mjs';
import {addGarageRig} from './garage-rigs.mjs';
import {moveWalker,walkSpawn,clearWalkPoint,walkDirections,solveFollowCamera,toBoxSpace,fromBoxSpace} from './walk.mjs';
import {createAvatar} from './avatar.mjs';
import {nearbyEquipment,rackWalkHint,rackWalkStatus} from './walkup.mjs';
import {rackroomNotices} from './hud.mjs';
import {floorPlanMarkings} from './floor-plan-visuals.mjs';
import {createInterior,createCeiling} from './interiors.mjs';
import {deskChair,createBedroom,createBedroomCeiling,addBedroomComputer,addGpuDelivery,deliveryArea} from './bedroom.mjs';
import {liveRoomStatus,nextIncident,rigs as gear,rigSpec,rackAirflow,hallLayout,dispatchStatus,maintenanceOffline} from './sim.mjs';
import {buildUnit, buildGenerator, drawLinks, ghostParts, heightOf, mountedHeight} from './yard-visuals.mjs';
import {bufferScale,circuitMarkers,operationMarkers,temperatureField,thermalSections,workingFraction,airflowMarkers,aisleDividerBounds,electricalMarkers} from './plan-layers.mjs';

const palette = {
  shell: 0x2d3e48, slate: 0x536874, floor: 0x899899, frame: 0x202c32,
  steel: 0x737e83, dark: 0x151e23, yellow: 0xe9aa4d, trim: 0xb7c7c5,
  air: 0x80bbca, green: 0x80d6ad, chute: 0x3e555c, wall: 0x657879,
};
const modes = { idle: 0x81949a, mine: 0xffc767, rent: 0x7ad4ea, train: 0xc3b3fa, serve: 0x8cdfb7, bench: 0xf1ad64 };
const garageSlots = [[-3.1,-1.7],[0,-1.7],[3.1,-1.7],[-3.1,1.3],[0,1.3],[3.1,1.3]];
const hallSlots = Array.from({length: 12}, (_, i) => [(i % 4 - 1.5) * 2.45, Math.floor(i / 4) * 2.55 - 3]);
const wallSlots={ '-1':[-4.82,-4.40], '-2':[4.88,-4.40], '-3':[-4.95,-.86], '-4':[-4.95,1.58] };
const selectBounds = new THREE.Box3();
const boxGeo = new THREE.BoxGeometry(1,1,1);
const skinGeo=new RoundedBoxGeometry(1,1,1,1,.045);
const decalGeo=new THREE.PlaneGeometry(1,1);
const shellGeo=new THREE.SphereGeometry(.5,24,12);
const rotorGeo=rotorGeometry();
const rotorMat=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.54});
const diskGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
const stripeGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const shadowGeo=new THREE.PlaneGeometry(1,1);
const tubeVector=new THREE.Vector3(), tubeAxis=new THREE.Vector3(0,1,0), tubeRotation=new THREE.Quaternion(), tubeEuler=new THREE.Euler();
const baseMat = new THREE.MeshStandardMaterial({ color:0xffffff, roughness:0.72, metalness:0.12 });
const lightMat = new THREE.MeshBasicMaterial({ color:0xffffff });

function parts() {
  const batches = new Map(), equipmentDecals=[];
  let transform=null,casts=false;
  function piece(geo, mat, color, x,y,z,w,h,d, rx=0,ry=0,rz=0) {
    const key = geo.uuid + mat.uuid + casts;
    if (!batches.has(key)) batches.set(key,{geo,mat,casts,entries:[]});
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz));
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x,y,z),rotation,new THREE.Vector3(w,h,d)
    );
    if(transform)matrix.premultiply(transform);
    batches.get(key).entries.push([matrix, new THREE.Color(color)]);
  }
  return {
    furniture(draw){
      casts=true;
      try{draw()}finally{casts=false}
    },
    at(matrix,draw){
      const prior=transform; transform=prior?prior.clone().multiply(matrix):matrix;
      try{draw();}finally{transform=prior;}
    },
    box:(color,...dims)=>piece(boxGeo,baseMat,color,...dims),
    led:(color,...dims)=>piece(boxGeo,lightMat,color,...dims),
    rotor:(color,...dims)=>piece(rotorGeo,rotorMat,color,...dims),
    oval:(color,...dims)=>piece(shellGeo,baseMat,color,...dims),
    disk:(color,...dims)=>piece(diskGeo,baseMat,color,...dims),
    pipe:(color,...dims)=>piece(stripeGeo,baseMat,color,...dims),
    surface:(kind,color,...dims)=>piece(boxGeo,getSurface(kind),color,...dims),
    skin:(kind,color,...dims)=>piece(skinGeo,getSurface(kind),color,...dims),
    decal(name,x,y,z,w,h,rx=0,ry=0,rz=0){
      if(!name.startsWith('hw-')){
        piece(decalGeo,getDecalMaterial(name),0xffffff,x,y,z,w,h,1,rx,ry,rz);
        return;
      }
      const rotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz));
      const matrix=new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),rotation,new THREE.Vector3(w,h,1));
      if(transform)matrix.premultiply(transform);
      equipmentDecals.push([name,matrix]);
    },
    contact:(x,z,w,d,y=.020)=>piece(shadowGeo,contactMaterial(),0xffffff,x,y,z,w,d,1,-Math.PI/2),
    tube(kind,color,diameter,ax,ay,az,bx,by,bz){
      tubeVector.set(bx-ax,by-ay,bz-az);
      const length=tubeVector.length();if(length<.0001)return;
      tubeRotation.setFromUnitVectors(tubeAxis,tubeVector.multiplyScalar(1/length));
      tubeEuler.setFromQuaternion(tubeRotation);
      piece(stripeGeo,getSurface(kind),color,(ax+bx)/2,(ay+by)/2,(az+bz)/2,diameter,length,diameter,
        tubeEuler.x,tubeEuler.y,tubeEuler.z);
    },
    build(){
      const group = new THREE.Group();
      for (const {geo,mat,entries,casts} of batches.values()){
        const mesh = new THREE.InstancedMesh(geo,mat,entries.length);
        for (let i=0;i<entries.length;i++){
          mesh.setMatrixAt(i,entries[i][0]);
          mesh.setColorAt(i,entries[i][1]);
        }
        mesh.castShadow=casts&&mat.isMeshStandardMaterial===true&&!mat.transparent;
        mesh.computeBoundingSphere();
        group.add(mesh);
      }
      if(equipmentDecals.length){
        const decals=new THREE.Mesh(hardwareDecalGeometry(equipmentDecals),getHardwareDecalMaterial());
        decals.userData.sharedMaterial=true;
        group.add(decals);
      }
      return group;
    },
  };
}

function label(message, width, x,y,z, isFlat = false, size = 118) {
  const canvas = document.createElement('canvas');
  canvas.width=width<.85?128:width<1.6?256:512;
  canvas.height=canvas.width/4;
  const ctx=canvas.getContext('2d');
  ctx.scale(canvas.width/1024,canvas.height/256);
  ctx.fillStyle = '#283940';
  ctx.fillRect(0,0,1024,256);
  ctx.strokeStyle = '#987342';
  ctx.lineWidth = 9;
  ctx.strokeRect(4,4,1016,248);
  ctx.fillStyle = '#f2d89d';
  ctx.font = '650 ' + size + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(message,512,134,945);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({map:texture});
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width,width/4),material);
  mesh.position.set(x,y,z);
  if (isFlat) mesh.rotation.x=-Math.PI/2;
  return mesh;
}

function removeLayer(scene,group){
  if (!group) return;
  scene.remove(group);
  group.traverse(object=>{
    if(object.isInstancedMesh) object.dispose();
    if(object.isMesh&&!object.isInstancedMesh){
      object.geometry.dispose();
      if(!object.userData.sharedMaterial){
        if(object.material.map)object.material.map.dispose();
        object.material.dispose();
      }
    }
  });
}

function detailLayer(batch,simplified){
  if(!simplified)return batch;
  const want=(w,h,d)=>Math.max(w*h,w*d,h*d)>.006;
  const filtered=(fn,offset)=>(...args)=>{if(want(args[offset],args[offset+1],args[offset+2]))fn(...args);};
  return {...batch,
    box:filtered(batch.box,4),surface:filtered(batch.surface,5),skin:filtered(batch.surface,5),disk:filtered(batch.disk,4),pipe:filtered(batch.pipe,4),
    tube:(kind,color,diam,ax,ay,az,bx,by,bz)=>{
      if((bx-ax)**2+(by-ay)**2+(bz-az)**2>.2**2)batch.tube(kind,color,diam,ax,ay,az,bx,by,bz);
    }
  };
}
function modeColor(rig,view){
  if((rig.diagnostic||rig.mode==='bench')&&view==='normal'&&!rig.offline&&!rig.tripped)return 0xf1ad64;
  if(rig.servicing&&view==='normal')return 0xf1ad64;
  if(rig.backup&&view==='normal')return 0x7cbaff;
  if(rig.tripped) return 0xf08065;
  if(rig.offline&&view!=='heat'&&view!=='thermal')return ['load','mode'].includes(view)?0xe67563:0x313533;
  if(view==='normal'||view==='default')return ({idle:0xcc9b56,mine:0x84ba91,rent:0xb1bdad,train:0x82bdc1,serve:0x9ac1a3})[rig.mode]??0x81949a;
  if(view==='heat'||view==='thermal'){
    const blend = THREE.MathUtils.clamp(((rig.temp??25)-24)/67,0,1);
    return new THREE.Color(0x80c7d7).lerp(new THREE.Color(0xf96c56),blend);
  }
  if(view==='load'||view==='usage'){
    if(rig.mode==='idle')return 0x758890;
    const available=workingFraction(rig);
    return new THREE.Color(0xffb762).lerp(new THREE.Color(0x86c7ac),(available-.4)/.6);
  }
  return modes[rig.mode]??modes.idle;
}

export function createRoom(container,onPick,onWalk=()=>{},graphics={}){
  if(!container) throw new TypeError('Не найден контейнер 3D-зала');
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x19262c);
  scene.fog=new THREE.Fog(0x19262c,35,74);
  const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'low-power'});
  renderer.setClearColor(0x19262c);
  renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.27;
  renderer.domElement.setAttribute('aria-label','Интерактивная 3D-схема зала');
  renderer.domElement.tabIndex=0;
  renderer.domElement.style.cssText='display:block;width:100%;height:100%;touch-action:none;cursor:grab';
  container.prepend(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(39,1,0.1,110);
  const controls = new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true;
  controls.dampingFactor=0.14;
  controls.maxDistance=35;
  controls.minDistance=3.3;
  controls.maxPolarAngle=Math.PI*0.47;
  controls.minPolarAngle=0.20;
  controls.target.set(0,0.45,0);
  controls.panSpeed=0.7;
  controls.zoomSpeed=0.83;
  const roomLighting=makeRoomLighting(scene,renderer);
  const localLamps=[new THREE.PointLight(0xffdbac,12,8),new THREE.PointLight(0xf1f6fc,10,7)];
  localLamps[0].position.set(-2.2,2.68,-1.7);localLamps[1].position.set(2.4,2.68,1.25);
  for(const lamp of localLamps){lamp.visible=false;scene.add(lamp);}

  let rearAccess=null, physicalAccess=null, nearby=null, nearbyStamp='', accessCandidates=[], walkIssues=[], displayForWalk=[], priorScene=null;
  let frame=0,keepAlive=0,eco=false,slots=garageSlots,stage=0,bedroom=false,roomIndex=0,ceiling=null,insideMode=false;
  let roomStamp='',rigStamp='',ghostStamp='',walls,hardware,ghostLayer,ghostOutline;
  let shadowStamp='', thermalStamp='', thermal=null;
  const rackStatusCache=new Map();
  let currentLayout=null,walkBounds={halfWidth:4.7,halfDepth:3.7},walkBlocks=[],walkActive=false,walkDrag=null,walkYaw=0,walkPitch=0,walkAt=0;
  const heldKeys=new Set();
  const walker=new THREE.Vector3();
  const walkSites=new Map();
  let walkMode='first',avatar=null,avatarYaw=0,avatarMotionUntil=0,followDistance=Infinity,followZoom=2.65;
  const turnTowards=(angle,target,weight)=>angle+Math.atan2(Math.sin(target-angle),Math.cos(target-angle))*weight;

  function roomShadows(layer,cast){
    layer.traverse(mesh=>{
      if(!mesh.isInstancedMesh||!mesh.material.isMeshStandardMaterial||mesh.material.transparent)return;
      mesh.castShadow=cast||mesh.castShadow;mesh.receiveShadow=true;
    });
  }
  let rigBySlot=new Map(), unitsBySlot=new Map(), rigsById=new Map(), racksById=new Map(), buildControls={};
  let hoveredSlot=null, deliveryPhase=null, contextLost=false, viewSuspended=false, lastRender=-Infinity;
  const pointer = new THREE.Vector2();
  const center= new THREE.Vector3();
  const nudge= new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const targetBoxes=new Map(), targetAreas=new Map();
  const localHitRay=new THREE.Ray(), localHitBox=new THREE.Box3(), localHitPoint=new THREE.Vector3();
  let scenePositions=new Map(), currentFreePoint=null, pinnedFreePoint=null;
  const freeRayTarget=new THREE.Vector3();
  const placementGhost=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({
    color:0x96dac5,transparent:true,opacity:.26,depthWrite:false
  }));
  const placementEdges=new THREE.LineSegments(new THREE.EdgesGeometry(placementGhost.geometry),
    new THREE.LineBasicMaterial({color:0xbdefd8,transparent:true,opacity:.88}));
  placementGhost.add(placementEdges);
  placementGhost.visible=false;
  scene.add(placementGhost);
  let surfaces={},layoutItems={},workKey='desk';
  const workPoint=p=>relocate(p,furnitureTypes[workKey],layoutItems[workKey]);
  function place(key,draw,b){
    const t=layoutItems[key],base=furnitureTypes[key];
    b.furniture(()=>t?b.at(transformAt(t.x,0,t.z,t.yaw,base.x,0,base.z),draw):draw());
  }
  const orbitLeft=controls.mouseButtons.LEFT;
  const transformAt=(x,y,z,angle,ox=0,oy=0,oz=0)=>new THREE.Matrix4().makeTranslation(x,y,z)
    .multiply(new THREE.Matrix4().makeRotationY(angle)).multiply(new THREE.Matrix4().makeTranslation(-ox,-oy,-oz));
  const footprintFor=(entity,type,position)=>placementFootprint(type,entity?.variant||entity?.kind,position.surface);
  function placedArea(entity,kind){
    const value=scenePositions.get(entity);
    const dims=footprintFor(entity,kind,value);
    return {x:value.x,y:value.y,z:value.z,yaw:value.yaw,...dims};
  }
  function modelBounds(area){
    const c=Math.abs(Math.cos(area.yaw)),s=Math.abs(Math.sin(area.yaw));
    const dx=c*area.halfWidth+s*area.halfDepth,dz=s*area.halfWidth+c*area.halfDepth;
    return new THREE.Box3(new THREE.Vector3(area.x-dx,area.y,area.z-dz),
      new THREE.Vector3(area.x+dx,area.y+area.height,area.z+dz));
  }
  function hitArea(worldRay,area,hit){
    const from=toBoxSpace(worldRay.origin.x,worldRay.origin.z,area);
    const dir=toBoxSpace(worldRay.direction.x,worldRay.direction.z,area,false);
    localHitRay.origin.set(from.x,worldRay.origin.y,from.z);
    localHitRay.direction.set(dir.x,worldRay.direction.y,dir.z);
    localHitBox.min.set(-area.halfWidth,area.y,-area.halfDepth);
    localHitBox.max.set(area.halfWidth,area.y+area.height,area.halfDepth);
    const local=localHitRay.intersectBox(localHitBox,localHitPoint);
    if(!local)return null;
    const world=fromBoxSpace(local.x,local.z,area);
    return hit.set(world.x,local.y,world.z);
  }
  function hitSlot(worldRay,slot,bounds,hit){
    const area=targetAreas.get(slot);
    return area?hitArea(worldRay,area,hit):worldRay.intersectBox(bounds,hit);
  }
  function targetArea(slot,area){
    targetAreas.set(slot,area);
    targetBoxes.set(slot,modelBounds(area));
  }
  const validGhostMat=new THREE.MeshBasicMaterial({color:0x96dac5,transparent:true,opacity:.23,depthWrite:false});
  const invalidGhostMat=new THREE.MeshBasicMaterial({color:0xf08c71,transparent:true,opacity:.24,depthWrite:false});
  const selected=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1)),
    new THREE.LineBasicMaterial({color:0xffdf8b,transparent:true,opacity:0.92}));
  selected.visible=false;
  scene.add(selected);
  const proximityGeometry=new THREE.RingGeometry(.87,.914,40);
  const proximityMaterial=new THREE.MeshBasicMaterial({color:0xd9c38b,transparent:true,opacity:.83,depthWrite:false,side:THREE.DoubleSide});
  const proximityMarker=new THREE.Mesh(proximityGeometry,proximityMaterial);
  proximityMarker.rotation.x=-Math.PI/2;
  proximityMarker.visible=false;scene.add(proximityMarker);
  const warning=new THREE.Shape();
  warning.moveTo(-.145,-.113);warning.lineTo(.145,-.113);warning.lineTo(0,.138);warning.closePath();
  const rackBadge=new THREE.Group();
  const badgeFace=new THREE.Mesh(new THREE.ShapeGeometry(warning),new THREE.MeshBasicMaterial({
    color:0xf2a36e,side:THREE.DoubleSide,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1
  }));
  const badgeInk=new THREE.MeshBasicMaterial({color:0x37231c,toneMapped:false,side:THREE.DoubleSide});
  const badgeStem=new THREE.Mesh(new THREE.PlaneGeometry(.021,.065),badgeInk);
  const badgeDot=new THREE.Mesh(new THREE.PlaneGeometry(.022,.021),badgeInk);
  badgeStem.position.set(0,.010,.001);badgeDot.position.set(0,-.045,.001);
  rackBadge.add(badgeFace,badgeStem,badgeDot);rackBadge.scale.setScalar(.68);
  rackBadge.visible=false;scene.add(rackBadge);
  const shadow=parts();
  // The cutaway rests on a matte studio backdrop outside the playable space.
  shadow.led(0x26373e,0,-0.59,0,150,0.1,150);
  shadow.contact(0,0,21,19,-.533);
  const footing=shadow.build();
  scene.add(footing);
  const reset=()=>{
    rearAccess=null;physicalAccess=null;stopWalking();
    insideMode=false;
    if(ceiling)ceiling.visible=false;
    controls.minDistance=3.3;
    controls.target.set(0,0.45,0);
    if(bedroom)camera.position.set(6.6,6.6,9.3);
    else if(stage&&currentLayout)camera.position.set(currentLayout.width,currentLayout.width*.74+currentLayout.depth*.33,currentLayout.depth*1.527);
    else camera.position.set(10,10.1,13.8);
    controls.update();
    requestDraw(300);
  };
  let seating=null,chair=null,screenModel=null;
  function parkChair(){
    if(!chair)return;
    chair.visible=bedroom;
    const pos=workPoint({x:0,z:.48,yaw:0});
    chair.position.set(pos.x,0,pos.z);chair.rotation.y=pos.yaw;
  }
  function returnFromDesk(){
    if(!seating)return;
    const saved=seating;
    seating=null;
    camera.position.copy(saved.eye);camera.quaternion.copy(saved.rotation);
    controls.enabled=saved.controls;
    avatar.group.visible=false;
    avatar.update(0,0);
    parkChair();
    document.body.classList.remove('desk-camera');
    selected.visible=selected.userData.hasBounds&&!walkActive;
    if(walkActive)nearbyStamp='';
    requestDraw(320);
  }
  function sitAtDesk(ready){
    if(stage||contextLost||viewSuspended||camera.aspect<1.17||container.clientWidth<850)return false;
    if(seating)return true;
    if(!avatar){avatar=createAvatar();scene.add(avatar.group)}
    stopKeys();
    const m=monitor();
    seating={eye:camera.position.clone(),rotation:camera.quaternion.clone(),controls:controls.enabled,
      start:performance.now(),screen:new THREE.Vector3(m.x,bedroom?1.151:1.110,m.z),ready};
    controls.enabled=false;
    renderer.domElement.blur();
    document.body.classList.add('desk-camera');
    requestDraw(1900);
    return true;
  }
  function deskFrame(now){
    const s=seating,screen=s.screen;
    const t=graphics.instant?.()||matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.min(1,Math.max(0,(now-s.start)/1750));
    const ease=(a,b)=>THREE.MathUtils.smoothstep(t,a,b);
    const sit=ease(.16,.59),zoom=ease(.52,1);
    chair.visible=true;
    const angle=monitor().yaw;
    const local=(x,y,z)=>new THREE.Vector3(x,y,z).applyAxisAngle(tubeAxis,angle);
    chair.position.copy(screen).add(local(0,-screen.y,.85+.37*(1-sit)));chair.rotation.y=angle;
    avatar.group.position.copy(screen).add(local(0,-screen.y,.70+.10*sit));
    avatar.group.rotation.y=Math.PI+angle;
    avatar.sit(sit,!bedroom);
    avatar.group.visible=zoom<.74;
    selected.visible=proximityMarker.visible=rackBadge.visible=false;
    const tilt=bedroom?.09:.08,w=bedroom?(screenModel?.w??.654):.656,h=bedroom?(screenModel?.h??.352):.335;
    const height=Math.min(.91,.935*camera.aspect*h/w);
    const distance=h/(2*height*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
    const end=screen.clone().add(local(0,Math.sin(tilt)*distance,Math.cos(tilt)*distance));
    const side=screen.clone().add(local(1.59,.66,1.58));
    const focus=screen.clone().add(local(0,-.17,.54));
    const approach=ease(0,.39);
    camera.position.lerpVectors(s.eye,side,approach).lerp(end,zoom);
    camera.lookAt(focus.lerp(screen,zoom));
    camera.quaternion.slerp(s.rotation,1-approach);
    document.body.style.setProperty('--desk-w',(height*w/h/camera.aspect*100)+'vw');
    document.body.style.setProperty('--desk-h',(height*100)+'dvh');
    if(t<1)requestDraw();
    else if(s.ready){const ready=s.ready;s.ready=null;ready()}
  }
  function animate(now){
    frame=0;
    if(contextLost||viewSuspended)return;
    if(eco&&now-lastRender<31&&(now<keepAlive||controls.enableDamping)){
      frame=requestAnimationFrame(animate);return;
    }
    lastRender=now;
    if(seating)deskFrame(now);
    else if(walkActive)stepWalk(now);
    else controls.update();
    if(ceiling)ceiling.visible=insideMode&&Math.abs(camera.position.x)<walkBounds.halfWidth+.06&&Math.abs(camera.position.z)<walkBounds.halfDepth+.06&&camera.position.y<2.8;
    for(const lamp of localLamps)lamp.visible=!eco;
    try{renderer.render(scene,camera);}catch(error){graphics.onError?.(error);return;}
    graphics.onFrame?.();
    if(!frame&&(now<keepAlive||walkActive&&(heldKeys.size||now<avatarMotionUntil))) frame=requestAnimationFrame(animate);
  }
  const walkKeys={KeyW:'front',ArrowUp:'front',KeyS:'back',ArrowDown:'back',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',ShiftLeft:'sprint',ShiftRight:'sprint'};
  function stepWalk(now){
    const dt=walkAt?Math.min(.06,(now-walkAt)/1000):0;
    walkAt=now;
    const forward=Number(heldKeys.has('front'))-Number(heldKeys.has('back'));
    const strafe=Number(heldKeys.has('right'))-Number(heldKeys.has('left'));
    const delta=walkDirections(walkYaw,forward,strafe,dt*(heldKeys.has('sprint')?3.3:2.15));
    const pos=moveWalker(walker,delta,walkBounds,walkBlocks);
    const dx=pos.x-walker.x,dz=pos.z-walker.z, distance=Math.hypot(dx,dz);
    walker.set(pos.x,0,pos.z);
    const fx=Math.sin(walkYaw),fz=-Math.cos(walkYaw);
    checkNearby();
    if(walkMode==='third'){
      if(distance>.00001){
        avatarYaw=turnTowards(avatarYaw,Math.atan2(dx,dz),1-Math.exp(-20*dt));
        avatarMotionUntil=now+170;
      }
      const aim={x:pos.x,y:1.28,z:pos.z};
      const rise=THREE.MathUtils.clamp(.56-walkPitch*1.52,-.53,1.08);
      const desired={x:pos.x-fx*followZoom,y:aim.y+rise,z:pos.z-fz*followZoom};
      const travel=Number.isFinite(followDistance)?followDistance+dt*12:Infinity;
      let back=solveFollowCamera(aim,desired,walkBounds,walkBlocks,travel);
      if(back.distance<1.38){
        for(const lateral of [.55,-.55]){
          const around=solveFollowCamera(aim,{...desired,x:desired.x-fz*lateral,z:desired.z+fx*lateral},walkBounds,walkBlocks,travel);
          if(around.distance>back.distance+.27)back=around;
        }
      }
      followDistance=back.distance;
      if(back.distance<.10){
        camera.position.set(pos.x,1.63,pos.z);
        camera.lookAt(pos.x+fx,1.57,pos.z+fz);
      }else{
        camera.position.set(back.x,back.y,back.z);
        camera.lookAt(aim.x,aim.y,aim.z);
      }
      avatar.group.position.copy(walker);
      avatar.group.rotation.y=avatarYaw;
      avatar.group.visible=back.distance>.67;
      avatar.update(dt?distance/dt:0,dt);
      return;
    }
    camera.position.set(pos.x,1.63,pos.z);
    const c=Math.cos(walkPitch);
    camera.lookAt(pos.x+fx*c,1.63+Math.sin(walkPitch),pos.z+fz*c);
  }
  function stopWalking(){
    if(!walkActive)return;
    walkSites.set(roomIndex,{x:walker.x,z:walker.z,yaw:walkYaw});
    walkActive=false;walkDrag=null;walkAt=0;heldKeys.clear();controls.enabled=true;
    selected.visible=Boolean(selected.userData.hasBounds);
    checkNearby();
    if(avatar)avatar.group.visible=false;
    renderer.domElement.style.cursor='grab';
    renderer.domElement.setAttribute('aria-label','Интерактивная 3D-схема зала');
    onWalk(false);
  }
  function spawnAt(mode){
    const remembered=walkSites.get(roomIndex);
    if(remembered&&clearWalkPoint(remembered,walkBounds,walkBlocks))return remembered;
    const spawn=walkSpawn(walkBounds,walkBlocks);
    if(!spawn||mode!=='third')return spawn;
    const candidates=[{x:bedroom?1.12:0,z:walkBounds.halfDepth-1.6},{x:walkBounds.halfWidth*.53,z:walkBounds.halfDepth-1.6},spawn];
    return candidates.find(p=>clearWalkPoint(p,walkBounds,walkBlocks))??null;
  }
  function walk(mode='first'){
    if(walkActive&&walkMode===mode){reset();return;}
    const start=walkActive?walker:spawnAt(mode);
    if(!start)return;
    if(!walkActive){
      walker.set(start.x,0,start.z);
      walkYaw=start.yaw??Math.atan2(-start.x,Math.max(.5,start.z));
      avatarYaw=Math.PI-walkYaw;
    }
    walkMode=mode;walkActive=true;insideMode=true;walkDrag=null;walkAt=0;walkPitch=-.045;followDistance=Infinity;
    if(mode==='third'&&!avatar){avatar=createAvatar();scene.add(avatar.group);}
    if(avatar)avatar.group.visible=mode==='third';
    placementGhost.visible=false;selected.visible=false;
    controls.enabled=false;
    stepWalk(performance.now());
    renderer.domElement.setAttribute('aria-label',mode==='third'?'Прогулка от третьего лица':'Ходьба по площадке');
    renderer.domElement.style.cursor=mode==='third'?'grab':'crosshair';
    renderer.domElement.focus({preventScroll:true});
    onWalk(true,mode);
    requestDraw(260);
  }
  function matchingAccess(target){
    return physicalAccess?.id===target.id&&physicalAccess?.kind===target.kind&&physicalAccess.room===target.room;
  }
  function monitor(){
    if(stage)return null;
    return workPoint({kind:'monitor',id:'rackos',room:roomIndex,x:bedroom?-.392:1.08,z:bedroom?-.714:-3.382,
      y:bedroom?1.151-(screenModel?.h??.352)/2-.014:.93,height:(screenModel?.h??.352)+.028,halfWidth:(screenModel?.w??.654)/2+.02,halfDepth:.052,yaw:0,walkHint:'E · Открыть RackOS'});
  }
  function monitorAt(event){
    const m=monitor();
    if(!m||toBoxSpace(camera.position.x,camera.position.z,m).z<0)return false;
    setPointerRay(event);
    return !!hitArea(ray.ray,m,nudge);
  }
  function checkNearby(){
    let target=walkActive?nearbyEquipment(walker,walkYaw,accessCandidates,walkBlocks):null;
    const m=walkActive&&monitor();
    if(m){
      const dx=m.x-walker.x,dz=m.z-walker.z,d=Math.hypot(dx,dz);
      if(d<1.65&&toBoxSpace(walker.x,walker.z,m).z>0&&dx*Math.sin(walkYaw)-dz*Math.cos(walkYaw)>.965*d)target=m;
    }
    nearby=target?{...target,access:matchingAccess(target)&&(target.kind!=='rack'||physicalAccess.side===target.side)}:null;
    if(nearby?.kind==='rack'&&walkMode==='third'){
      if(!rackStatusCache.has(nearby.id))rackStatusCache.set(nearby.id,rackWalkStatus(nearby.id,displayForWalk,walkIssues));
      Object.assign(nearby,rackStatusCache.get(nearby.id));
      nearby.walkHint=rackWalkHint(nearby);
    }
    const alert=nearby?.issue;
    rackBadge.visible=Boolean(alert);
    proximityMarker.visible=Boolean(target);
    if(target){
      proximityMarker.position.set(target.x,.031,target.z);
      proximityMarker.scale.set(target.halfWidth+.29,target.halfDepth+.32,1);
      proximityMaterial.color.setHex(alert?0xec8b58:nearby.access?0xadceb7:0xd9c38b);
      if(alert){
        const rear=target.side==='rear', yaw=(target.yaw??0)+(rear?Math.PI:0);
        const offset=target.halfDepth+.022;
        rackBadge.position.set(target.x+Math.sin(yaw)*offset,target.y+1.52,target.z+Math.cos(yaw)*offset);
        rackBadge.rotation.y=yaw;
      }
    }
    const stamp=nearby?[nearby.kind,nearby.id,nearby.room,nearby.side,nearby.access,nearby.working,nearby.benchmarkRigId,alert?.reason,alert?.rigId].join(':'):'';
    if(stamp!==nearbyStamp){
      nearbyStamp=stamp;graphics.onNearby?.(nearby);
      if(walkActive)requestDraw();
    }
    return nearby;
  }
  function toggleAccess(kind,id){
    const target=checkNearby();
    if(!target||target.kind!==kind||target.id!==id)return false;
    physicalAccess=target.access?null:target;
    if(priorScene)update(...priorScene);
    checkNearby();
    requestDraw(170);
    return !!physicalAccess;
  }
  function interactNearby(){
    if(!walkActive||viewSuspended)return false;
    const target=checkNearby();
    if(!target)return false;
    if(target.kind==='monitor'){graphics.onMonitor?.();return true;}
    if(target.issue){
      graphics.onInteract?.({...target,diagnostics:true});
      return true;
    }
    if(target.benchmarkRigId!==null&&target.benchmarkRigId!==undefined){
      graphics.onInteract?.({...target,benchmark:true});
      return true;
    }
    const access=toggleAccess(target.kind,target.id);
    graphics.onInteract?.({...target,access});
    return true;
  }
  function walkKeyDown(event){
    if(!walkActive||event.target!==renderer.domElement)return;
    if(event.code==='Escape'){event.preventDefault();reset();return;}
    if(event.code==='KeyE'&&!event.repeat&&!event.metaKey&&!event.ctrlKey&&!event.altKey){
      if(interactNearby())event.preventDefault();
      return;
    }
    const key=walkKeys[event.code];
    if(!key)return;
    event.preventDefault();
    if(!heldKeys.size)walkAt=0;
    heldKeys.add(key);requestDraw();
  }
  function walkKeyUp(event){
    const key=walkKeys[event.code];
    if(key)heldKeys.delete(key);
    if(!heldKeys.size)walkAt=0;
  }
  function stopKeys(){heldKeys.clear();walkAt=0;walkDrag=null;}
  const walkCanvas=renderer.domElement;
  walkCanvas.addEventListener('keydown',walkKeyDown);
  window.addEventListener('keyup',walkKeyUp);
  walkCanvas.addEventListener('blur',stopKeys);
  walkCanvas.addEventListener('pointerdown',event=>{
    if(!walkActive||event.button!==0)return;
    walkDrag={id:event.pointerId,x:event.clientX,y:event.clientY};
    try{walkCanvas.setPointerCapture(event.pointerId);}catch{/* Synthetic test pointer. */}
    walkCanvas.focus({preventScroll:true});
  });
  walkCanvas.addEventListener('pointermove',event=>{
    if(!walkActive||walkDrag?.id!==event.pointerId)return;
    walkYaw+=(event.clientX-walkDrag.x)*.006*(graphics.sensitivity?.()??1);
    walkPitch=THREE.MathUtils.clamp(walkPitch-(event.clientY-walkDrag.y)*.006*(graphics.sensitivity?.()??1),-1.23,1.23);
    walkDrag={...walkDrag,x:event.clientX,y:event.clientY};
    requestDraw();
  });
  walkCanvas.addEventListener('wheel',event=>{
    if(!walkActive||walkMode!=='third')return;
    event.preventDefault();
    followZoom=THREE.MathUtils.clamp(followZoom+Math.sign(event.deltaY)*.18,1.35,4.2);
    requestDraw(180);
  },{passive:false});
  const endDrag=event=>{if(walkDrag?.id===event.pointerId)walkDrag=null;};
  walkCanvas.addEventListener('pointerup',endDrag);
  walkCanvas.addEventListener('pointercancel',endDrag);

  function requestDraw(duration=0){
    if(contextLost||viewSuspended)return;
    keepAlive=Math.max(keepAlive,performance.now()+duration);
    if(!frame) frame=requestAnimationFrame(animate);
  }
  function size(){
    const w=container.clientWidth,h=container.clientHeight;
    if(!w||!h) return;
    if(seating&&(w/h<1.17||w<850)){
      const ready=seating.ready;
      returnFromDesk();
      ready?.();
    }
    camera.aspect=w/h;
    camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(19.5))/Math.min(1,camera.aspect)));
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(bufferScale(devicePixelRatio,eco));
    renderer.setSize(w,h,false);
    requestDraw();
  }
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    contextLost=true;
    renderer.domElement.setAttribute('aria-label','Переподключение 3D-графики');
    cancelAnimationFrame(frame);frame=0;
    graphics.onLost?.();
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    contextLost=false;
    roomLighting.renew();
    renderer.shadowMap.enabled=!eco;
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.needsUpdate=!eco;
    renderer.domElement.setAttribute('aria-label','Интерактивная 3D-схема зала');
    size();requestDraw();
    graphics.onRestored?.();
  });
  const observer=new ResizeObserver(size);
  observer.observe(container);
  controls.addEventListener('change',()=>requestDraw());
  controls.addEventListener('start',()=>{renderer.domElement.style.cursor='grabbing';});
  controls.addEventListener('end',()=>{renderer.domElement.style.cursor='grab';requestDraw(360);});
  let down;
  function setPointerRay(event) {
    const rect=renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX-rect.left)/rect.width)*2-1,1-((event.clientY-rect.top)/rect.height)*2);
    ray.setFromCamera(pointer,camera);
  }
  function moveFreePreview(point) {
    currentFreePoint=point;
    const free=buildControls.freePlace;
    placementGhost.visible=Boolean(point&&free?.active&&!walkActive);
    if(placementGhost.visible){
      const validity=free.preview?.(point);
      const placement=validity?.placement??point;
      const shape=validity?.footprint??placementFootprint(free.kind,free.type,point.support);
      const y=placement.y??point.y;
      placementGhost.position.set(placement.x,y+shape.height/2,placement.z);
      placementGhost.rotation.y=placement.yaw??point.yaw;
      placementGhost.scale.set(shape.halfWidth*2,shape.height,shape.halfDepth*2);
      const invalid=validity?.ok===false||(!validity&&free.valid===false);
      placementGhost.material.color.setHex(invalid?0xf08c71:0x96dac5);
      placementEdges.material.color.setHex(invalid?0xf4aa90:0xbdefd8);
    }
    requestDraw();
  }
  function freeAt(event){
    setPointerRay(event);
    const free=buildControls.freePlace;
    const desk=bedroom?'desk':stage?null:'bench';
    const levels=desk&&free.kind!=='furniture'?[desk,'floor']:['floor'];
    for(const support of levels){
      if(free.support&&free.support!=='auto'&&free.support!==support)continue;
      const limits=surfaces[support]??{...walkBounds,x:0,z:0,y:0};
      if(Math.abs(ray.ray.direction.y)<1e-8)continue;
      const distance=(limits.y-ray.ray.origin.y)/ray.ray.direction.y;
      if(distance<0)continue;
      ray.ray.at(distance,freeRayTarget);
      const {x,z}=freeRayTarget;
      const q=toBoxSpace(x,z,limits);
      if(Math.abs(q.x)>limits.halfWidth||Math.abs(q.z)>limits.halfDepth)continue;
      return {x,z,y:limits.y,support,surface:support,yaw:free.yaw??0};
    }
    return null;
  }
  function tileAt(event) {
    setPointerRay(event);
    let slot=null;
    let distance=Infinity;
    for(const [cell,bounds] of targetBoxes){
      const hit=hitSlot(ray.ray,cell,bounds,nudge);
      if(!hit) continue;
      const best=hit.distanceToSquared(camera.position);
      if(best<distance){slot=cell;distance=best;}
    }
    return slot;
  }
  function deliveryAt(event){
    if(!deliveryPhase||!buildControls.onDelivery||buildControls.ghost||buildControls.floorEditing||walkActive)return false;
    const area=workPoint(deliveryArea(deliveryPhase));
    if(!area)return false;
    setPointerRay(event);
    const hit=hitArea(ray.ray,area,nudge);
    if(!hit)return false;
    const distance=hit.distanceToSquared(camera.position);
    for(const rig of rigsById.values()){
      if(!rig.placement)continue;
      const cover=hitArea(ray.ray,placedArea(rig,'rig'),nudge);
      if(cover&&cover.distanceToSquared(camera.position)<distance-1e-5)return false;
    }
    const caseHit=hitArea(ray.ray,workPoint({x:.32,y:.729,z:-.8,yaw:0,halfWidth:.20,halfDepth:.30,height:.59}),nudge);
    if(caseHit&&caseHit.distanceToSquared(camera.position)<distance-1e-5)return false;
    return true;
  }
  renderer.domElement.addEventListener('pointerdown',event=>{
    if(!walkActive&&event.button===0&&event.isPrimary) down={x:event.clientX,y:event.clientY,id:event.pointerId};
  });
  renderer.domElement.addEventListener('pointercancel',()=>{down=null;});
  renderer.domElement.addEventListener('pointermove',event=>{
    if(walkActive||down||event.buttons) return;
    if(buildControls.freePlace?.active){
      const point=freeAt(event);
      moveFreePreview(point);
      buildControls.onFreeHover?.(point);
      return;
    }
    const overDelivery=deliveryAt(event)||monitorAt(event);
    const cursor=overDelivery?'pointer':'grab';
    if(renderer.domElement.style.cursor!==cursor)renderer.domElement.style.cursor=cursor;
    if(!buildControls.onTileHover)return;
    const slot=overDelivery?null:tileAt(event);
    if(slot===hoveredSlot) return;
    hoveredSlot=slot;
    buildControls.onTileHover(slot);
  });
  renderer.domElement.addEventListener('pointerleave',()=>{
    if(buildControls.freePlace?.active&&!down){
      moveFreePreview(pinnedFreePoint);buildControls.onFreeHover?.(null);return;
    }
    if(hoveredSlot===null||down) return;
    hoveredSlot=null;
    buildControls.onTileHover?.(null);
  });
  function frontDevice(unit){
    if(unit.kind!=='rack'||!buildControls.onRig)return null;
    const {x,z,yaw:angle}=scenePositions.get(unit);
    const nx=Math.sin(angle),nz=Math.cos(angle);
    const fx=x+nx*.51,fz=z+nz*.51;
    const forward=(camera.position.x-x)*nx+(camera.position.z-z)*nz;
    if(forward<.29||Math.hypot(camera.position.x-x,camera.position.y-1,camera.position.z-z)>7.1)return null;
    const area={x:fx,z:fz,y:0,yaw:angle,halfWidth:.40,halfDepth:.09,height:0};
    let closest=null,depth=Infinity;
    for(const rig of rigsById.values()){
      if(rig.rack!==unit.id||!Number.isInteger(rig.u))continue;
      const base=scenePositions.get(unit).y+.23+rig.u*1.79/rackUnits;
      area.y=base;area.height=mountedHeight(rig);
      const hit=hitArea(ray.ray,area,nudge);
      if(!hit)continue;
      const dd=hit.distanceToSquared(camera.position);
      if(dd<depth){closest=rig.id;depth=dd;}
    }
    return closest;
  }
  renderer.domElement.addEventListener('pointerup',event=>{
    if(walkActive||!down||event.pointerId!==down.id) return;
    const valid=Math.hypot(event.clientX-down.x,event.clientY-down.y)<6;
    down=null;
    if(!valid) return;
    if(buildControls.freePlace?.active){
      const point=freeAt(event);
      moveFreePreview(point);
      if(point){pinnedFreePoint=point;buildControls.onFreeClick?.(point);}
      return;
    }
    if(deliveryAt(event)){
      buildControls.onDelivery({phase:deliveryPhase});
      renderer.domElement.style.cursor='grab';
      return;
    }
    if(monitorAt(event)){graphics.onMonitor?.();return;}
    const slot=tileAt(event);
    if(slot===null) return;
    const unit=unitsBySlot.get(slot);
    if(unit&&buildControls.onUnit){
      const rig=frontDevice(unit);
      if(rig!==null)buildControls.onRig(rig,slot);
      else buildControls.onUnit(unit.id,slot);
    } else if(slot>=0){
      const rig=rigBySlot.get(slot);
      if(stage&&rig&&buildControls.onRig)buildControls.onRig(rig.id,slot);
      else onPick(rig?.id??null,slot);
    }
  });
  function updateGhost(ghost){
    const stamp=ghost?JSON.stringify([ghost.kind,ghost.variant,ghost.slot,ghost.rotation,ghost.valid,unitsBySlot.has(ghost.slot),roomStamp]):'';
    if(ghostStamp===stamp) return false;
    ghostStamp=stamp;
    removeLayer(scene,ghostLayer);
    removeLayer(scene,ghostOutline);
    ghostLayer=ghostOutline=null;
    const position=ghost?slots[ghost.slot]:null;
    if(!position) return true;
    const occupied=unitsBySlot.get(ghost.slot);
    const marker=parts();
    ghostParts(marker,ghost,position,occupied);
    ghostOutline=marker.build();
    scene.add(ghostOutline);
    if(!occupied){
      const body=parts();
      buildUnit(body,ghost,position,[],'normal',modeColor,false);
      ghostLayer=body.build();
      ghostLayer.traverse(object=>{
        if(!object.isInstancedMesh) return;
        object.material=ghost.valid===false?invalidGhostMat:validGhostMat;
        object.instanceColor=null;
      });
      scene.add(ghostLayer);
    }
    return true;
  }
  let resumeWalk=null;
  function update(state,selectedId,view,light,held=[],construction={}){
    priorScene=[state,selectedId,view,light,held,construction];
    const previousFree=buildControls.freePlace;
    buildControls=construction??{};
    controls.mouseButtons.LEFT=buildControls.freePlace?.active?null:orbitLeft;
    if(Boolean(previousFree?.active)!==Boolean(buildControls.freePlace?.active)&&!walkActive){
      renderer.domElement.style.cursor=buildControls.freePlace?.active?'crosshair':'grab';
    }
    const currentFree=buildControls.freePlace;
    const differentItem=previousFree?.kind!==currentFree?.kind||previousFree?.type!==currentFree?.type||previousFree?.id!==currentFree?.id;
    if(!currentFree?.active||differentItem){
      if(currentFreePoint||pinnedFreePoint)moveFreePreview(null);
      pinnedFreePoint=null;
    }else if(currentFreePoint&&(previousFree?.yaw!==currentFree.yaw||previousFree?.grid!==currentFree.grid)){
      if(pinnedFreePoint)pinnedFreePoint={...pinnedFreePoint,yaw:currentFree.yaw??0};
      moveFreePreview({...currentFreePoint,yaw:currentFree.yaw??0});
    }
    const nextEco=light===true||light==='eco'||light==='light';
    if(eco!==nextEco){eco=nextEco;size();}
    const nextRoom=state.room??0;
    const system=state.systems?.[nextRoom];
    const physical=Array.isArray(system?.units);
    const nextStage=physical?1:(!system&&state.stage>0?1:0);
    const nextBedroom=system?.site==='bedroom';
    const model=nextBedroom?displayFor(state):null;
    if(model!==screenModel){screenModel=model;requestDraw()}
    deliveryPhase=nextBedroom?state.usedGpu?.phase:null;
    if(!contextLost)roomLighting.sync(nextBedroom?'bedroom':nextStage?'hall':'garage',eco);
    const nextLayout=physical?hallLayout(state,nextRoom):null;
    const roomBounds=placementBounds(state,nextRoom);
    surfaces=roomBounds.supports;
    layoutItems=system.furniture??{};workKey=nextBedroom?'desk':'bench';
    const layout=JSON.stringify(layoutItems)+'/'+nextStage+'/'+nextRoom+'/'+nextBedroom+'/'+(nextLayout?.id??'');
    if(layout!==roomStamp){
      returnFromDesk();
      const activeView=walkActive?walkMode:null;
      if(activeView)stopWalking();
      if(roomIndex!==nextRoom)physicalAccess=null;
      const changedStage=stage!==nextStage||bedroom!==nextBedroom||currentLayout?.id!==nextLayout?.id;
      roomStamp=layout;
      stage=nextStage;
      roomIndex=nextRoom;
      bedroom=nextBedroom;currentLayout=nextLayout;
      const bedside=relocate({x:-1.38,z:-.76},furnitureTypes.stand,layoutItems.stand);
      const task=workPoint(bedroom?{x:.68,z:-.91}:{x:.33,z:-2.95});
      const lamps=bedroom?[[bedside.x,.59,bedside.z,0xffbf79,.49,1.58],[task.x,.90,task.z,0xffdfae,.27,1.1]]:
        stage?[[-2.2,2.83,-1.7,0xcde6ff,9,6],[2.4,2.83,1.25,0xe2f3ff,8,6]]:
        [[-2.13,2.58,-3.18,0xffcb89,5,4.2],[2.05,2.58,-3.18,0xffdda1,6,4.2]];
      lamps.forEach(([x,y,z,tint,power,reach],i)=>{
        const lamp=localLamps[i];lamp.position.set(x,y,z);lamp.color.setHex(tint);
        lamp.intensity=power;lamp.distance=reach;
      });
      slots=stage?(currentLayout?.slots??hallSlots):bedroom?[[surfaces.desk.x,surfaces.desk.z]]:garageSlots;
      walkBounds={halfWidth:stage?(currentLayout?.width??12)/2-.23:bedroom?3.77:4.76,halfDepth:stage?(currentLayout?.depth??11)/2-.23:bedroom?3.05:3.76};
      removeLayer(scene,walls);
      const hallNumber=state.systems?.slice(0,roomIndex+1).filter(sys=>Array.isArray(sys.units)).length??Math.max(1,roomIndex);
      walls=bedroom?createBedroom(parts,label,place):createInterior(stage,hallNumber,slots,{parts,label,layout:currentLayout,place,cart:layoutItems.cart});
      scene.add(walls);
      removeLayer(scene,chair);chair=null;
      if(!stage){
        const seat=parts();deskChair(seat);chair=seat.build();roomShadows(chair,true);parkChair();scene.add(chair);
      }
      footing.scale.set((walkBounds.halfWidth+.23)/5,1,(walkBounds.halfDepth+.23)/4.5);
      roomShadows(walls,false);
      removeLayer(scene,ceiling);
      ceiling=bedroom?createBedroomCeiling(parts,label):createCeiling(stage,{parts,label,layout:currentLayout});
      ceiling.visible=false;scene.add(ceiling);
      rigStamp='';
      hoveredSlot=null;pinnedFreePoint=null;moveFreePreview(null);
      if(changedStage) reset();
      resumeWalk=activeView;
    }
    const units=physical?system.units.filter(unit=>slots[unit.slot]||wallSlots[unit.slot]):[];
    const activeRigs=state.rigs.filter(rig=>(rig.room??0)===roomIndex&&(slots[rig.slot]||rig.placement));
    const reservations=Array.isArray(held)?held:[];
    const desk=physical&&(system.electricalPower?.enabled||system.dispatchControl?.mode&&system.dispatchControl.mode!=='off')?dispatchStatus(state,nextRoom):null;
    const stateByZone=desk?desk.now.map(zone=>({...zone,controlled:true})):
      system&&Array.isArray(state.contracts)&&Array.isArray(state.models)?liveRoomStatus(state,nextRoom):[];
    const electricalRoutes=new Map((desk?.electrical?.routes??[]).filter(r=>r.rigId!==null).map(r=>[r.rigId,r]));
    const generator=system?.electricalPower?.generator?.installed?desk?.electrical?.generator:null;
    const controlled=desk?new Map(desk.assignments.flatMap(job=>(job.rigIds??[]).map(id=>[id,job]))):null;
    const statusRig=rig=>{
      const zone=units.find(u=>u.id===rig.rack)?.zone??0;
      const live=stateByZone.find(s=>s.zone===zone);
      const job=controlled?.get(rig.id);
      const route=electricalRoutes.get(rig.id);
      const spec=rig.kind.startsWith('workshop-')?rigSpec(state,rig):null;
      return {...rig,diagnostic:state.usedGpu?.phase==='testing'&&state.usedGpu.rigId===rig.id,...(spec?{visualKind:spec.category==='storage'&&rig.rack?'workshop-nas':spec.renderKind,visualU:spec.u,workshopShape:spec.caseFamily,driveCount:spec.drives.length,gpuCount:spec.gpuCount,kw:spec.kw}:{}),servicing:state.maintenance?.jobs.some(j=>j.sourceId===rig.id&&['replacement','restart'].includes(j.phase)),
        backup:Boolean(job?.state==='served'&&route?.circuit&&(route.circuit!==route.primary||route.source!=='grid')),offline:maintenanceOffline(state,rig.id)||(job?job.state!=='served':Boolean(system&&!system.power||live&&!live.online||
        live&&['rent','mine','serve'].includes(rig.mode)&&(!live.network||physical&&live.net===0)))};
    };
    const displayed=activeRigs.map(statusRig);
    const event=stateByZone.length?nextIncident(state,nextRoom):null;
    rackStatusCache.clear();displayForWalk=displayed;
    walkIssues=physical&&walkActive&&walkMode==='third'?rackroomNotices(state,{
      zones:stateByZone,assignments:desk?.assignments??[],incident:event,offline:id=>maintenanceOffline(state,id)
    }):[];
    const fault=event&&event.start<=state.hour?event.type:null;
    const stateUnit=unit=>{
      const z=stateByZone.find(s=>s.zone===(unit.zone??0));
      if(!z)return unit;
      const warning=unit.kind==='feed'&&fault==='grid'||unit.kind==='cool'&&(z.allocatedKw??z.kw)>z.cooling||
        unit.kind==='net'&&!z.network||unit.kind==='ups'&&fault==='grid'&&!z.online;
      const display=!system.power?'off':warning?'fault':z.online?'ok':'off';
      return {...unit,display};
    };
    const displayedUnits=units.map(stateUnit);
    const allPositions={...slots,...wallSlots};
    scenePositions=new Map();
    const plot=(item,kind)=>placementFor(state,item,roomIndex,kind);
    const plottedUnits=displayedUnits.map((unit,i)=>{
      const position=plot(unit,'unit');
      scenePositions.set(units[i],position);
      const point=[position.x,position.z];
      allPositions[unit.slot]=point;
      return {...unit,point,world:position};
    });
    const plottedRigs=displayed.map((rig,i)=>{
      const rack=units.find(unit=>unit.id===rig.rack);
      const world=scenePositions.get(rack)??plot(rig,'rig');
      scenePositions.set(activeRigs[i],world);
      return {...rig,world,point:[world.x,world.z],zone:rack?.zone??0,rotation:world.yaw/(Math.PI/2),kw:rig.kw??gear[rig.kind]?.kw??0};
    });
    const airflow=physical?rackAirflow(state,nextRoom,stateByZone):null;
    const freeObstacles=activeRigs.filter(rig=>rig.placement&&!rig.rack).map(rig=>{
      const area=placedArea(rig,'rig');
      return {...area,id:rig.id,kind:'rig'};
    });
    walkBlocks=roomBounds.furniture.map(box=>({...box,name:box.supports?(bedroom?'desktop-table':'garage-bench'):undefined}));
    if(physical)walkBlocks.push(...units.map(unit=>({id:unit.id,kind:unit.kind==='rack'?'rack':'obstacle',...placedArea(unit,'unit')})));
    if(!bedroom&&!physical)walkBlocks.push(...activeRigs.filter(rig=>!rig.placement).map(rig=>({id:rig.id,kind:'rig',...placedArea(rig,'rig')})));
    walkBlocks.push(...freeObstacles);
    for(const divider of airflow?.baffles??[]){
      const b=aisleDividerBounds(slots,divider);
      if(b)walkBlocks.push({x:b.x,z:b.z,halfWidth:b.width/2,halfDepth:b.depth/2});
    }
    const deskOccupied=bedroom&&plottedRigs.some(rig=>rig.world.surface==='desk'&&rig.placement);
    accessCandidates=physical?units.filter(unit=>unit.kind==='rack').map(unit=>{
      const area=placedArea(unit,'unit');
      return {...area,id:unit.id,kind:'rack',slot:unit.slot,room:roomIndex,rotation:area.yaw/(Math.PI/2)};
    }):bedroom&&!deskOccupied&&!plottedRigs.find(rig=>rig.slot===0)?.placement?[workPoint({
      id:plottedRigs.find(rig=>rig.slot===0)?.id??'home-pc',kind:plottedRigs.some(rig=>rig.slot===0)?'rig':'pc',slot:0,room:roomIndex,x:.32,z:-.8,halfWidth:.20,halfDepth:.28,
      obstacle:'desktop-table'
    })]:[];
    for(const rig of activeRigs){
      if(rig.rack||(!rig.placement&&(bedroom||physical)))continue;
      const area=placedArea(rig,'rig');
      accessCandidates.push({...area,id:rig.id,kind:'rig',slot:rig.slot,room:roomIndex,rotation:area.yaw/(Math.PI/2),
        obstacle:rig.placement?.surface==='desk'?'desktop-table':rig.placement?.surface==='bench'?'garage-bench':undefined});
    }
    if(physicalAccess&&!accessCandidates.some(matchingAccess))physicalAccess=null;
    if(resumeWalk){
      const mode=resumeWalk;resumeWalk=null;
      if(physical&&mode==='third')walkIssues=rackroomNotices(state,{
        zones:stateByZone,assignments:desk?.assignments??[],incident:event,offline:id=>maintenanceOffline(state,id)
      });
      walk(mode);
    }
    checkNearby();
    if(walkActive&&!clearWalkPoint(walker,walkBounds,walkBlocks)){
      const mode=walkMode;stopWalking();walkSites.delete(roomIndex);walk(mode);
    }
    const airflowKey=JSON.stringify([airflow?.enabled,airflow?.baffles,airflow?.rows.map(r=>[r.id,Math.round(r.inlet),Math.round(r.exhaust),Math.round(r.recirculation)])]);
    const thermalOn=view==='heat'||view==='thermal';
    const thermalTag=thermalOn?JSON.stringify([layout,airflowKey,stateByZone.map(z=>[z.zone,z.online,Math.round(z.roomTemp)]),
      plottedUnits.filter(u=>u.kind==='cool').map(u=>[u.point,u.slot,u.zone,u.display]),
      plottedRigs.map(r=>[r.point,r.slot,r.kind,r.mode,r.zone,r.rotation,r.offline,r.tripped,Math.round(r.temp/3)])]):'';
    const newThermal=thermalStamp!==thermalTag;
    if(newThermal){
      thermalStamp=thermalTag;
      removeLayer(scene,thermal);
      thermal=thermalOn?thermalSections(temperatureField(stateByZone,plottedUnits,plottedRigs,airflow),Boolean(stage),bedroom?{width:8,depth:6.6}:currentLayout):null;
      if(thermal)scene.add(thermal);
    }
    const far=(x,z)=>Math.hypot(camera.position.x-x,camera.position.y-1,camera.position.z-z)>(eco?12.5:19.2);
    const distances=plottedUnits.map(u=>far(...u.point));
    const distantRigs=plottedRigs.map(r=>far(...r.point));
    const leased=(state.contracts??[]).filter(c=>c.room===roomIndex).flatMap(c=>c.mounts??[]);
    const visualHolds=new Set(leased.map(m=>String(m.rack)));
    const floorPlan=physical?(buildControls.floorPreview??system.floorPlan):null;
    const tag=JSON.stringify([
      view,screenModel?.id,deliveryPhase,rearAccess,walkActive,physicalAccess?[physicalAccess.kind,physicalAccess.id,physicalAccess.side]:null,generator?[generator.phase,Math.round((desk?.electrical?.totalKw??0)*2)]:null,view==='infra'&&system.electricalPower?.enabled?[system.electricalPower.racks,desk?.electrical?.source,desk?.electrical?.circuits?.A.failed,desk?.electrical?.circuits?.B.failed,desk?.electrical?.routes.map(r=>[r.rack,r.circuit]),buildControls.selectedUnit]:null,(view==='heat'||view==='airflow')?airflowKey:airflow?.baffles,buildControls.floorEditing,floorPlan,reservations,distances,distantRigs,leased.map(m=>[m.rack,m.u,m.size]),displayedUnits.map(u=>[u.id,u.kind,u.variant,u.slot,u.rotation,u.zone,u.display,u.placement]),
      plottedRigs.map(r=>[r.id,r.kind,r.slot,r.u,r.rack,r.world,r.visualU,r.visualKind,r.workshopShape,r.driveCount,r.gpuCount,r.mode,r.tripped,r.offline,r.servicing,r.backup,['heat','thermal','load','usage'].includes(view)?Math.round((r.temp??24)/3):0]),
    ]);
    const activeSelection=(buildControls.selectedUnit??selectedId)+'/'+buildControls.showSelection;
    const redraw=rigStamp!==tag||selected.userData.current!==activeSelection;
    if(rigStamp!==tag){
      rigStamp=tag;
      rigBySlot=new Map(activeRigs.map(rig=>[rig.slot,rig]));
      racksById=new Map(units.map(unit=>[String(unit.id),unit]));
      rigsById=new Map(activeRigs.map(rig=>[String(rig.id),rig]));
      unitsBySlot=new Map(units.map(unit=>[unit.slot,unit]));
      const b=parts();
      if(view==='load'||view==='mode')operationMarkers(b,view,plottedRigs,rackUnits);
      if(view==='infra'&&physical){
        if(system.electricalPower?.enabled)electricalMarkers(b,plottedUnits,system.electricalPower,desk?.electrical,buildControls.selectedUnit);
        else circuitMarkers(b,plottedUnits,heightOf,stateByZone);
      }
      if(physical){
        airflowMarkers(b,view==='airflow'?'heat':view,slots,airflow&&{...airflow,enabled:false});
        if(airflow?.enabled)airflowMarkers(b,view==='airflow'?'heat':view,allPositions,{
          ...airflow,baffles:[],rows:airflow.rows.map(row=>{
            const unit=plottedUnits.find(item=>item.slot===row.slot);
            return unit?{...row,rotation:unit.world.yaw/(Math.PI/2)}:row;
          })
        });
        if(floorPlan)floorPlanMarkings(b,slots,currentLayout,floorPlan,{view,editing:buildControls.floorEditing});
      }
      if(physical){
        if(generator){
          const z=-(currentLayout?.depth??11)/2-1;
          b.surface('pbr-tile',0x72787a,0,.03,z,2.95,.06,1.58);
          buildGenerator(detailLayer(b,far(0,z)),[0,z],{display:generator.phase==='running'?'running':'off',load:desk.electrical.totalKw});
        }
        const byRack=new Map();
        for(const rig of displayed){
          if(!byRack.has(String(rig.rack)))byRack.set(String(rig.rack),[]);
          byRack.get(String(rig.rack)).push(rig);
        }
        if(['infra','network','airflow'].includes(view)){
          const permitted=view==='network'?['rack','net']:view==='airflow'?['rack','cool']:
            system.electricalPower?.enabled?[]:['rack','feed','ups'];
          if(permitted.length)drawLinks(b,units.filter(u=>permitted.includes(u.kind)),allPositions,'infra');
        }
        for(const [index,unit] of displayedUnits.entries()){
          const position=allPositions[unit.slot];
          const {x,y,z,yaw}=plottedUnits[index].world;
          b.contact(position[0],position[1],1.90,1.58);
          const open=unit.kind==='rack'&&physicalAccess?.kind==='rack'&&physicalAccess.id===unit.id?physicalAccess.side:null;
          const shell=walkActive&&unit.kind==='rack'
            ?{...unit,frontOpen:open==='front',rearOpen:open==='rear',rearRightClosed:true}
            :rearAccess===unit.id?{...unit,rearOpen:true}:unit;
          const draw=(body,point)=>buildUnit(detailLayer(b,distances[index]),body,point,byRack.get(String(unit.id))??[],view,modeColor,
            reservations.includes(unit.slot)||visualHolds.has(String(unit.id)));
          if(unit.placement)b.at(transformAt(x,y,z,yaw),()=>draw({...shell,rotation:0},[0,0]));
          else draw(shell,position);

        }
        for(const cell of reservations){
          if(!slots[cell]||unitsBySlot.has(cell))continue;
          const [x,z]=slots[cell];
          for(let offset=-.48;offset<=.49;offset+=.24)b.surface('pbr-tile',0x648395,x,.017,z+offset,1.12,.012,.056,0,Math.PI/8);
        }
      } else if(bedroom){
        place('desk',()=>{
        addGpuDelivery(b,state.usedGpu?.phase);
        const legacyHome=displayed.find(rig=>rig.slot===0)??displayed.find(rig=>!rig.placement);
        addBedroomComputer(b,legacyHome,view,modeColor,walkActive&&!!physicalAccess,
          {peripheralsOnly:!!legacyHome?.placement||(!legacyHome&&deskOccupied),monitor:screenModel});
        },b);
      } else {
        for(const cell of reservations){
          if(!slots[cell])continue;
          const [x,z]=slots[cell];
          b.box(0x293d45,x,0.12,z,1.42,0.11,1.32);
          for(let i=0;i<5;i++)b.box(0x6aadb9,x,0.18,z-.44+i*.22,1.12,0.013,0.08);
          b.led(modes.rent,x,0.13,z+.68,0.78,0.025,0.045);
        }
      }
      for(const [index,rig] of plottedRigs.entries()){
        if(rig.rack||(!rig.placement&&bedroom))continue;
        const {x,y,z,yaw}=rig.world;
        const open=walkActive&&physicalAccess?.id===rig.id;
        if(rig.world.surface!=='floor'||(bedroom&&rig.slot===0)){
          b.at(transformAt(x,y,z,yaw,.32,.729,-.8),
            ()=>addBedroomComputer(b,rig,view,modeColor,open,{caseOnly:true}));
        }else if(rig.placement){
          b.at(transformAt(x,y,z,yaw),()=>addGarageRig(detailLayer(b,distantRigs[index]),rig,0,0,view,modeColor));
        }else if(!physical)addGarageRig(detailLayer(b,distantRigs[index]),rig,x,z,view,modeColor);
      }
      removeLayer(scene,hardware);
      hardware=b.build();
      roomShadows(hardware,true);
      scene.add(hardware);
      targetBoxes.clear();targetAreas.clear();
      for(let i=0;i<slots.length;i++){
        const [x,z]=slots[i];
        const unit=unitsBySlot.get(i);
        const rig=rigBySlot.get(i);
        const h=physical?heightOf(unit):bedroom?1.56:(rig?(rig.kind==='gpu-server'?2.44:1.3):.11);
        targetBoxes.set(i,new THREE.Box3(new THREE.Vector3(x-.84,0,z-.74),new THREE.Vector3(x+.84,h,z+.96)));
      }
      for(const unit of units){
        targetArea(unit.slot,placedArea(unit,'unit'));
      }
      for(const rig of activeRigs){
        if(!rig.placement||rig.rack)continue;
        targetArea(rig.slot,placedArea(rig,'rig'));
      }
    }
    const shade=JSON.stringify([layout,eco,screenModel?.id,deliveryPhase,units.map(u=>[u.kind,u.slot,u.rotation,u.placement]),activeRigs.map(r=>[r.kind,r.slot,r.u,r.placement])]);
    if(shadowStamp!==shade){
      shadowStamp=shade;
      if(!eco)roomLighting.rebuild(walkBounds.halfWidth*2,walkBounds.halfDepth*2,[walls,hardware,chair]);
      renderer.shadowMap.needsUpdate=!eco;
    }
    const current=buildControls.selectedUnit!=null?racksById.get(String(buildControls.selectedUnit)):rigsById.get(String(selectedId));
    let bounds=current?targetBoxes.get(current.slot):null;
    if(bounds&&buildControls.selectedUnit==null&&physical&&Number.isInteger(current.u)){
      const unit=unitsBySlot.get(current.slot);
      selectBounds.copy(bounds);
      selectBounds.min.y=(scenePositions.get(unit)?.y??0)+.20+current.u*1.79/rackUnits;
      selectBounds.max.y=Math.min((scenePositions.get(unit)?.y??0)+heightOf(unit),selectBounds.min.y+mountedHeight(current));
      bounds=selectBounds;
    }
    selected.userData.hasBounds=Boolean(bounds)&&(view!=='normal'||buildControls.showSelection);
    selected.visible=selected.userData.hasBounds&&!walkActive;
    if(bounds){
      const area=targetAreas.get(current.slot);
      bounds.getCenter(selected.position);
      bounds.getSize(selected.scale);
      selected.rotation.y=area?.yaw??0;
      if(area){selected.scale.x=area.halfWidth*2;selected.scale.z=area.halfDepth*2;}
      selected.scale.multiplyScalar(1.02);
    }
    selected.userData.current=activeSelection;
    if(updateGhost(physical&&!buildControls.freePlace?.active?buildControls.ghost:null)||redraw||newThermal)requestDraw();
  }
  function focus(selectedId){
    rearAccess=null;stopWalking();insideMode=false;
    controls.minDistance=3.3;
    const entity=rigsById.get(String(selectedId))??racksById.get(String(selectedId))??
      Array.from(racksById.values()).find(u=>u.kind==='rack')??rigsById.values().next().value;
    if(!entity){reset();return;}

    const {x,z,y}=scenePositions.get(entity);
    center.set(x,y+.8,z);
    nudge.copy(camera.position).sub(controls.target).normalize().multiplyScalar(5.5);
    controls.target.copy(center);
    camera.position.copy(center).add(nudge);
    controls.update();
    requestDraw();
  }
  function inspect(selectedId,reverse=false){
    stopWalking();insideMode=false;
    controls.minDistance=1.35;
    const entity=rigsById.get(String(selectedId))??racksById.get(String(selectedId))??
      Array.from(racksById.values()).find(u=>u.kind==='rack')??rigsById.values().next().value;
    if(!entity){reset();return;}
    const {x,z,y}=scenePositions.get(entity);
    if(bedroom&&entity.slot===0&&!entity.placement){
      controls.minDistance=.52;
      const eye=workPoint({x:reverse?.88:1.19,z:reverse?-1.84:-.07});
      controls.target.set(x,1.02,z);
      camera.position.set(eye.x,reverse?1.54:1.29,eye.z);
      controls.update();requestDraw();return;
    }
    const unit=unitsBySlot.get(entity.slot);
    const yaw=scenePositions.get(entity).yaw+(reverse?Math.PI:0);
    const rackView=unit?.kind==='rack';
    rearAccess=reverse&&rackView?unit.id:null;
    const target=new THREE.Vector3(x,y+(rackView?1.0:stage?1.06:.68),z);
    const candidate=new THREE.Vector3();
    const obstruction=new THREE.Ray();
    let placed=false;
    const distances=rackView?[3.5,3.2,2.95,2.65,2.1,1.55]:[2.65,2.1,1.55];
    for(const reach of distances)for(const offset of [.205,-.205,0,.60,-.60]){
      if(placed)break;
      candidate.set(x+Math.sin(yaw+offset)*reach,rackView?1.36:stage?1.63:1.26,z+Math.cos(yaw+offset)*reach);
      const halfWidth=walkBounds.halfWidth+.23,halfLength=walkBounds.halfDepth+.23;
      if(candidate.x< -halfWidth+.28||candidate.z< -halfLength+.28||candidate.x>halfWidth+.8||candidate.z>halfLength+.8)continue;
      obstruction.origin.copy(candidate);
      obstruction.direction.copy(target).sub(candidate).normalize();
      const depth=candidate.distanceToSquared(target);
      if(Array.from(targetBoxes).some(([slot,bounds])=>{
        if(slot===entity.slot)return false;
        const hit=hitSlot(obstruction,slot,bounds,nudge);
        return hit&&candidate.distanceToSquared(hit)<depth;
      }))continue;
      controls.target.copy(target);
      camera.position.copy(candidate);
      placed=true;
    }
    if(!placed){focus(selectedId);return;}
    controls.update();requestDraw();
  }
  function focusDelivery(){
    const area=workPoint(deliveryArea(deliveryPhase));
    if(!area)return false;
    stopWalking();insideMode=false;rearAccess=null;
    controls.minDistance=1.15;
    controls.target.set(area.x,area.y+.052,area.z);
    camera.position.set(area.x-.88,area.y+.94,area.z+1.6);
    controls.update();requestDraw();
    return true;
  }
  function inside(){
    rearAccess=null;stopWalking();insideMode=true;
    controls.minDistance=1.15;
    if(stage){
      camera.position.set(walkBounds.halfWidth*.77,1.63,walkBounds.halfDepth*.84);
      controls.target.set(-1.28,1.31,-2.36);
    }else if(bedroom){
      camera.position.set(2.60,1.58,2.38);
      controls.target.set(-.42,1.13,-1.34);
    }else{
      camera.position.set(3.92,1.61,3.04);
      controls.target.set(.06,1.25,-2.21);
    }
    controls.update();requestDraw();
  }
  size();
  reset();
  function setSuspended(value){
    const paused=Boolean(value);
    if(viewSuspended===paused)return;
    viewSuspended=paused;
    if(paused){stopKeys();cancelAnimationFrame(frame);frame=0;}
    else requestDraw(260);
  }
  return {update,focus,focusDelivery,inspect,inside,walk,sitAtDesk,returnFromDesk,setSuspended,toggleAccess,interactNearby,walkView:()=>walkActive?walkMode:null,reset,dispose(){
    returnFromDesk();removeLayer(scene,chair);stopWalking();
    if(avatar){scene.remove(avatar.group);avatar.dispose();}
    window.removeEventListener('keyup',walkKeyUp);
    observer.disconnect();
    cancelAnimationFrame(frame);
    controls.dispose();
    removeLayer(scene,walls);
    removeLayer(scene,hardware);
    removeLayer(scene,thermal);
    removeLayer(scene,footing);
    removeLayer(scene,ceiling);
    removeLayer(scene,ghostLayer);
    removeLayer(scene,ghostOutline);
    proximityGeometry.dispose();proximityMaterial.dispose();
    badgeFace.geometry.dispose();badgeStem.geometry.dispose();badgeDot.geometry.dispose();badgeFace.material.dispose();badgeInk.dispose();
    validGhostMat.dispose();
    invalidGhostMat.dispose();
    placementGhost.geometry.dispose();placementGhost.material.dispose();
    placementEdges.geometry.dispose();placementEdges.material.dispose();
    selected.geometry.dispose();
    selected.material.dispose();
    roomLighting.dispose();
    scene.remove(...localLamps);
    renderer.dispose();
    renderer.domElement.remove();
  }};
}
