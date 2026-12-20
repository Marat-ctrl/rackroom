const frame=0x3d4743, steel=0x8c9393, black=0x242729, dark=0x191c1e, copper=0xad7954, board=0x35493d;

function axialFan(b,x,y,z,diameter,front=false){
  const turn=front?Math.PI/2:0;
  b.disk(black,x,y,z,diameter,.045,diameter,turn);
  b.disk(0x454a4a,x,y+(front?0:.025),z+(front?.026:0),diameter*.84,.03,diameter*.84,turn);
  if(b.rotor)b.rotor(0x182229,x,y+(front?0:.052),z+(front?.052:0),diameter*.85,diameter*.85,diameter*.85,front?0:-Math.PI/2);
  else for(let vane=0;vane<7;vane++){
    const angle=Math.PI*2*vane/7;
    const dx=Math.cos(angle)*diameter*.226, dy=Math.sin(angle)*diameter*.226;
    if(front)b.surface('plastic',dark,x+dx,y+dy,z+.046,diameter*.28,diameter*.079,.021,0,0,angle+.51);
    else b.surface('plastic',dark,x+dx,y+.048,z+dy,diameter*.28,.018,diameter*.09,0,-angle-.51,0);
  }
  b.disk(0x747b79,x,y+(front?0:.053),z+(front?.051:0),diameter*.23,.017,diameter*.23,turn);
}

function cradle(b,x,z){
  const y=.16;
  for(const zOff of [-.43,.43]){
    b.surface('powder',frame,x,y,z+zOff,1.42,.066,.059);
    b.surface('powder',frame,x,y+.83,z+zOff,1.42,.054,.051);
    for(const xOff of [-.66,.66]){
      b.surface('powder',frame,x+xOff,y+.42,z+zOff,.056,.89,.059);
      b.surface('rubber',black,x+xOff,y-.058,z+zOff,.12,.038,.12);
      b.disk(steel,x+xOff,y+.86,z+zOff,.038,.015,.038);
    }
  }
  for(const xOff of [-.66,.66])b.surface('powder',frame,x+xOff,y+.83,z,.052,.054,.88);
  b.surface('galvanized',0x969184,x,y+.065,z,1.29,.032,.87);
  for(const xOff of [-.589,.589]){
    b.surface('galvanized',0x686b66,x+xOff,y+.183,z,.041,.046,.823);
    for(const zOff of [-.339,0,.339])
      b.disk(0x999c93,x+xOff,y+.212,z+zOff,.024,.012,.024);
  }
  for(const dx of [-1,1]){
    const edge=x+dx*.657;
    b.tube?.('powder',0x4e5650,.036,edge,y+.12,z-.416,edge,y+.57,z+.401);
    b.surface('rubber',0x202524,edge,y+.37,z-.432,.073,.052,.063);
  }
}
function supply(b,x,z){
  const y=.37;
  b.skin('powder',0x3c4041,x,y,z,.49,.25,.58);
  b.surface('grille',black,x,y+.126,z,.40,.015,.48);
  b.surface('plastic',dark,x-.11,y,z+.305,.126,.112,.026);
  b.surface('plastic',0x513a30,x+.06,y-.018,z+.306,.046,.069,.021);
  b.surface('galvanized',steel,x+.195,y+.086,z+.306,.04,.027,.014);
  b.surface('rubber',0x171b1b,x-.11,y,z+.321,.082,.070,.013);
  b.surface('plastic',0x6a483e,x+.06,y-.018,z+.320,.027,.044,.010);
  b.surface('powder',0xc6c2b1,x+.112,y+.062,z+.317,.105,.034,.008);
}
function openGpu(b,rig,x,z,led){
  cradle(b,x,z);
  supply(b,x+.37,z-.105);
  const efficient=rig.kind==='gpu-efficient';
  const baseY=.27, coolerY=.936;
  b.surface('plastic',board,x-.19,baseY,z,.64,.029,.55);
  b.surface('galvanized',steel,x-.25,baseY+.064,z-.04,.25,.088,.23);
  b.surface('plastic',black,x-.11,baseY+.031,z+.11,.34,.023,.052);
  for(let i=0;i<6;i++)b.surface('galvanized',0x777e81,x-.34+i*.033,baseY+.106,z-.04,.012,.030,.225);
  b.surface('powder',frame,x,coolerY-.035,z,.999,.101,.57);
  b.surface('plastic',board,x,coolerY-.087,z,.97,.021,.54);
  b.skin('powder',efficient?0x363e41:0x4d5050,x,coolerY+.042,z,1.035,.051,.568);
  b.surface('galvanized',steel,x-.511,coolerY-.02,z,.045,.147,.55);
  b.surface('galvanized',copper,x,coolerY-.042,z+.291,.875,.026,.015);
  for(let i=0;i<16;i++)b.surface('galvanized',efficient?0x666d6e:0x999995,x-.43+i*.057,coolerY-.019,z+.30,.009,.073,.023);
  for(const sign of [-1,1]){
    b.surface('plastic',0x292c2b,x,coolerY+.067,z+sign*.254,.914,.016,.028);
    b.surface('galvanized',efficient?0x687777:0x727776,x+sign*.461,coolerY+.081,z,.059,.013,.463);
  }
  b.surface('plastic',dark,x+.404,coolerY-.074,z+.275,.144,.045,.045);
  const fanX=efficient?[-.343,0,.343]:[-.225,.225];
  for(const dx of fanX)axialFan(b,x+dx,coolerY+.076,z,efficient?.298:.395);
  for(const dx of [-.565,-.53,.52]){
    b.led(led,x+dx,coolerY+.04,z+.286,.027,.015,.010);
    b.surface('galvanized',steel,x+dx,coolerY+.076,z-.255,.019,.009,.019);
  }
  for(const [dx,dz] of [[-.35,-.21],[-.24,-.21],[-.13,-.21]]) {
    b.surface('plastic',0x2b3433,x+dx,baseY+.139,z+dz,.038,.020,.068);
    b.surface('galvanized',0x9aa9a2,x+dx,baseY+.153,z+dz,.025,.007,.041);
  }
  b.surface('powder',0x5b625e,x-.566,.760,z+.29,.035,.245,.031);
  b.surface('galvanized',0x92755d,x+.41,.688,z+.403,.121,.023,.049);
  const bends=[[.43,.51,.07],[.47,.60,.23],[.48,.748,.278],[.398,.849,.29]];
  for(let i=1;i<bends.length;i++){
    const a=bends[i-1], c=bends[i];
    for(const delta of [-.034,-.012,.011,.033])b.tube('rubber',i===1?0x433330:0x282728,.012,
      x+a[0]+delta,a[1],z+a[2],x+c[0]+delta,c[1],z+c[2]);
  }
}
function asic(b,x,z,led){
  const mid=.54,w=1.36,d=.94,h=.69;
  b.contact?.(x,z,1.72,1.3);
  b.skin('galvanized',0x858985,x,mid,z,w,h,d);
  for(const side of [-1,1]){
    for(let i=0;i<10;i++)b.surface('galvanized',0x989d99,x+side*.685,mid-.29+i*.062,z,.035,.019,.9);
    b.surface('powder',frame,x+side*.575,.153,z,.17,.073,.7);
  }
  b.surface('powder',frame,x,mid,z+.484,1.35,.67,.085);
  for(const dx of [-.326,.326]){
    axialFan(b,x+dx,mid,z+.522,.52,true);
    for(const sx of [-.225,.225])for(const yy of [-.23,.23])
      b.disk(steel,x+dx+sx,mid+yy,z+.574,.038,.023,.038,Math.PI/2);
  }
  b.surface('galvanized',0xa0a5a0,x+.177,.946,z-.063,.87,.124,.77);
  b.surface('grille',black,x+.177,1.01,z-.052,.78,.014,.63);
  b.surface('powder',0x57595b,x-.435,.94,z+.208,.37,.11,.39);
  b.surface('plastic',black,x-.499,.946,z+.442,.091,.045,.023);
  b.led(led,x-.371,.953,z+.457,.031,.023,.014);
  b.decal?.('asic',x-.435,.96,z+.408,.108,.045);
  b.surface('powder',0x495252,x,mid,z-.484,1.30,.64,.053);
  for(const sign of [-1,1]){
    b.surface('grille',0x323839,x+sign*.322,mid,z-.521,.565,.530,.025);
    b.surface('galvanized',steel,x+sign*.625,mid,z-.535,.024,.565,.019);
  }
  b.surface('galvanized',0x7c8682,x,mid,z-.539,.057,.568,.021);
  for(const xOff of [-.082,-.050,.042])
    b.surface('galvanized',steel,x+xOff,mid+.32,z+.511,.018,.02,.028);
}
function floorServer(b,x,z,led,inference){
  const trim=inference?0x53a89a:0x648ecc;
  b.contact?.(x,z,1.58,1.18);
  for(const side of [-1,1]){
    b.surface('rubber',black,x+side*.54,.045,z,.14,.09,.92);
    b.surface('galvanized',steel,x+side*.69,.52,z,.034,.88,1.01);
    b.surface('grille',black,x+side*.71,.52,z-.16,.012,.55,.53);
  }
  b.surface('powder',frame,x,.515,z,1.36,.87,1);
  b.surface('powder',black,x,.96,z,1.41,.038,1.02);
  b.surface('grille',dark,x,.984,z-.09,1.1,.01,.58);
  for(let i=-1;i<=1;i++)axialFan(b,x+i*.403,.68,z+.494,.372,true);
  const bays=inference?4:6;
  for(let i=0;i<bays;i++){
    const dx=x+1.2*((i+.5)/bays-.5);
    b.surface('grille',dark,dx,.307,z+.516,1.2/bays-.014,.277,.038);
    b.surface('powder',steel,dx,.22,z+.544,1.2/bays-.059,.034,.017);
    b.led(led,dx,.4,z+.538,.038,.017,.009);
  }
  for(const side of [-1,1])b.surface('powder',trim,x+side*.655,.51,z+.52,.054,.799,.048);
}

export function addGarageRig(b,rig,x,z,view,statusColor){
  if(rig.visualKind)rig={...rig,kind:rig.visualKind};
  const led=statusColor(rig,view);
  if(rig.kind==='asic')asic(b,x,z,led);
  else if(rig.kind==='gpu-server'||rig.kind==='gpu-inference')floorServer(b,x,z,led,rig.kind==='gpu-inference');
  else{
    b.contact?.(x,z,1.90,1.28);
    openGpu(b,rig,x,z,led);
  }
  if(view!=='normal')b.led(led,x,.112,z+.65,.96,.027,.055);
}
