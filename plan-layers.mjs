import {BufferAttribute, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry} from 'three';

export const airScale=[
  [16,0x3668ac],[22,0x53c1d8],[28,0xafe1b2],[34,0xf2c35d],[42,0xee8a50],[55,0xd64448],
];
export const jobs={idle:0x758890,mine:0xffc767,rent:0x7ad4ea,train:0xc3b3fa,serve:0x8cdfb7};
const circuits=[0xe9aa58,0x74c9e6,0xc3a3f0];
const stopColor=0xe67563;
const clamp=(number,low,high)=>Math.min(high,Math.max(low,number));
export const circuitTint=zone=>circuits[zone]??circuits[0];
export const bufferScale=(dpr,eco)=>eco?Math.min(dpr*.82,1):Math.min(dpr,1.45);

export function workingFraction({mode,temp=24,offline,tripped}){
  return offline||tripped||!mode||mode==='idle'?0:clamp(1-(temp-74)*.031,.4,1);
}

export function temperatureField(zones,units,rigs,airflow=null){
  const powered=zones.filter(zone=>zone.online);
  const online=new Set(powered.map(zone=>zone.zone));
  const airByZone=new Map(powered.map(zone=>[zone.zone,clamp(zone.roomTemp,22,62)]));
  const anchors=[];
  const seen=new Set();
  for(const item of [...units.filter(unit=>unit.kind==='rack'),...rigs]){
    if(!airByZone.has(item.zone))continue;
    const key=[item.zone,...item.point].join('/');
    if(seen.has(key))continue;
    seen.add(key);
    anchors.push({point:item.point,temperature:airByZone.get(item.zone)});
  }
  if(airflow?.enabled){
    for(const row of airflow.rows){
      const rack=units.find(unit=>unit.id===row.id);
      if(!rack||!online.has(row.zone))continue;
      const yaw=row.rotation*Math.PI/2;
      for(const [sign,temperature] of [[1,row.inlet],[-1,row.exhaust]]){
        anchors.push({point:[rack.point[0]+sign*.92*Math.sin(yaw),rack.point[1]+sign*.92*Math.cos(yaw)],temperature});
      }
    }
  }
  return {
    ambient:powered.length?Array.from(airByZone.values()).reduce((a,b)=>a+b)/powered.length:22,
    anchors,
    cool:units.filter(unit=>unit.kind==='cool'&&online.has(unit.zone)&&unit.display!=='off').map(unit=>({
      point:unit.point, strength:unit.display==='fault'?1.5:3.2,
    })),
    hot:(airflow?.enabled?[]:rigs).filter(rig=>online.has(rig.zone)&&workingFraction(rig)>0).map(rig=>{
      const yaw=(rig.rotation??0)*Math.PI/2;
      return {
        point:[rig.point[0]-.58*Math.sin(yaw),rig.point[1]-.58*Math.cos(yaw)],
        strength:clamp(rig.kw*3.1+(rig.temp-24)*.034,0,9)*workingFraction(rig),
      };
    }),
  };
}

export function sampleTemperature(field,x,y,z){
  const contribution=({point,strength},spread)=>
    strength*Math.exp(-((x-point[0])**2+(z-point[1])**2)/spread);
  const warm=field.hot.reduce((sum,source)=>sum+contribution(source,1.12+y*.71),0);
  const cold=field.cool.reduce((sum,source)=>sum+contribution(source,3.8),0);
  const height=clamp(y/2.5,0,1);
  let mass=.17, total=field.ambient*mass;
  for(const {point,temperature} of field.anchors){
    const influence=1/(.64+(x-point[0])**2+(z-point[1])**2);
    mass+=influence;
    total+=temperature*influence;
  }
  return clamp(total/mass+Math.min(warm,13)*(.43+.62*height)-Math.min(cold,8)*(1-.66*height),16,72);
}

function airColor(temperature,result){
  for(let i=1;i<airScale.length;i++){
    const [max,color]=airScale[i];
    if(temperature>max)continue;
    const [min,low]=airScale[i-1];
    return result.setHex(low).lerp(new Color(color),clamp((temperature-min)/(max-min),0,1));
  }
  return result.setHex(airScale.at(-1)[1]);
}

export function thermalSections(field,hall,layout=null){
  const group=new Group();
  const width=layout?layout.width-.4:hall?11.60:9.66, depth=layout?layout.depth-.45:hall?10.55:7.66;
  const color=new Color();
  function section(w,h,nx,ny,opacity,project,order){
    const geometry=new PlaneGeometry(w,h,nx,ny);
    const points=geometry.attributes.position;
    const colors=new Float32Array(points.count*3);
    for(let i=0;i<points.count;i++){
      const [x,y,z]=project(points.getX(i),points.getY(i));
      points.setXYZ(i,x,y,z);
      airColor(sampleTemperature(field,x,y,z),color).toArray(colors,i*3);
    }
    geometry.setAttribute('color',new BufferAttribute(colors,3));
    const surface=new Mesh(geometry,new MeshBasicMaterial({
      vertexColors:true,transparent:true,opacity,side:DoubleSide,depthWrite:false,toneMapped:false,
    }));
    surface.renderOrder=order;
    group.add(surface);
  }
  const ceiling=hall?2.54:2.55;
  section(width,depth,32,28,.69,(x,z)=>[x,.028,z],1);
  section(width,ceiling,32,8,.57,(x,y)=>[x,y+ceiling/2+.065,-depth/2+.38],2);
  section(depth,ceiling,28,8,.56,(z,y)=>[-width/2+.27,y+ceiling/2+.065,z],2);
  // Two chest-height cross-sections show the same scale within the equipment rows.
  for(const z of hall?[-2.08,1.12]:[-.48]){
    section(width-.34,1.0,28,5,.23,(x,y)=>[x,y+1.50,z],3);
  }
  return group;
}

function track(batch,x,z,color,top){
  batch.led(color,x,.047,z,1.12,.017,.031);
  batch.led(color,x-.543,.046,z-.24,.034,.017,.46);
  batch.led(color,x+.543,.046,z-.24,.034,.017,.46);
  if(top!=null){
    batch.led(color,x+.44,(top+.05)*.5,z-.13,.022,top-.07,.023);
    batch.led(color,x+.24,top+.035,z-.13,.43,.023,.032);
  }
}

export function operationMarkers(batch,view,gear,rackUnits){
  const floors=new Map();
  for(const rig of gear){
    const [x,z]=rig.point;
    const off=rig.offline||rig.tripped;
    const fraction=workingFraction(rig);
    const color=off?stopColor:view==='mode'?(jobs[rig.mode]??jobs.idle):
      rig.mode==='idle'?jobs.idle:fraction<.99?0xffb762:0x86c7ac;
    if(rig.rack&&Number.isInteger(rig.u)){
      const yaw=(rig.rotation??0)*Math.PI/2;
      const length=view==='load'?(off?.64:.13+.48*fraction):.62;
      const y=.23+(rig.u+.4)*1.79/rackUnits;
      batch.led(color,x+Math.sin(yaw)*.58,y,z+Math.cos(yaw)*.58,length,.022,.021,0,yaw);
    }
    const group=floors.get(rig.slot)??{x,z,colors:new Map()};
    group.colors.set(color,(group.colors.get(color)??0)+1);
    floors.set(rig.slot,group);
  }
  for(const {x,z,colors} of floors.values()){
    const stripe=1.10/colors.size;
    let i=0;
    for(const color of colors.keys()){
      batch.led(color,x-.55+(++i-.5)*stripe,.047,z+.67,stripe-.025,.019,.083);
    }
  }
}

export function circuitMarkers(batch,units,heightOf,zones){
  for(const unit of units){
    const [x,z]=unit.point;
    const live=zones.find(zone=>zone.zone===unit.zone);
    const tint=circuitTint(unit.zone);
    track(batch,x,z+.63,tint,heightOf(unit));
    if(live&&!live.online)batch.led(stopColor,x+.42,.051,z+.64,.15,.019,.052);
  }
}

export function aisleDividerBounds(slots,{a,b}){
  const first=slots[a],second=slots[b];
  if(!first||!second)return null;
  const [x,z]=first,[tx,tz]=second;
  const alongZ=Math.abs(x-tx)>Math.abs(z-tz);
  return {x:(x+tx)/2,z:(z+tz)/2,width:alongZ?.07:1.55,depth:alongZ?1.55:.07};
}

export function airflowMarkers(batch,view,slots,airflow){
  for(const barrier of airflow?.baffles??[]){
    const bounds=aisleDividerBounds(slots,barrier);
    if(!bounds)continue;
    const {x,z,width,depth}=bounds;
    batch.surface('powder',0x747e77,x,.91,z,width,1.82,depth);
    batch.surface('galvanized',0x849695,x,1.83,z,width+.02,.055,depth+.02);
    batch.box(0xd0ba71,x,1.69,z,width+.022,.057,depth+.022);
  }
  if(!airflow?.enabled||view!=='heat')return;
  for(const row of airflow.rows){
    const point=slots[row.slot];
    if(!point)continue;
    const angle=(row.rotation??0)*Math.PI/2, nx=Math.sin(angle),nz=Math.cos(angle);
    const [x,z]=point;
    const arrow=(direction,offset,color)=>{
      const rotate=direction===1?angle:angle+Math.PI;
      const tip=offset+direction*.16;
      batch.led(color,x+nx*offset,.065,z+nz*offset,.047,.021,.34,0,rotate);
      for(const side of [-1,1]){
        const to=tip-direction*.055;
        batch.led(color,x+nx*to+side*.046*nz,.065,z+nz*to-side*.046*nx,.034,.021,.138,
          0,rotate+side*Math.PI*.23);
      }
    };
    arrow(-1,.87,0x68d2ea);
    arrow(-1,-.82,row.recirculation>3?0xff7357:0xffb05b);
  }
}


export function electricalMarkers(batch,units,config,plan,selected){
  if(!plan)return;
  const colors={A:0xffbf6c,B:0x7cbaff};
  const racks=units.filter(u=>u.kind==='rack');
  for(const rack of racks){
    const [x,z]=rack.point, chain=config.racks[rack.id]??['A'];
    for(const [index,circuit] of chain.entries()){
      const color=plan.circuits[circuit].failed||plan.source==='none'?0x805960:colors[circuit];
      const active=plan.routes.some(r=>r.rack===rack.id&&r.circuit===circuit);
      batch.led(color,x+(index-.5)*.49,.051,z+.64,.42,.019,active?.088:.036);
      if(rack.id!==selected)continue;
      const source=units.find(u=>u.kind==='feed'&&u.zone===(circuit==='A'?0:1))??units.find(u=>u.kind==='feed');
      if(!source)continue;
      const [sx,sz]=source.point, offset=circuit==='A'?-.19:.19, y=active?.059:.040;
      const tx=x+offset,end=z+.7,bus=sz+.79+offset;
      if(Math.abs(sx-tx)>.02)batch.led(color,(sx+tx)/2,y,bus,Math.abs(sx-tx),.012,.025);
      if(Math.abs(sz-bus)>.02)batch.led(color,sx,y,(sz+bus)/2,.025,.012,Math.abs(sz-bus));
      if(Math.abs(end-bus)>.02)batch.led(color,tx,y,(end+bus)/2,.025,.012,Math.abs(end-bus));
    }
  }
}
