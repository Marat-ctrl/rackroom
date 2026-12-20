import * as THREE from 'three';
const saved=new Map();
const plates={
  'rack': ['24U','19″ RACK'],
  'feed': ['ВВОД','РАСПРЕДЕЛЕНИЕ'],
  'cool': ['ОХЛАЖДЕНИЕ','IN-ROW'],
  'ups': ['ИБП','БАТАРЕЙНЫЙ БЛОК'],
  'net': ['СЕТЬ','PATCH PANEL'],
  'server': ['ВЫЧИСЛЕНИЯ','GPU NODE'],
  'asic': ['ASIC','FAN / TEMP'],
  'bench-meter': ['V / Ω','SELECT'],
  'aux-feed': ['РЕЗЕРВ','ВСПОМОГАТЕЛЬНЫЙ ВВОД'],
  'dual-ups': ['ИБП A / B','ДВА СИЛОВЫХ МОДУЛЯ'],
  'direct-cooler': ['ЖИДКОСТЬ','ПОДАЧА / ОБРАТКА'],
  'row-exchanger': ['ТЕПЛООБМЕН','МЕЖСТОЕЧНЫЙ БЛОК'],
  'generator': ['ДИЗЕЛЬ','РЕЗЕРВНОЕ ПИТАНИЕ'],
  'inference': ['ИНФЕРЕНС','GPU NODE'],
  'training': ['ОБУЧЕНИЕ','GPU NODE'],
};
const hardwareAtlas={
  'hw-fan': [128,128],
  'hw-48p': [576,118],
  'hw-patch': [576,83],
  'hw-psu': [128,112],
  'hw-rear-io': [440,104],
  'hw-rail': [48,768],
  'hw-breaker': [170,120],
  'hw-cool-display': [192,144],
  'hw-ups-display': [176,128],
  'hw-compute-io': [320,92],
  'hw-pdu-io': [222,118],
  'hw-gen-control': [278,144],
  'hw-hydronic': [176,130],
};

function socket(ctx,x,y,w,h,coat='#111a1b'){
  ctx.fillStyle='#777f7b';ctx.fillRect(x,y,w,h);
  ctx.fillStyle='#14191a';ctx.fillRect(x+2,y+2,w-4,h-4);
  ctx.fillStyle=coat;ctx.fillRect(x+5,y+5,w-10,h-10);
}

function textLine(ctx,text,x,y,size,color='#bdc9bf'){
  ctx.fillStyle=color;
  ctx.font=size+'px monospace';
  ctx.fillText(text,x,y);
}

function fanFace(ctx,w,h,plug=false){
  const x=plug?42:w/2, y=h/2, radius=plug?36:w*.423;
  ctx.fillStyle=plug?'#4c575c':'#2e3537';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#11191a';ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();
  for(let i=0;i<7;i++){
    const angle=Math.PI*2*i/7;
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    ctx.fillStyle=i%2?'#4c5758':'#65716e';
    ctx.beginPath();
    ctx.moveTo(radius*.11,-radius*.105);
    ctx.bezierCurveTo(radius*.34,-radius*.33,radius*.79,-radius*.29,radius*.85,-radius*.15);
    ctx.bezierCurveTo(radius*.76,radius*.085,radius*.55,radius*.20,radius*.23,radius*.27);
    ctx.closePath();ctx.fill();ctx.restore();
  }
  ctx.fillStyle='#333f40';ctx.beginPath();ctx.arc(x,y,radius*.24,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#778282';ctx.lineWidth=2;
  for(let n=1;n<5;n++){
    ctx.beginPath();ctx.arc(x,y,radius*(.19+n*.17),0,Math.PI*2);ctx.stroke();
  }
  ctx.strokeStyle='#95a29f';ctx.lineWidth=3;
  for(const angle of [Math.PI/4,Math.PI*.75]){
    ctx.beginPath();ctx.moveTo(x+Math.cos(angle)*radius,y+Math.sin(angle)*radius);
    ctx.lineTo(x-Math.cos(angle)*radius,y-Math.sin(angle)*radius);ctx.stroke();
  }
  if(plug){
    socket(ctx,85,33,36,29);
    for(let i=0;i<3;i++){ctx.fillStyle='#9b9e8e';ctx.fillRect(91+i*8,45,2,7);}
    ctx.fillStyle='#99c88f';ctx.fillRect(91,70,7,5);
    ctx.fillStyle='#a88c53';ctx.fillRect(113,81,8,20);
  }else{
    ctx.fillStyle='#899491';
    for(const i of [9,w-9])for(const j of [9,h-9]){
      ctx.beginPath();ctx.arc(i,j,3.8,0,Math.PI*2);ctx.fill();
    }
  }
}

function portsFace(ctx,w,h,patch){
  ctx.fillStyle=patch?'#303a3e':'#425766';ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#252f33';ctx.fillRect(5,5,w-10,3);ctx.fillRect(5,h-8,w-10,3);
  const x0=patch?63:101, pitch=patch?19:16, rows=patch?1:2;
  for(let row=0;row<rows;row++){
    for(let i=0;i<24;i++){
      const x=x0+i*pitch+Math.floor(i/6)*(patch?3:5), y=(patch?28:27)+row*38;
      socket(ctx,x,y,pitch-2,24,patch?'#303637':'#303a3f');
      ctx.fillStyle='#b9aa77';
      for(let contact=0;contact<4;contact++)ctx.fillRect(x+4+contact*2,y+5,1,7);
      if(!patch){
        ctx.fillStyle=((i+row*3)%7===0)?'#93bb91':'#273c3e';ctx.fillRect(x+4,y-8,5,4);
      }
      if(i%4===0)textLine(ctx,String(i+row*24+1),x,y+34,8);
    }
  }
  if(!patch){
    for(let i=0;i<4;i++){ctx.fillStyle=i%3?'#7b9f82':'#c3a26b';ctx.fillRect(11,24+i*12,6,4);}
    socket(ctx,41,26,34,17);socket(ctx,41,57,34,19);
    for(let i=0;i<4;i++)socket(ctx,w-63+i*13,50,12,25);
    textLine(ctx,'UPLINK',w-66,44,9);
  }
  for(const x of [10,w-13]){ctx.fillStyle='#85908c';ctx.fillRect(x,h-19,4,4);}
}

function drawHardware(ctx,w,h,key){
  switch(key){
    case 'hw-fan':fanFace(ctx,w,h);break;
    case 'hw-psu':fanFace(ctx,w,h,true);break;
    case 'hw-48p':portsFace(ctx,w,h,false);break;
    case 'hw-patch':portsFace(ctx,w,h,true);break;
    case 'hw-rail':{
      ctx.fillStyle='#818b8b';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#707879';ctx.fillRect(0,0,9,h);
      for(let i=0;i<24;i++){
        const y=h-(i+1)*32;
        ctx.fillStyle='#3b4344';ctx.fillRect(17,y+2,31,1);
        for(const offset of [7,15,23]){ctx.fillStyle='#1f292a';ctx.fillRect(24,y+offset,9,6);}
        if(i%2===0)textLine(ctx,String(i+1),4,y+19,13,'#d7caa7');
      }
      break;
    }
    case 'hw-rear-io':{
      ctx.fillStyle='#7d8582';ctx.fillRect(0,0,w,h);
      for(let i=0;i<12;i++){
        const x=119+i*24;
        socket(ctx,x,19,21,66);
        ctx.fillStyle=i%4===2?'#7c6757':'#4a5555';ctx.fillRect(x+8,26,6,44);
        ctx.fillStyle='#bac1b8';ctx.fillRect(x+8,16,6,5);
      }
      for(let i=0;i<4;i++)socket(ctx,13+i*23,26,19,18);
      socket(ctx,13,58,27,24,'#425f71');socket(ctx,57,57,34,23);
      socket(ctx,411,32,18,38);
      textLine(ctx,'MGMT',13,96,10,'#303a39');
      break;
    }
    case 'hw-breaker':{
      ctx.fillStyle='#344046';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#20272a';ctx.fillRect(10,9,150,99);
      ctx.fillStyle='#87938a';ctx.fillRect(16,15,138,20);
      textLine(ctx,'INCOMING',21,31,13,'#263232');
      socket(ctx,14,47,45,38);socket(ctx,69,55,31,28);
      ctx.fillStyle='#a65a50';ctx.fillRect(71,58,27,21);
      ctx.fillStyle='#799379';ctx.fillRect(108,58,31,21);
      textLine(ctx,'0 / I',101,98,15);
      break;
    }
    case 'hw-compute-io':{
      ctx.fillStyle='#414e54';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#242d30';ctx.fillRect(5,9,w-10,h-18);
      for(let i=0;i<7;i++){
        const x=17+i*27;
        socket(ctx,x,25,22,32,i>3?'#3b5f67':'#292e31');
        ctx.fillStyle='#9db488';ctx.fillRect(x+6,21,5,3);
      }
      socket(ctx,223,26,34,32);socket(ctx,264,26,35,32);
      for(let i=0;i<4;i++){ctx.fillStyle=i===2?'#b7a56f':'#708681';ctx.fillRect(230+i*9,67,4,4);}
      textLine(ctx,'ETH 0↔1',17,79,11);textLine(ctx,'MGMT',87,79,11);textLine(ctx,'AC A / B',222,79,11);
      break;
    }
    case 'hw-pdu-io':{
      ctx.fillStyle='#656a66';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#363e40';ctx.fillRect(5,8,w-10,h-16);
      for(let i=0;i<4;i++){
        const x=24+i*51;
        ctx.fillStyle=i%2?'#997457':'#60828a';ctx.fillRect(x-4,38,28,39);
        socket(ctx,x,41,20,33);
        textLine(ctx,String(i+1).padStart(2,'0'),x,92,12);
      }
      textLine(ctx,'L1    L2    L3    N',24,29,15);
      break;
    }
    case 'hw-gen-control':{
      ctx.fillStyle='#273132';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#ddd0ac';ctx.fillRect(11,10,w-22,19);
      textLine(ctx,'LOCAL GENERATOR CONTROL',16,25,13,'#393c35');
      ctx.fillStyle='#859d89';ctx.fillRect(14,39,133,67);
      textLine(ctx,'AC RESERVE',20,58,14,'#2d473c');
      textLine(ctx,'AUTO / MAN',20,78,13,'#2d473c');
      textLine(ctx,'HOURS & LOAD',20,98,11,'#385946');
      for(const [i,label] of ['READY','RUN','FAULT'].entries()){
        ctx.fillStyle=['#a2bb91','#a8b994','#b38068'][i];ctx.fillRect(160,45+22*i,9,7);
        textLine(ctx,label,178,53+22*i,13);
      }
      ctx.fillStyle='#9e4f43';ctx.beginPath();ctx.arc(w-30,h-30,15,0,Math.PI*2);ctx.fill();
      textLine(ctx,'STOP',w-47,h-8,11);
      break;
    }
    case 'hw-hydronic':{
      ctx.fillStyle='#344a51';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#a5adb0';ctx.fillRect(9,9,w-18,h-18);
      for(const [i,label] of ['SUPPLY','RETURN'].entries()){
        ctx.fillStyle=i?'#a5795e':'#47818f';ctx.fillRect(16,25+i*49,15,15);
        textLine(ctx,label,40,38+i*49,14,'#31474b');
        ctx.fillStyle='#424f50';ctx.fillRect(40,44+i*49,w-64,5);
      }
      break;
    }
    case 'hw-cool-display':
    case 'hw-ups-display':{
      const cooling=key==='hw-cool-display';
      ctx.fillStyle='#202b30';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#536b70';ctx.fillRect(12,11,w-24,h-42);
      ctx.fillStyle='#96a9a9';ctx.fillRect(16,15,w-32,h-50);
      textLine(ctx,cooling?'IN-ROW':'UPS',25,38,19,'#253f41');
      textLine(ctx,cooling?'SUPPLY / RETURN':'INPUT / OUTPUT',25,62,12,'#324e4c');
      for(let i=0;i<5;i++){
        ctx.fillStyle=i%2?'#c5cfc4':'#798e8a';ctx.fillRect(25,70+i*5,w-49,2);
      }
      for(let i=0;i<3;i++){ctx.fillStyle=['#a3b6ab','#8aa09e','#7c8f89'][i];ctx.fillRect(49+i*33,h-23,18,8);}
      break;
    }
  }
}

export function getDecalMaterial(key){
  if(saved.has(key))return saved.get(key);
  const c=document.createElement('canvas'), screen=key==='bench-screen'||key==='home-console', wear=key==='floor-scuffs';
  const glow=['desk-lamp-glow','bench-lamp-glow','screen-bounce'].includes(key);
  const fan=key==='fan-running';
  const alpha=wear||glow||fan||key==='case-io'||key==='bench-edge';
  const hardware=hardwareAtlas[key];
  c.width=hardware?hardware[0]:screen?384:glow||fan?128:192;c.height=hardware?hardware[1]:screen||wear?192:glow||fan?128:80;
  const ctx=c.getContext('2d');
  if(hardware){
    drawHardware(ctx,c.width,c.height,key);
  }else if(wear){
    const sample=i=>{const x=Math.sin(47.77*(i+1))*19377.51;return x-Math.floor(x);};
    for(let i=0;i<38;i++){
      const heading=(sample(i*4)-.5)*.8;
      const x=38+sample(i*4+1)*101,y=35+sample(i*4+2)*113,l=6+sample(i*4+3)*23;
      ctx.strokeStyle=i%4?'rgba(85,77,65,.14)':'rgba(217,215,196,.24)';
      ctx.lineWidth=i%4?1.1:1.55;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(heading)*l,y+Math.sin(heading)*l);ctx.stroke();
    }
  }else if(glow){
    const cxy=64, tint=key==='screen-bounce'?'151, 210, 192':'255, 190, 113';
    const opacity=key==='bench-lamp-glow'?.19:key==='screen-bounce'?.15:.34;
    const gradient=ctx.createRadialGradient(cxy,cxy,0,cxy,cxy,cxy);
    gradient.addColorStop(0,'rgba('+tint+','+opacity+')');
    gradient.addColorStop(.4,'rgba('+tint+','+opacity*.67+')');
    gradient.addColorStop(.76,'rgba('+tint+','+opacity*.16+')');
    gradient.addColorStop(1,'rgba('+tint+',0)');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  }else if(fan){
    const gradient=ctx.createRadialGradient(64,64,12,64,64,61);
    gradient.addColorStop(0,'rgba(189,209,196,0)');
    gradient.addColorStop(.57,'rgba(166,198,181,.24)');
    gradient.addColorStop(.73,'rgba(166,198,181,.30)');
    gradient.addColorStop(1,'rgba(166,198,181,0)');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
    ctx.strokeStyle='rgba(215,228,208,.29)';ctx.lineWidth=2;
    for(const angle of [0,.62,1.24,1.86,2.48,3.10,3.72,4.34,4.96,5.58]){
      ctx.beginPath();ctx.arc(64,64,54,angle,angle+.38);ctx.stroke();
    }
  }else if(key==='keyboard-top'){
    ctx.fillStyle='#212727';ctx.fillRect(0,0,c.width,c.height);
    for(let row=0;row<5;row++)for(let col=0;col<15;col++){
      if(row===4&&col>=4&&col<=9&&col!==4)continue;
      const x=5+col*12.1,y=5+row*14,w=row===4&&col===4?71:10;
      ctx.fillStyle=row===0?'#697370':'#505956';
      ctx.fillRect(x,y,w,11);
      ctx.fillStyle='#b9c3be';
      ctx.fillRect(x+2,y+2,2,2);
    }
  }else if(key==='case-io'){
    ctx.strokeStyle='#c9ccc0';ctx.lineWidth=2;
    for(const x of [22,68]){
      ctx.beginPath();ctx.moveTo(x,48);ctx.lineTo(x,27);ctx.lineTo(x-7,35);ctx.moveTo(x,27);ctx.lineTo(x+7,35);ctx.stroke();
    }
    ctx.beginPath();ctx.arc(149,42,10,.4,5.88);ctx.moveTo(149,25);ctx.lineTo(149,41);ctx.stroke();
  }else if(key==='gpu-edge'||key==='psu-sticker'){
    ctx.fillStyle=key==='gpu-edge'?'#272c30':'#3e4444';
    ctx.fillRect(0,0,c.width,c.height);
    ctx.strokeStyle='#6b7570';ctx.lineWidth=1;ctx.strokeRect(4,4,c.width-8,c.height-8);
    textLine(ctx,key==='gpu-edge'?'GRAPHICS  /  PCIe':'ATX  /  POWER SUPPLY',10,32,14);
    if(key==='psu-sticker'){
      textLine(ctx,'100–240V  |  50–60Hz',10,51,10);
      for(let i=0;i<30;i++)if(i%3!==1)ctx.fillRect(102+i*2,53,1,13);
    }
  }else if(key==='bench-edge'){
    let x=0;
    for(let i=0;i<23;i++){
      x=(29*i+17)%185;
      ctx.strokeStyle=i%4?'rgba(75,53,31,.27)':'rgba(224,195,142,.37)';
      ctx.lineWidth=i%5?1:2.2;
      ctx.beginPath();ctx.moveTo(x,15+i%52);ctx.lineTo(x+4+i%14,13+i%54);ctx.stroke();
    }
  }else if(key==='home-console'){
    ctx.fillStyle='#192628';ctx.fillRect(0,0,384,192);
    ctx.fillStyle='#2d403d';ctx.fillRect(0,0,384,29);
    ctx.font='600 15px monospace';ctx.fillStyle='#d3e6dc';ctx.fillText('RACKROOM / HOME',14,20);
    ctx.fillStyle='#8cd3a2';ctx.beginPath();ctx.arc(352,14,4,0,Math.PI*2);ctx.fill();
    ctx.fillText('ДОБЫЧА АКТИВНА',15,60);
    ctx.font='12px monospace';ctx.fillStyle='#9eb8b2';ctx.fillText('GPU: под нагрузкой',15,86);ctx.fillText('Электричество: учёт включён',15,105);
    ctx.strokeStyle='#39544c';ctx.lineWidth=1;
    for(let row=0;row<3;row++){ctx.beginPath();ctx.moveTo(15,124+row*23);ctx.lineTo(369,124+row*23);ctx.stroke();}
    ctx.strokeStyle='#8bd2a0';ctx.lineWidth=2;ctx.beginPath();
    for(const [i,y] of [167,155,158,143,146,153,131,136,135,125,133,126].entries())i===0?ctx.moveTo(15,y):ctx.lineTo(15+i*32,y);
    ctx.stroke();
  }else if(screen){
    ctx.fillStyle='#182328';ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle='#233d44';ctx.fillRect(0,0,c.width,39);
    ctx.font='600 25px system-ui';ctx.fillStyle='#d3e6dc';ctx.fillText('Rackroom',15,27);
    for(const [i,text] of ['Локальная консоль','Журнал оборудования','Питание / охлаждение'].entries()){
      ctx.fillStyle=i>0?'#9ebcb5':'#e0c58f';ctx.font=(i>0?'17px':'bold 19px')+' monospace';ctx.fillText(text,15,70+i*40);
    }
    ctx.strokeStyle='#587477';ctx.beginPath();ctx.moveTo(15,86);ctx.lineTo(369,86);ctx.stroke();
  }else{
    const [main,sub]=plates[key]??['Rackroom','ОБОРУДОВАНИЕ'];
    ctx.fillStyle='#252b2a';ctx.fillRect(0,0,c.width,c.height);
    ctx.strokeStyle='#858b7c';ctx.lineWidth=2;ctx.strokeRect(4,4,c.width-8,c.height-8);
    ctx.fillStyle='#c7c7b1';ctx.font='bold 30px monospace';ctx.fillText(main,10,37,c.width-20);
    ctx.font='15px monospace';ctx.fillStyle='#a5afa4';ctx.fillText(sub,10,63,c.width-20);
  }
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  const mat=new THREE.MeshBasicMaterial({map,color:0xffffff,toneMapped:!screen&&!glow,transparent:alpha,depthWrite:!alpha,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  mat.name='Rackroom decal: '+key;saved.set(key,mat);
  return mat;
}

const atlasSize=1024;
const origins={
  'hw-rail':[8,8],'hw-48p':[70,8],'hw-patch':[70,142],'hw-rear-io':[70,241],
  'hw-fan':[70,361],'hw-psu':[214,361],'hw-breaker':[358,361],
  'hw-cool-display':[544,361],'hw-ups-display':[752,361],
  'hw-compute-io':[70,522],'hw-pdu-io':[410,522],'hw-gen-control':[648,522],
  'hw-hydronic':[70,670],
};
let hardwareMaterial;

export function getHardwareDecalMaterial(){
  if(hardwareMaterial)return hardwareMaterial;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=atlasSize;
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.fillStyle='#303638';ctx.fillRect(0,0,atlasSize,atlasSize);
  for(const [name,[x,y]] of Object.entries(origins)){
    const [w,h]=hardwareAtlas[name];
    const tile=document.createElement('canvas');
    tile.width=w;tile.height=h;
    drawHardware(tile.getContext('2d'),w,h,name);
    ctx.drawImage(tile,x,y);
    ctx.drawImage(tile,0,0,w,1,x,y-4,w,4);
    ctx.drawImage(tile,0,h-1,w,1,x,y+h,w,4);
    ctx.drawImage(tile,0,0,1,h,x-4,y,4,h);
    ctx.drawImage(tile,w-1,0,1,h,x+w,y,4,h);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  hardwareMaterial=new THREE.MeshBasicMaterial({map,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  hardwareMaterial.name='Rackroom: equipment graphics';
  return hardwareMaterial;
}

export function hardwareDecalGeometry(entries){
  const vertices=new Float32Array(entries.length*12);
  const uv=new Float32Array(entries.length*8);
  const indices=new Uint16Array(entries.length*6);
  const v=new THREE.Vector3();
  const corners=[[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]];
  for(const [i,[name,matrix]] of entries.entries()){
    const [x,y]=origins[name], [w,h]=hardwareAtlas[name];
    for(const [j,[cx,cy]] of corners.entries()){
      v.set(cx,cy,0).applyMatrix4(matrix).toArray(vertices,i*12+j*3);
      uv[i*8+j*2]=(x+.5+(cx+.5)*(w-1))/atlasSize;
      uv[i*8+j*2+1]=1-(y+.5+(.5-cy)*(h-1))/atlasSize;
    }
    const start=i*4;
    indices.set([start,start+1,start+2,start+2,start+1,start+3],i*6);
  }
  const mesh=new THREE.BufferGeometry();
  mesh.setAttribute('position',new THREE.BufferAttribute(vertices,3));
  mesh.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  mesh.setIndex(new THREE.BufferAttribute(indices,1));
  return mesh;
}
