const ART_LOCK=new WeakMap();
const copper='#c49a56', slot='#111a22', steel='#b1bac1', board='#384f48';
const shell=['#3c4753','#262f38','#151e27'];
const silver=['#aeb7bd','#77838d','#515f6b'];
const circuit=[board,'#2b403a','#223631'];
const seriesColors=['#77979a','#a38566','#7e93a7','#a79064','#9691a9','#8c9d72'];
const textSafe=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const bounded=(value,lower,upper)=>Math.min(upper,Math.max(lower,Math.floor(Number(value))||0));
const steps=(count,fn)=>Array.from({length:count},(_,i)=>fn(i)).join('');
const fmt=value=>Math.round(value*10)/10;
const point=(x,y,z=0)=>[fmt(x*.92-y*.65),fmt(x*.26+y*.47-z)].join(',');
const poly=(points,fill,edge='none')=>'<polygon points="'+points.map(p=>point(...p)).join(' ')+'" fill="'+fill+'"'+(edge==='none'?'':' stroke="'+edge+'" stroke-width=".7"')+'/>';
const plane=(x,y,w,d,z,body)=>'<g transform="translate('+point(x,y,z)+') matrix(.92 .26 -.65 .47 0 0)">'+body+'</g>';
const rect=(x,y,w,h,fill,rx=0)=>'<rect x="'+fmt(x)+'" y="'+fmt(y)+'" width="'+fmt(w)+'" height="'+fmt(h)+'" rx="'+fmt(rx)+'" fill="'+fill+'"/>';
const circle=(x,y,r,fill)=>'<circle cx="'+fmt(x)+'" cy="'+fmt(y)+'" r="'+fmt(r)+'" fill="'+fill+'"/>';
const box=(x,y,w,d,h,colors,z=0)=>{
  const base=(u,v)=>[u,v,z], top=(u,v)=>[u,v,z+h], r=x+w,f=y+d;
  return poly([base(r,y),base(r,f),top(r,f),top(r,y)],colors[2])+
    poly([base(x,f),base(r,f),top(r,f),top(x,f)],colors[1])+
    poly([top(x,y),top(r,y),top(r,f),top(x,f)],colors[0],'#8997a253');
};
const contacts=(x,y,count,z,space=3)=>plane(x,y,0,0,z,steps(count,i=>rect(i*space,0,space*.67,8,copper,.4)));
const vent=(x,y,w,d,z,count=10)=>plane(x,y,w,d,z,steps(count,i=>rect(i*w/count,0,w/count*.48,d,'#191f25',.8)));
const topLabel=(x,y,w,d,z,color='#b5bec3')=>plane(x,y,w,d,z,rect(0,0,w,d,color,2)+rect(w*.1,d*.2,w*.63,2,'#374653')+rect(w*.1,d*.47,w*.43,1.4,'#74808a'));
function fan(x,y,r,z,tint='#778794'){
  return plane(x,y,0,0,z,circle(0,0,r+2,'#151e26')+circle(0,0,r,'#27343e')+
    steps(8,i=>'<path transform="rotate('+(i*45)+')" d="M0 -2 Q'+fmt(r*.63)+' '+fmt(-r*.34)+' '+fmt(r*.88)+' '+fmt(-r*.15)+' Q'+fmt(r*.75)+' '+fmt(r*.35)+' '+fmt(r*.33)+' '+fmt(r*.37)+'Z" fill="'+tint+'"/>')+
    circle(0,0,r*.27,'#b1bbc0')+circle(0,0,r*.15,'#556673'));
}
const rackFront=(x,y,w,h,z,count,front='#111a22')=>'<g transform="translate('+point(x,y,z)+') matrix(.92 .26 0 -1 0 0)">'+
  steps(count,i=>rect(i*w/count,0,w/count-2,h,front,1)+rect(i*w/count+3,h*.58,Math.max(3,w/count-8),1.6,'#718289')+
    rect(i*w/count+2,h*.2,2,2,i%3===0?'#84b2a1':'#566772'))+'</g>';
const surfaceParts=(n,tone='#6d8584')=>steps(n,i=>rect(5+i*7,4+(i%3)*5,3.8,2.1,tone));
const screws=(w,d)=>[ [4,4],[w-4,4],[4,d-4],[w-4,d-4] ].map(([x,y])=>circle(x,y,1.35,'#c9d0d5')).join('');

const variant=(part)=>{
  let n=2166136261;
  for(const c of String(part.id??part.family??part.category))n=Math.imul(n^c.charCodeAt(0),16777619);
  n>>>=0;
  const v=part.visual;
  const mix=(finite,fallback)=>Number.isFinite(finite)?finite:fallback;
  return {
    style: Math.abs(mix(v?.style,n>>>4))%6,
    rail: Math.abs(mix(v?.layout,n>>>8)+((n>>>12)%13))%13,
    pad: Math.abs(mix(v?.offset,n>>>18)+((n>>>16)%19))%19,
    ribs: Math.abs(mix(v?.ribs??v?.vents,n>>>24)+((n>>>24)%17))%17,
    cell: Math.abs(mix(v?.cells,n>>>27)+((n>>>22)%11))%11,
    pitch: (n>>>2)%7,
  };
};
const scaled=(raw,reference,target,min,max)=>Number.isFinite(raw)&&raw>0
  ?fmt(Math.min(max,Math.max(min,(raw/reference)*target))):target;
const range=(value,min,max)=>Number.isFinite(value)?Math.min(max,Math.max(min,value)):min;
function louver(x,y,w,d,z,v){
  return vent(x,y,w,d,z,5+v.ribs);
}
function profile(x,y,w,d,z,v,fill){
  const cut=4+v.style*1.6, tab=8+v.rail*1.6;
  return poly([[x+cut,y,z],[x+w-tab,y,z],[x+w-tab,y+2,z],[x+w-cut,y+2,z],
    [x+w,y+cut,z],[x+w,y+d-cut,z],[x+w-cut,y+d,z],[x+cut,y+d,z],[x,y+d-cut,z],[x,y+cut,z]],fill);
}
function bracket(x,y,w,d,z,v,fill){
  return plane(x,y,w,d,z,rect(0,0,w,d,fill,1.15)+
    steps(2+(v.cell%4),i=>rect(1+i*w/5,1.25,Math.max(1,w/9),Math.max(.7,d-2.5),slot,.35)));
}

function gpu(part,tone,v){
  const passive=part.visual?.style===3||String(part.cooling).includes('passive'), blower=part.visual?.style===0||part.cooling==='blower';
  const w=scaled(part.visual?.width,240,153,100,182)+(part.visual?0:part.slots===1?-32:part.watts>195?22:0),
    d=scaled(part.visual?.depth,110,52,36,64),h=scaled(part.visual?.height,40,part.slots===1?8:part.slots===3?17:13,7,23);
  const x=-w/2,y=-d/2,n=passive?0:Math.round(range(part.visual?.cells??(blower?1:part.watts>195?3:2),1,3));
  const radius=Math.min(d*.34,w/(n*3.4||1))-.45*(v.pitch%4);
  return box(x-8,y-7,7,d+15,h+3,silver)+box(x-1,y+1,w+2,d+7,4,circuit)+contacts(x+36+v.rail,y+d+1,19,4.2)+box(x,y,w,d,h,shell,3)+
    profile(x+2,y+2,w-4,d-4,h+3.15,v,'#52616d')+
    (passive?louver(x+8,y+7,w-16,d-14,h+3.3,v):steps(n,i=>fan(
      n===1?x+w*(blower?.27:.5)+(v.pad-9)*.6:x+(i+.5)*w/n+(v.pad-9)*.42,
      y+d*.48+(v.rail-6)*.43,radius,h+3.4,blower?'#5c6872':'#697f8a'))) +
    (blower?louver(x+w*.53,y+8,w*.41,d-16,h+3.4,v):'')+
    plane(x+3,y+3,w-6,d-7,h+3.45,rect(0,0,w-6,2,tone)+screws(w-6,d-7))+
    rackFront(x+3,y+d+1,w-6,h*.48,4,8+v.ribs%6)+
    bracket(x+w*.58+v.pad*.5,y+d-5,10+v.cell+v.pitch,4,h+3.46,v,steel);
}
function cpu(part,tone,v){
  const side=scaled(part.visual?.width,45,68,46,89)+(v.pitch-3)*1.3;
  const depth=scaled(part.visual?.depth,45,side,46,89);
  const x=-side/2,y=-depth/2,w=side-15-v.rail*.6,d=depth-15-v.pad*.45;
  return box(x,y,side,depth,5,circuit)+contacts(x+4,y+depth-5,bounded(side/4,10,18),5.2,3.8)+
    box(x+6+v.pitch*.7,y+6,w,d,7,silver,5)+profile(x+7+v.pitch*.7,y+7,w-2,d-2,12.4,v,'#c3cdd1')+
    plane(x+6,y+depth-11,side-12,9,5.25,steps(3+v.cell,i=>rect(i*3.1,1+(i%2)*2,2.2,2.5,'#c5ad70',.4)))+
    plane(x+12+v.pitch*.7,y+12,w-12,d-12,12.5,rect(4,3,(w-15)*.63,2,tone)+
      rect(4,7,(w-15)*.72,1.6,'#76858d')+circle(w-15,d-15,1.35,'#747f89'));
}
function ram(part,tone,v){
  const w=scaled(part.visual?.width,133,146,69,150),d=scaled(part.visual?.depth,31,26,19,40),
    x=-w/2,y=-d/2;
  const banks=range(part.visual?.cells??(part.ecc?9:8),4,12),pitch=(w-20)/banks;
  const cover=part.visual?.style??(String(part.memory).includes('5')?2:0);
  return box(x,y,w,d,4,circuit)+contacts(x+3,y+d-5,Math.round((w-10)/6),4.3,6)+
    plane(x+8+v.pitch*.46,y+4,w-14,d-8,4.4,steps(banks,i=>rect(fmt(i*pitch),i%2===0?v.rail*.24:1,
      fmt(pitch*(.66+.03*v.cell)),fmt(d*.49-v.pad*.11),part.ecc?'#202933':'#33424d',1))+
      rect(0,0,w-16,2,tone)+rect(w*.43,5,22,6,'#9babb0',1))+
    (cover?box(x+1,y+1,w-2,6+v.style*1.2,3,silver,4)+
      profile(x+2,y+1,w-4,8+v.style*1.7,7.15,v,'#6f7c88'):'')+
    bracket(x+w*.36+v.pad*.37,y+d-6,7+v.style,6,4.5,v,'#1c322f');
}
function drive(part,tone,v){
  const m2=String(part.formFactor).includes('m2'), disk=part.media==='hdd';
  if(m2){
    const w=scaled(part.visual?.width,80,136,65,161),d=scaled(part.visual?.depth,22,28,20,35),x=-w/2,y=-d/2;
    const chips=range(part.visual?.cells??(3+v.cell%3),2,7),pitch=(w-38)/chips;
    return box(x,y,w,d,3,circuit)+contacts(x+w-18,y+4,5,3.4,3.2)+
      plane(x+2,y+2,w-4,d-4,3.5,circle(5,d*.42,3,steel)+circle(5,d*.42,1,slot)+
        steps(chips,i=>rect(fmt(13+i*pitch),fmt(2+(i%2)*v.rail*.33),fmt(pitch*.72),fmt(d-10-v.pad*.25),'#243039',1)))+
      (part.visual?.style===4?box(x+11,y+2,w-31,d-4,6,silver,3)+louver(x+15,y+4,w-39,d-8,9.3,v):'')+
      bracket(x+12,y+d-7,13+v.pitch*2,5,3.6,v,tone);
  }
  const w=scaled(part.visual?.width,100,disk?114:100,68,130),
    d=scaled(part.visual?.depth,70,disk?79:63,40,92),
    h=scaled(part.visual?.height,15,disk?12:part.formFactor==='u2'?11:6,5,20);
  return box(-w/2,-d/2,w,d,h,disk?silver:shell)+
    plane(-w/2+4,-d/2+4,w-8,d-8,h+.35,screws(w-8,d-8)+(disk?circle(w*.57,d*.40,d*.32,'#8e9ba4'):''))+
    (disk?plane(-w/2+4,-d/2+4,w-8,d-8,h+.38,circle(w*.59+v.pitch*.4,d*.42+v.rail*.2,d*.31-v.pad*.17,'#94a0a9')):
      profile(-w*.44,-d*.41,w*.88,d*.83,h+.42,v,'#556673'))+
    topLabel(-w*.37,-d*.27,w*.36,d*.38,h+.55,disk?'#d1d6d7':tone)+
    bracket(w*.12-v.rail*.45,d*.25,13+v.pitch*2,4+v.pad*.2,h+.58,v,steel)+
    rackFront(w*.04-v.ribs*.43,d/2+.24,w*.42,h*.51,1,part.interface==='nvme'?2:3);
}
function motherboard(part,tone,v){
  const w=scaled(part.visual?.width,244,part.formFactor==='ITX'?87:part.formFactor==='E-ATX'?129:106,82,132),
    d=scaled(part.visual?.depth,244,part.formFactor==='ITX'?85:105,82,114);
  const x=-w/2,y=-d/2, bx=x+17+v.rail*.87, by=y+14+v.pad*.71;
  const gpuCount=bounded(part.gpuSlots,1,7),rams=bounded(part.ramSlots,2,12),sata=bounded(part.sataPorts,1,9);
  const profile=part.visual?.style??v.style, chipX=x+w*(profile===2?.56:.71), chipY=y+d*(profile===1?.58:.72);
  const vrm=profile>=2?box(bx-5,by-6,32,5+v.pitch,4,silver,3)+
    louver(bx-4,by-5,30,3+v.pitch,7.3,v):'';
  return box(x,y,w,d,3,circuit)+plane(x+3,y+3,w-6,d-6,3.4,screws(w-6,d-6)+surfaceParts(7+v.cell%6)+
    steps(4,i=>'<path d="M'+fmt(w*.29+i*3)+' 21v'+(20+i*3)+'h'+(37+i*3)+'" stroke="#799589" stroke-width=".65" fill="none"/>'))+
    vrm+box(bx,by,26+v.style,29+v.pitch,4,silver,3)+plane(bx+4,by+4,22,22,7.3,
      rect(0,0,18+v.style,21+v.pitch,'#69767d',2)+rect(3,3,13+v.style,15+v.pitch,'#a49e88',1))+
    plane(x+w*.58,y+9,w*.31,d*.47,3.5,steps(rams,i=>rect(i*2.7,0,1.8,fmt(d*.43+v.style),i%2?tone:'#b5bfc7',.65)))+
    steps(gpuCount,i=>box(x+14+v.pitch,y+d-9-i*5.2,w*(i%3===2?.32:.48),2.3,1.8,shell,3))+
    steps(3+v.style%3,i=>box(x+1,y+7+i*14,8,7.8,5+((i+v.cell)%4),silver,3))+
    box(chipX,chipY,w*.19,d*.15,4+v.style*.55,silver,3)+
    louver(chipX+1,chipY+1,w*.15,d*.12,7.3+v.style*.55,v)+
    plane(x+w-9,y+d*.47,8,35,3.55,steps(sata,i=>rect(0,i*3.3,7,2.4,slot,.25)));
}
function power(part,tone,v){
  if(part.formFactor==='CRPS'){
    const w=scaled(part.visual?.width,200,134,85,157),
      d=scaled(part.visual?.depth,54,24,17,39),h=scaled(part.visual?.height,40,15,12,24);
    const one=(y)=>box(-w/2,y,w,d,h,silver)+topLabel(-20+v.pad*.63,y+3,28,Math.max(4,d-7),h+.4,tone)+
      louver(-w/2+6+v.pitch,y+3,24+v.rail*.49,d-6,h+.4,v)+
      rackFront(-w/2+7,y+d+.25,w*.42,h*.55,2,2+v.cell%5);
    return one(-d*.95)+(part.redundant?one(4):'');
  }
  const sfx=part.formFactor==='SFX',
    w=scaled(part.visual?.width,150,sfx?81:112,73,125),
    d=scaled(part.visual?.depth,135,sfx?63:75,57,90),
    h=scaled(part.visual?.height,86,sfx?22:30,19,34);
  return box(-w/2,-d/2,w,d,h,shell)+
    fan(-w*.1+v.rail*.63,(v.pad-9)*.58,d*(.29+v.pitch*.012),h+.2)+
    plane(-w/2+3,-d/2+3,w-6,d-6,h+.31,screws(w-6,d-6))+
    bracket(w*.25,-d*.36,15+v.style*1.1,9+v.ribs*.42,h+.38,v,steel)+
    topLabel(w*.24,d*.15,w*.19,d*.17,h+.4,tone)+
    rackFront(-w*.43,d/2+.24,w*.86,h*.56,5,bounded(part.gpuConnectors??(3+v.cell%5),2,8));
}
function cooler(part,tone,v){
  if(part.liquid){
    const w=scaled(part.radiatorMm,240,111,66,156),x=-w*.61,y=-33;
    const d=scaled(part.visual?.depth,120,42,38,53),h=12+v.style*.55,n=w>130?3:w>76?2:1;
    const tubeEndX=36+v.rail*.89,tubeEndY=36+v.pad*.56;
    return box(x,y,w,d,h,shell)+louver(x+3,y+3,w-6,d-6,h+.4,v)+
      steps(n,i=>fan(x+(i+.5)*w/n,y+d*.5,d*.34-v.pitch*.38,h+.65))+
      '<g fill="none" stroke="#536573" stroke-width="5" stroke-linecap="round"><path d="M'+point(x+w,y+7,8)+' Q'+point(97+v.pad,-9,4)+' '+point(tubeEndX,tubeEndY,2)+'"/><path d="M'+
      point(x+w,y+14,11)+' Q'+point(109+v.rail,-3,6)+' '+point(tubeEndX+4,tubeEndY+3,2)+'"/></g>'+
      box(tubeEndX-13,tubeEndY-8,21+v.cell,22+v.pitch,10,shell)+fan(tubeEndX,tubeEndY+6,7,10.3);
  }
  const low=part.heightMm<65,w=scaled(part.visual?.width,105,53,43,69),
    d=scaled(part.visual?.depth,110,57,41,71),h=scaled(part.heightMm,118,low?40:43,12,56),x=-w/2,y=-d/2;
  return box(x,y,w,d,h,silver)+rackFront(x,y+d+.24,w,h-3,1,6+v.ribs%14,'#677680')+
    (low?'':box(x-8-v.pitch*.7,y+3+v.rail*.5,8,d-7-v.rail*.5,h*.84,shell,1))+
    profile(x+1,y+1,w-2,d-2,h+.2,v,'#8e9ba4')+
    fan(x+w/2+(v.pad-9)*.36,y+d/2,Math.min(w,d)*(.33+v.pitch*.012),h+.4)+
    bracket(x+4,y+d*.69,10+v.cell*.51,6,h+.48,v,copper);
}
function link(part,tone,v){
  const w=scaled(part.visual?.width,115,part.ports>2?119:99,72,131),
    d=scaled(part.visual?.depth,68,43,32,55),x=-w/2,y=-d/2;
  const heatsinkX=x+w*.48+v.rail*.83,heatsinkY=y+6+v.pad*.67;
  return box(x,y,w,d,3,circuit)+contacts(x+18+v.rail,y+d-4,13,3.4)+
    plane(x+3,y+3,w-6,d-6,3.4,screws(w-6,d-6)+surfaceParts(6+v.cell%7))+
    box(heatsinkX,heatsinkY,20+v.style,15+v.pitch,8,silver,3)+
    louver(heatsinkX+2,heatsinkY+2,16+v.style,11+v.pitch,11.4,v)+
    box(x-5,y-7,6,d+14,14,silver)+
    steps(bounded(part.ports,1,6),i=>box(x+4+(i%2)*v.pitch*.81,y+2+i*(d-3)/bounded(part.ports,1,6),
      (part.role==='storage'?16:24)+v.style*.78,Math.min(7,(d-4)/bounded(part.ports,1,6)-1),6,part.role==='storage'?shell:silver,3))+
    bracket(x+w*.69+v.pad*.39,y+d-9,11+v.cell*.84,6,3.65,v,tone);
}
function chassis(part,tone,v){
  if(part.rack||part.mount==='rack'){
    const u=bounded(part.sizeU??part.u,1,8),height=6+u*5,
      w=scaled(part.visual?.width,440,148,136,157),d=scaled(part.visual?.depth??part.depthMm,640,68,42,87),
      x=-w/2,y=-d/2;
    return box(x,y,w,d,height,shell)+louver(x+15+v.rail,y+6,w-43-v.rail,d-14,height+.3,v)+
      box(x-4,y+d-1,12,7,height+4,silver)+box(x+w-4,y+d-1,12,7,height+4,silver)+
      rackFront(x+13+v.pitch,y+d+.3,w-26-v.pitch,height*.68,Math.max(3,height*.14),bounded(part.driveBays,2,12))+
      bracket(x+w*.63+v.pad*.45,y+6,21+v.cell,9,height+.4,v,tone);
  }
  const open=part.family==='frame'||part.mount==='frame',
    w=scaled(part.visual?.width,240,open?116:65,52,124),
    d=scaled(part.visual?.depth,400,open?62:71,43,87),
    h=scaled(part.visual?.height,410,open?27:69,20,73),x=-w/2,y=-d/2;
  if(open)return box(x,y,w,d,5,shell)+
    [[x,y],[x+w-5,y],[x,y+d-5],[x+w-5,y+d-5]].map(([a,b])=>box(a,b,5,5,h,silver)).join('')+
    box(x,y+v.rail*.59,w,5,4,silver,h)+box(x,y+d-5,w,5,4,silver,h)+
    box(x+w*.44+v.pad*.95,y+2,4,d-6,3,silver,h-5-v.pitch*.8)+louver(x+6,y+7,w-12,d-14,5.3,v);
  return box(x,y,w,d,h,shell)+louver(x+4+v.rail*.47,y+4,w-9-v.rail*.47,d-17,h+.32,v)+
    rackFront(x+4+v.pitch*.53,y+d+.24,w-8-v.pitch*.53,h*.76,h*.10,part.driveBays>=5?4:3)+
    bracket(x+5+v.pad*.56,y+d-11,13+v.cell*.85,8,h+.36,v,tone);
}
const blocks={gpu,cpu,ram,drive,board:motherboard,psu:power,cooling:cooler,link,case:chassis};

function geometry(part,tint){
  return blocks[part.category](part,tint,variant(part));
}

export function partGeometryKey(part){
  if(!part||!Object.hasOwn(blocks,part.category))return '';
  return geometry(part,'').replace(/ (?:fill|stroke|stroke-width)="[^"]*"/g,'');
}

export function partArtwork(part,{title}={}){
  if(!part||!Object.hasOwn(blocks,part.category))return '';
  let body=ART_LOCK.get(part);
  if(!body){
    const seed=String(part.family??part.id??'').split('').reduce((sum,c)=>sum+c.charCodeAt(0),0);
    const tint=seriesColors[seed%seriesColors.length], art=geometry(part,tint);
    body='<rect x=".5" y=".5" width="249" height="133" rx="11" fill="#546570" fill-opacity=".08" stroke="#879aaa" stroke-opacity=".2"/>'+
      '<path d="M17 28v-11h11m194 0h11v11m0 78v11h-11m-194 0H17v-11" fill="none" stroke="#7b929c" stroke-opacity=".28"/>'+
      '<ellipse cx="125" cy="111" rx="73" ry="12" fill="#101c29" fill-opacity=".10"/>'+
      '<g transform="translate(125 '+(part.category==='case'?91:part.category==='cooling'?87:80)+') scale('+(part.category==='case'?'.80':'.92')+')">'+art+'</g>';
    if(Object.isFrozen(part))ART_LOCK.set(part,body);
  }
  const label=title?'<title>'+textSafe(title===true?part.name??'Компонент':title)+'</title>':'';
  return '<svg class="part-art" viewBox="0 0 250 134" focusable="false"'+(label?' role="img"':' aria-hidden="true"')+' xmlns="http://www.w3.org/2000/svg">'+label+body+'</svg>';
}
