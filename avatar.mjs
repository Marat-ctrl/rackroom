import {BoxGeometry, DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, LatheGeometry, Mesh, MeshStandardMaterial, RepeatWrapping, SphereGeometry, Vector2, Vector3} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const up = new Vector3(0, 1, 0);
const place = (node,x,y,z)=>(node.position.set(x,y,z),node);
const shape = (radiusAndHeight, segments=12)=>new LatheGeometry(radiusAndHeight.map(([r,y])=>new Vector2(r,y)),segments);
const saturate = n=>Math.max(0,Math.min(1,n));
const smooth = n=>n*n*(3-2*n);
const TAU=2*Math.PI;
function twill(){
  const size=32, samples=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=4*(y*size+x);
    samples[i]=samples[i+1]=samples[i+2]=122+14*Math.cos((x-2*y)*TAU/4)+5*Math.cos(y*TAU/4);
    samples[i+3]=255;
  }
  const map=new DataTexture(samples,size,size);
  map.wrapS=map.wrapT=RepeatWrapping;
  map.repeat.set(28,16);
  map.magFilter=LinearFilter;
  map.minFilter=LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

export function createAvatar(){
  const group = new Group();
  group.name = 'Rackroom technician';
  const geometry = new Set(), materials = new Set();
  const material = (color,roughness=.92)=>{
    const mat=new MeshStandardMaterial({color,roughness});
    materials.add(mat);
    return mat;
  };
  const make = (parent,geo,mat,x=0,y=0,z=0)=>{
    geometry.add(geo);
    const mesh=place(new Mesh(geo,mat),x,y,z);
    parent.add(mesh);
    return mesh;
  };
  const pivot=(parent,x,y,z)=>{
    const node=place(new Group(),x,y,z);
    parent.add(node);
    return node;
  };
  const canvas=material(0x426575), hem=material(0x304b58);
  const pants=material(0x32363a), bootRubber=material(0x1e2529), sole=material(0x404547);
  const skin=material(0xc89372), hair=material(0x3e302a);
  const badge=material(0xb4bdaf,.6), badgeInk=material(0x3b5556);
  const weave=twill();
  for(const mat of [canvas,pants]){mat.bumpMap=weave;mat.bumpScale=.0008;}
  const brass=material(0xa56838,.57);
  const seam=material(0x53707a,.90), clothHighlight=material(0x38434a,.94);

  const upper=pivot(group,0,.845,0);
  const belt=make(upper,new RoundedBoxGeometry(.310,.12,.19,2,.057),pants,0,.005,0);
  belt.scale.z=1.03;
  const jacket=make(upper,shape([
    [.001,0],[.151,0],[.165,.055],[.176,.14],[.195,.316],[.206,.418],
    [.187,.475],[.110,.515],[.065,.522],[.001,.522],
  ],16),canvas,0,.055,0);
  jacket.scale.z=.57;
  const waist=make(upper,new RoundedBoxGeometry(.331,.036,.195,2,.016),hem,0,.086,.002);
  waist.scale.x=1.012;
  const collar=make(upper,shape([[.001,0],[.110,0],[.094,.039],[.070,.064],[.001,.064]],12),hem,0,.559,.004);
  collar.scale.z=.80;
  make(upper,new BoxGeometry(.009,.384,.008),hem,0,.329,.119);
  const pocketsGeo=new RoundedBoxGeometry(.087,.071,.016,2,.006);
  make(upper,pocketsGeo,hem,-.087,.368,.105);
  make(upper,pocketsGeo,canvas,.087,.368,.105);
  make(upper,new RoundedBoxGeometry(.036,.054,.009,1,.004),badge,.096,.401,.114);
  make(upper,new BoxGeometry(.022,.007,.004),badgeInk,.096,.418,.120);
  make(upper,new BoxGeometry(.127,.012,.007),badge,0,.434,-.111);
  make(upper,new BoxGeometry(.156,.007,.006),seam,0,.453,-.113);

  const ball=new SphereGeometry(1,12,8);
  const ballOf=(parent,mat,x,y,z,w,h,d)=>{
    const mesh=make(parent,ball,mat,x,y,z);
    mesh.scale.set(w,h,d);
    return mesh;
  };
  const head=pivot(upper,0,.598,.009);
  ballOf(head,skin,0,.026,0,.053,.064,.053);
  make(head,shape([[.001,.059],[.032,.060],[.054,.078],[.069,.112],[.080,.148],
    [.079,.191],[.070,.231],[.049,.252],[.001,.259]],18),skin,0,0,.012).scale.z=.94;
  const crown=ballOf(head,hair,-.006,.210,-.012,.084,.077,.081);
  crown.rotation.z=-.11;
  ballOf(head,hair,0,.175,-.033,.079,.081,.064);
  ballOf(head,skin,0,.147,.079,.013,.024,.024);
  ballOf(head,material(0x824e42),0,.105,.076,.022,.003,.006);
  const feature=new SphereGeometry(1,8,6);
  for(const sign of [-1,1]){
    ballOf(head,skin,sign*.079,.155,-.001,.014,.025,.014);
    const eye=make(head,feature,hair,sign*.030,.175,.078);
    eye.scale.set(.010,.004,.0035);
    eye.rotation.z=sign*.04;
  }
  const arms=[], legs=[];
  const sleeve=shape([[.001,-.310],[.051,-.302],[.059,-.190],[.067,-.063],[.061,.010],[.001,.034]],10);
  const cuff=new RoundedBoxGeometry(.094,.042,.087,1,.016);
  const trouserTop=shape([[.001,-.5],[.061,-.492],[.071,-.24],[.086,.1],[.086,.48],[.001,.5]],10);
  const trouserHem=shape([[.001,-.5],[.054,-.490],[.060,-.32],[.062,.45],[.001,.5]],10);
  const bootGeo=new RoundedBoxGeometry(.110,.085,.211,2,.031);
  const soleGeo=new RoundedBoxGeometry(.113,.025,.219,1,.010);
  for(const sign of [-1,1]){
    const shoulder=pivot(upper,sign*.193,.471,.003);
    shoulder.rotation.z=sign*.073;
    make(shoulder,sleeve,canvas);
    const elbow=pivot(shoulder,0,-.282,0);
    make(elbow,sleeve,canvas,0,.003,0).scale.set(.82,.78,.85);
    make(elbow,cuff,hem,0,-.220,0);
    make(elbow,new RoundedBoxGeometry(.061,.083,.040,1,.014),skin,0,-.262,.007).rotation.x=.20;
    const thumb=ballOf(elbow,skin,-sign*.029,-.255,.017,.016,.029,.017);
    thumb.rotation.z=sign*.25;
    arms.push({shoulder,elbow,sign});
    const thigh=make(group,trouserTop,pants);
    const shin=make(group,trouserHem,pants);
    const boot=pivot(group,sign*.090,.0435,0);
    boot.name=sign===-1?'left boot':'right boot';
    make(boot,bootGeo,bootRubber,0,.006,.049);
    make(boot,soleGeo,sole,0,-.031,.049);
    const vamp=make(boot,new RoundedBoxGeometry(.072,.011,.051,1,.004),clothHighlight,0,.046,.069);
    vamp.rotation.x=-.14;
    legs.push({thigh,shin,boot,sign});
  }
  make(upper,new RoundedBoxGeometry(.044,.075,.027,2,.007),hem,-.152,.125,-.072);
  make(upper,new BoxGeometry(.027,.009,.006),brass,-.152,.153,-.088);

  const hip=new Vector3(), knee=new Vector3(), ankle=new Vector3(), direction=new Vector3();
  const fit=(mesh,bottom,top)=>{
    direction.subVectors(top,bottom);
    mesh.position.copy(bottom).addScaledVector(direction,.5);
    mesh.scale.y=direction.length();
    mesh.quaternion.setFromUnitVectors(up,direction.normalize());
  };
  let phase=0, activity=0, run=0, braking=0;
  const brakeStart=legs.map(()=>({z:0,lift:0,pitch:0}));
  const foot=(p,span,duty)=>{
    if(p<duty)return span*(.5-p/duty);
    return span*(smooth((p-duty)/(1-duty))-.5);
  };
  function pose(){
    const theta=TAU*phase;
    const bodyBob=activity*(.019+.026*run)*(1-Math.cos(theta*2))*.5;
    upper.position.y=.845+bodyBob-.045*run*activity;
    upper.rotation.y=.071*Math.sin(theta)*activity;
    upper.rotation.z=.027*Math.cos(theta)*activity;
    upper.rotation.x=(.055+.112*run)*activity;
    head.rotation.x=-upper.rotation.x*.8;
    head.rotation.y=-upper.rotation.y*.65;
    for(const {shoulder,elbow,sign} of arms){
      shoulder.rotation.x=-sign*(.39+.29*run)*Math.cos(theta)*activity;
      elbow.rotation.x=-.14-(.19+.57*run)*activity*(.7+.3*Math.max(0,sign*Math.sin(theta)));
    }
    const cycleLength=1.04+.23*run,duty=.56-.07*run,span=cycleLength*duty;
    for(const [index,{thigh,shin,boot,sign}] of legs.entries()){
      const p=(phase+(sign<0?0:.5))%1;
      const swingProgress=Math.max(0,(p-duty)/(1-duty));
      const swingLift=Math.sin(Math.PI*swingProgress)**1.5;
      const brake=brakeStart[index], settle=1-smooth(braking);
      const stride=braking>0?brake.z*settle:foot(p,span,duty)*activity;
      const lift=braking>0?brake.lift*settle+.034*Math.sin(Math.PI*braking)*Math.min(1,Math.abs(brake.z)*7):
        (.105+.052*run)*swingLift*activity;
      boot.position.set(sign*.087,.0435+lift,stride);
      boot.rotation.x=braking>0?brake.pitch*settle:-.15*swingLift*activity;
      boot.rotation.y=sign*.066;
      hip.set(sign*.092,upper.position.y-.012,0);
      ankle.set(boot.position.x,boot.position.y+.038,stride-.009);
      const dy=hip.y-ankle.y, dz=hip.z-ankle.z, dist=Math.hypot(dy,dz);
      const flex=Math.sqrt(Math.max(0,.390*.390-(dist*.5)**2));
      knee.copy(hip).lerp(ankle,.5);
      knee.y-=dz/(dist||1)*flex;
      knee.z+=dy/(dist||1)*flex;
      fit(thigh,knee,hip);
      fit(shin,ankle,knee);
    }
  }
  pose();
  function update(speedMps,dtSeconds){
    const speed=Number.isFinite(speedMps)?Math.max(0,Math.min(speedMps,5)):0;
    const dt=Number.isFinite(dtSeconds)?Math.max(0,Math.min(dtSeconds,.10)):0;
    const strength=saturate(speed/1.35);
    activity+=(strength-activity)*(1-Math.exp(-22*dt));
    run+=(saturate((speed-2.15)/1.15)-run)*(1-Math.exp(-19*dt));
    if(speed>.05){
      braking=0;
      phase=(phase+speed*dt/(1.04+.23*run))%1;
    }else if(dt>0){
      if(braking===0)for(let i=0;i<legs.length;i++){
        const boot=legs[i].boot;
        brakeStart[i].z=boot.position.z;
        brakeStart[i].lift=boot.position.y-.0435;
        brakeStart[i].pitch=boot.rotation.x;
      }
      braking=Math.min(1,braking+dt/.16);
    }
    pose();
  }
  function sit(t,highDesk=false){
    upper.position.y=.845-.287*t;
    upper.rotation.set(.13*t+.18*Math.sin(t*Math.PI),0,0);
    head.rotation.set(.04*t,0,0);
    for(const {shoulder,elbow} of arms){
      shoulder.rotation.x=-(highDesk?.94:.67)*t;
      elbow.rotation.x=-.14-(highDesk?1.15:1.02)*t;
    }
    for(const {sign,boot,shin,thigh} of legs){
      boot.position.set(sign*.102,.0435,.36*t);
      boot.rotation.x=0;
      hip.set(sign*.092,upper.position.y-.012,0);
      ankle.set(boot.position.x,.0815,boot.position.z);
      knee.copy(hip).lerp(ankle,.5);
      const dy=hip.y-ankle.y,dz=ankle.z,dist=Math.hypot(dy,dz);
      const flex=Math.sqrt(Math.max(0,.39**2-(dist/2)**2));
      knee.y+=dz*flex/dist;
      knee.z+=dy*flex/dist;
      fit(thigh,knee,hip);fit(shin,ankle,knee);
    }
  }
  function dispose(){
    group.removeFromParent();
    geometry.forEach(g=>g.dispose());
    materials.forEach(m=>m.dispose());
    weave.dispose();
  }
  return {group,update,sit,dispose};
}
