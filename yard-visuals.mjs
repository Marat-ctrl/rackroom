import {rigs as gear} from './sim.mjs';
import {rackUnits} from './infra.mjs';

const graphite=0x26373e, iron=0x3e4e53, steel=0x819293, dark=0x16252c;
const amber=0xeab45f, coolant=0x80bccc, network=0x9daac7, battery=0x9c9b73;
const unitColors={rack:steel,feed:amber,cool:coolant,ups:battery,net:network};
const cases={'gpu-used':0x5a686e,'gpu-efficient':0x668174,'gpu-server':0x899493,'gpu-compact':0x626e71,'gpu-inference':0x778783,asic:0xa2a39b};
const unitHeight={rack:2.2,feed:1.75,cool:1.57,ups:1.2,net:1.36};

function rotatedPoint(x,z,rotation){
  switch((rotation??0)&3){
    case 1:return [z,-x];
    case 2:return [-x,-z];
    case 3:return [-z,x];
    default:return [x,z];
  }
}

function localParts(b,unit,x,z){
  const turn=(unit.rotation??0)&3;
  const place=(fn,color,dx,y,dz,w,h,d,rx=0,ry=0,rz=0)=>{
    const [px,pz]=rotatedPoint(dx,dz,turn);
    fn(color,x+px,y,z+pz,w,h,d,rx,ry+turn*Math.PI/2,rz);
  };
  return {
    box:(...fields)=>place(b.box,...fields),
    led:(enc,...fields)=>place(b.led,unit.display==='off'?0x343b37:enc,...fields),
    surface:(kind,...fields)=>place(b.surface?b.surface.bind(b,kind):b.box,...fields),
    skin:(kind,...fields)=>place(b.skin?b.skin.bind(b,kind):b.surface?b.surface.bind(b,kind):b.box,...fields),
    decal:(name,dx,y,dz,w,h,yaw=0)=>{const [px,pz]=rotatedPoint(dx,dz,turn);b.decal?.(name,x+px,y,z+pz,w,h,0,yaw+turn*Math.PI/2);},
    tube:(kind,color,width,ax,ay,az,bx,by,bz)=>{
      const [x0,z0]=rotatedPoint(ax,az,turn),[x1,z1]=rotatedPoint(bx,bz,turn);
      b.tube?.(kind,color,width,x+x0,ay,z+z0,x+x1,by,z+z1);
    }
  };
}

function hingedParts(p,x,z,angle){
  const c=Math.cos(angle), s=Math.sin(angle);
  const place=(fn,color,dx,y,dz,w,h,d,rx=0,ry=0,rz=0)=>{
    fn(color,x+c*dx+s*dz,y,z-s*dx+c*dz,w,h,d,rx,ry+angle,rz);
  };
  return {
    box:(...fields)=>place(p.box,...fields),
    surface:(kind,...fields)=>place(p.surface.bind(p,kind),...fields),
  };
}

function fan(p,x,y,z,diameter,direction=1){
  const yaw=direction<0?Math.PI:0;
  p.surface('powder',graphite,x,y,z,diameter,diameter,.045,0,yaw);
  const radius=diameter*.5;
  for(let section=0;section<12;section++){
    const angle=Math.PI*2*section/12, offset=radius*.86;
    p.box(dark,x+Math.cos(angle)*offset,y+Math.sin(angle)*offset,z+.026*direction,diameter*.235,diameter*.104,.018,0,yaw,angle+Math.PI/2);
  }
  for(let i=0;i<7;i++){
    const angle=Math.PI*2*i/7;
    p.surface('plastic',steel,x+Math.cos(angle)*diameter*.23,y+Math.sin(angle)*diameter*.23,z+.031*direction,diameter*.41,diameter*.10,.025,0,yaw,angle+.47);
  }
  p.surface('plastic',graphite,x,y,z+.055*direction,diameter*.21,diameter*.21,.02,0,yaw,Math.PI/4);
  for(const dx of [-.42,.42])for(const dy of [-.42,.42]){
    p.box(steel,x+dx*diameter,y+dy*diameter,z+.046*direction,diameter*.073,diameter*.073,.018,0,yaw);
  }
}

function vents(p,x,y,z,w,h,rows,direction=1){
  p.surface('grille',dark,x,y,z,w,h,.018);
  const pitch=h/(rows+1);
  for(let i=1;i<=rows;i++){
    p.surface('powder',iron,x,y-h/2+i*pitch,z+.015*direction,w*.95,pitch*.20,.042,.20*direction);
  }
}

function screws(p,x,y,z,w,h){
  for(const dx of [-.5,.5])for(const dy of [-.5,.5]){
    p.surface('galvanized',steel,x+dx*w,y+dy*h,z,.024,.024,.015,0,0,Math.PI/4);
  }
}

function pull(p,x,y,z,w,h=.13,d=.034){
  p.surface('rubber',dark,x,y,z,w*.94,h,.029);
  p.surface('galvanized',steel,x,y+h*.24,z+.035,w*.67,.023,d);
  p.surface('galvanized',steel,x,y-h*.24,z+.035,w*.67,.023,d);
  for(const edge of [-1,1])p.surface('galvanized',steel,x+edge*w*.36,y,z+.035,.027,h*.58,d);
}

function screen(p,x,y,z,w,h){
  p.surface('plastic',graphite,x,y,z,w,h,.050);
  p.surface('glass',0x71948e,x-.035,y+.018,z+.034,w*.66,h*.56,.017);
  p.led(0xbde2da,x-.048,y+.029,z+.047,w*.55,.018,.012);
  p.led(0x74a8aa,x-.066,y-.012,z+.046,w*.31,.012,.012);
  p.led(0x9aca9d,x+w*.35,y+h*.17,z+.035,.027,.026,.015);
  p.surface('rubber',iron,x+w*.35,y-h*.15,z+.035,.054,.044,.020);
}

function equipmentBase(p,w,h,d,color){
  p.surface('rubber',dark,0,.151,0,w+.08,.098,d+.07);
  p.surface('powder',color,0,.20+h/2,0,w,h,d);
  p.surface('galvanized',steel,0,.20+h,0,w+.022,.058,d+.025);
  for(const dx of [-1,1]){
    p.surface('powder',graphite,dx*(w*.484),.20+h/2,d*.501,.042,h,.063);
    p.surface('powder',iron,dx*(w*.459),.20+h/2,-d*.506,.033,h,.035);
  }
}

export function mountedHeight(rig){
  return 1.79*(rig.visualU??gear[rig.kind]?.u??4)/rackUnits;
}

function fanCassette(p,x,y,z,diameter,dir=1,psu=false){
  const yaw=dir<0?Math.PI:0;
  p.surface('galvanized',steel,x,y,z,diameter,diameter*.92,.038);
  p.decal(psu?'hw-psu':'hw-fan',x,y,z+.022*dir,diameter*.93,diameter*.84,yaw);
  p.surface('plastic',psu?0x9e6643:0x92907b,x+diameter*.34,y-diameter*.33,z+.028*dir,diameter*.12,diameter*.09,.016);
}

function gpuServer(p,y,h,face,rear,led){
  p.surface('powder',graphite,0,y,face+.012,.764,h*.97,.045);
  p.surface('grille',dark,0,y+h*.236,face+.043,.738,h*.447,.021);
  for(let i=1;i<6;i++)p.surface('galvanized',steel,-.37+i*.123,y+h*.236,face+.065,.011,h*.418,.026);
  for (const sign of [-1,1]){
    p.surface('galvanized',steel,sign*.339,y+h*.465,face+.052,.055,.022,.035);
  }
  for(let i=0;i<5;i++){
    fanCassette(p,-.292+i*.146,y-h*.081,face+.048,.138);
    fanCassette(p,-.292+i*.146,y+h*.337,rear-.025,.137,-1);
  }
  p.surface('powder',iron,-.101,y-h*.346,face+.049,.543,h*.218,.039);
  for(let i=0;i<15;i++){
    const x=-.352+i*.0358;
    p.surface('plastic',0x171e21,x,y-h*.350,face+.074,.031,h*.182,.016);
    p.box(0x68706b,x,y-h*.378,face+.087,.025,.039,.013);
    p.led(i%5===1?led:0x81907a,x,y-h*.282,face+.085,.013,.012,.014);
  }
  p.surface('galvanized',steel,.278,y-h*.344,face+.061,.164,h*.211,.047);
  p.decal('hw-rear-io',.278,y-h*.343,face+.088,.146,h*.169);
  p.decal('server',.265,y+h*.425,face+.058,.156,h*.105);
  p.surface('galvanized',steel,0,y,rear-.015,.752,h*.944,.034);
  for(const band of [-1,1]){
    for(let i=0;i<4;i++){
      const x=-.281+i*.185;
      if(band===1&&i>1){
        p.surface('powder',iron,x,y+h*.10,rear-.041,.161,.114,.035);
        p.surface('grille',dark,x,y+h*.10,rear-.062,.138,.093,.017);
      }else{
        fanCassette(p,x,y+h*(band===1?.101:-.343),rear-.042,.171,-1,true);
      }
    }
  }
  p.surface('galvanized',steel,0,y-h*.121,rear-.043,.741,.143,.031);
  p.decal('hw-rear-io',0,y-h*.121,rear-.063,.722,.126,Math.PI);
  for(const x of [.080,.264]){
    p.surface('rubber',dark,x,y+h*.102,rear-.075,.073,.061,.018);
    p.surface('plastic',0x484b46,x,y+h*.101,rear-.086,.046,.039,.013);
    p.led(0x9ab886,x+.050,y+h*.124,rear-.073,.014,.013,.010);
  }
}

function asicDetail(p,y,h,face,rear,depth,led){
  const width=.54, x=-.092;
  p.surface('galvanized',0x9ea5a4,x,y,face-depth*.50,width,h*.86,depth*.96);
  for(let i=0;i<11;i++){
    p.surface('galvanized',steel,x-.247+i*.0495,y+h*.453,.037,.020,.023,depth*.865);
  }
  for(const side of [-1,1])for(let i=0;i<3;i++){
    p.surface('galvanized',0x717e7b,x+side*.274,y-h*.33+i*h*.322,face-depth/2,.016,.018,depth*.93);
  }
  p.surface('galvanized',0xaab4ae,.293,y+h*.034,face-depth/2,.157,h*.824,depth*.85);
  p.surface('grille',dark,.295,y+h*.024,rear+.049,.107,h*.584,.017);
  p.surface('powder',graphite,.288,y+h*.056,rear+.034,.095,.073,.023);
  p.decal('hw-psu',.286,y+h*.054,rear+.017,.083,.061,Math.PI);
  const c=Math.min(.219,h*.84);
  for(const x of [-.22,.043]){
    fanCassette(p,x,y-h*.042,face+.022,c);
    fanCassette(p,x,y-h*.042,rear-.020,c,-1);
  }
  p.surface('plastic',graphite,.286,y+h*.263,face-.024,.177,h*.306,.105);
  p.surface('galvanized',steel,.278,y+h*.257,face+.033,.131,h*.23,.018);
  p.surface('plastic',dark,.257,y+h*.251,face+.048,.067,h*.161,.015);
  p.led(led,.315,y+h*.271,face+.054,.021,.015,.013);
  p.led(0xd0a664,.315,y+h*.211,face+.053,.018,.014,.013);
  p.decal('asic',.291,y-h*.181,face+.022,.097,.038);
  p.surface('powder',graphite,0,y-h*.463,face-depth/2,.81,.037,depth*.97);
}

function compactGPU(p,y,h,face,rear,led){
  p.skin('powder',0x444c4e,0,y,face+.012,.759,h*.96,.046);
  p.surface('grille',dark,-.047,y,face+.042,.620,h*.72,.023);
  const c=Math.min(.119,h*.86);
  for(let i=0;i<5;i++){
    fanCassette(p,-.263+i*.110,y,face+.052,c);
  }
  p.surface('galvanized',0x7d8b8b,.289,y,face+.056,.142,h*.82,.042);
  p.led(led,.304,y+h*.17,face+.084,.027,h*.14,.015);
  p.surface('plastic',dark,.272,y-h*.13,face+.085,.054,h*.20,.017);
  p.surface('galvanized',0x8e9897,0,y,rear-.025,.757,h*.93,.038);
  p.decal('hw-compute-io',0,y,rear-.048,.734,h*.79,Math.PI);
}
function inferenceGPU(p,y,h,face,rear,led){
  p.skin('powder',0x36464a,0,y,face+.014,.772,h*.96,.054);
  p.surface('powder',0x5b7772,0,y+h*.31,face+.058,.727,h*.218,.035);
  p.decal('inference',-.173,y+h*.31,face+.081,.259,h*.18);
  p.surface('grille',dark,0,y-h*.13,face+.052,.735,h*.52,.032);
  const c=Math.min(.128,h*.45);
  for(const x of [-.287,-.138,.014,.166,.296]){
    fanCassette(p,x,y-h*.075,face+.077,c);
  }
  p.led(led,.253,y+h*.308,face+.083,.055,h*.125,.013);
  p.surface('galvanized',0x8c9997,0,y,rear-.031,.775,h*.92,.038);
  p.decal('hw-compute-io',-.048,y-h*.14,rear-.054,.637,h*.53,Math.PI);
  if(h>.20)for(const x of [-.243,.246])fanCassette(p,x,y+h*.28,rear-.053,Math.min(.141,h*.32),-1,true);
}

function mountedRig(p,rig,view,modeColor){
  if(rig.visualKind)rig={...rig,kind:rig.visualKind};
  const beginsAt=Number.isInteger(rig.u)?rig.u:0;
  const depth=rig.kind==='gpu-used'?.72:rig.kind==='gpu-compact'?.65:.90;
  const height=Math.max(.04,mountedHeight(rig)-.013);
  const y=.23+beginsAt*1.79/rackUnits+height/2;
  const led=modeColor(rig,view), isServer=rig.kind==='gpu-server', isMiner=rig.kind==='asic';
  const face=.482;
  const rear=face-depth;
  if(rig.kind==='workshop-nas'){
    p.skin('powder',0x444c4e,0,y,.04,.84,height,.90);
    const count=Math.max(2,Math.min(12,rig.driveCount??4)), rowCount=count>6?2:1, columns=Math.ceil(count/rowCount);
    const width=.72/columns, h=height*.69/rowCount;
    for(let i=0;i<count;i++){
      const x=-.36+width*(i%columns+.5), row=Math.floor(i/columns), yy=y+(.5*(rowCount-1)-row)*h;
      p.surface('galvanized',0x657876,x,yy,face+.028,width-.009,h-.017,.045);
      p.surface('grille',0x232e31,x,yy,face+.053,width*.61,h*.75,.013);
      p.led(i%3===0?0xc1b67b:led,x+width*.29,yy-h*.27,face+.063,.012,.014,.013);
    }
    p.decal('hw-compute-io',-.04,y,rear-.056,.61,Math.max(.05,height*.41),Math.PI);
    p.surface('grille',0x242e31,.28,y,rear-.038,.17,height*.62,.018);
    return;
  }
  if(!isMiner)p.skin(isServer?'galvanized':'powder',cases[rig.kind]??graphite,0,y,face-depth/2,.83,height,depth);
  if(!isMiner)p.surface('galvanized',steel,0,y+height/2-.012,.15,.80,.018,depth*.62);
  for(const side of [-1,1]){
    p.surface('powder',iron,side*.406,y,.499,.077,height*.91,.06);
    p.box(steel,side*.436,y+height*.31,.534,.019,.019,.013);
    p.box(steel,side*.436,y-height*.31,.534,.019,.019,.013);
    if(isServer)pull(p,side*.391,y,.524,.071,height*.50,.023);
  }
  if(isMiner){
    asicDetail(p,y,height,face,rear,depth,led);
  } else if(rig.kind==='gpu-compact'){
    compactGPU(p,y,height,face,rear,led);
  } else if(rig.kind==='gpu-inference'){
    inferenceGPU(p,y,height,face,rear,led);
  } else if(isServer){
    gpuServer(p,y,height,face,rear,led);
  } else {
    vents(p,-.078,y,face+.017,.563,height*.82,rig.kind==='gpu-used'?3:6);
    p.surface('powder',rig.kind==='gpu-used'?0x99928a:0x516965,.282,y,.514,.14,height*.77,.041);
    p.surface('plastic',dark,.28,y-.028,.540,.068,.064,.019);
    p.led(led,.287,y+.052,.551,.045,.026,.014);
    const used=rig.kind==='gpu-used';
    vents(p,used?-.151:.172,y,rear-.016,used?.405:.382,height*.77,used?4:6,-1);
    p.surface('galvanized',0x748681,used?.211:-.209,y,rear-.029,.308,height*.64,.034);
    p.decal('hw-compute-io',used?.211:-.209,y,rear-.051,.286,height*.55,Math.PI);
  }
  p.led(led,.356,y,.524,.022,.042,.017);
}

function rack(p,unit,rigs,view,modeColor,reserved){
  p.surface('powder',graphite,0,.151,0,1.119,.10,1.191);
  p.skin('powder',graphite,0,2.13,0,1.119,.10,1.191);
  for(const x of [-.52,.52]){
    p.surface('powder',iron,x,1.13,0,.057,1.88,1.06);
    p.surface('powder',graphite,x*1.066,1.13,0,.026,1.77,1.00);
    p.surface('rubber',dark,x*1.10,1.18,.297,.017,.242,.085);
    p.surface('galvanized',steel,x*1.11,1.26,.297,.018,.060,.044);
    for(const z of [-.54,.54]){
      p.surface('powder',iron,x,1.14,z,.083,1.98,.077);
      p.surface('rubber',dark,x,.094,z,.106,.041,.087);
      p.surface('galvanized',steel,x,.126,z,.076,.034,.063);
    }
  }
  for(const x of [-.444,.444]){
    p.surface('galvanized',steel,x,1.13,.492,.043,1.796,.047);
    p.surface('powder',iron,x*.953,1.13,-.41,.054,1.79,.043);
    p.decal('hw-rail',x,1.126,.520,.039,1.783);
  }
  // Removable side access panels, inset latch and upper cable entry brushes.
  for(const side of [-1,1]){
    for(const level of [.672,1.58]){
      p.surface('powder',0x354046,side*.57,level,0,.009,.883,.967);
      p.surface('rubber',dark,side*.578,level+.306,0,.01,.073,.152);
      p.surface('brushed',steel,side*.585,level+.318,0,.009,.023,.121);
      for(const row of [-1,0,1])p.surface('grille',dark,side*.577,level-.313+row*.046,0,.007,.031,.74);
    }
    p.surface('rubber',dark,side*.458,2.185,-.19,.107,.016,.54);
    for(const offset of [-.031,.031])p.surface('powder',iron,side*.458+offset,2.197,-.19,.038,.012,.512);
  }
  const rearHinge=hingedParts(p,.477,-.609,unit.rearRightClosed?0:-Math.PI*.78);
  const rearLeft=hingedParts(p,-.477,-.609,unit.rearOpen?Math.PI*.78:0);
  for(const [leaf,sign] of [[rearLeft,1],[rearHinge,-1]]){
    const x=sign*.233;
    for(const rail of [-.224,.224])leaf.surface('powder',graphite,x+rail,1.13,0,.032,1.88,.044);
    leaf.surface('grille',iron,x,1.13,-.015,.425,1.745,.022);
    for(const y of [.329,1.939])leaf.surface('powder',iron,x,y,-.040,.447,.075,.026);
    leaf.surface('plastic',dark,x+sign*.199,1.104,-.041,.048,.253,.023);
    leaf.surface('galvanized',0x858d88,x+sign*.198,1.061,-.057,.029,.127,.016);
    for(const y of [.368,1.900])
      leaf.surface('powder',iron,x-sign*.173,y,.027,.089,.054,.021);
  }
  for(const x of [-.468,.468])for(const y of [.405,1.85]){
    p.surface('galvanized',steel,x,y,-.613,.067,.095,.044);
  }
  p.surface('powder',graphite,.343,1.14,-.484,.17,1.79,.119);
  p.surface('galvanized',steel,.343,1.14,-.549,.122,1.68,.026);
  for(let i=0;i<12;i++){
    const y=.46+i*.112;
    p.surface('rubber',dark,.342,y,-.566,.076,.056,.028);
    for(const x of [.323,.360])p.surface('galvanized',steel,x,y,-.580,.012,.020,.013);
  }
  p.led(0xa6c89a,.34,1.92,-.579,.034,.054,.015);
  p.surface('powder',iron,-.338,1.127,-.525,.104,1.655,.062);
  for(const y of [.546,.882,1.218,1.554,1.818])
    p.surface('rubber',0x565e57,-.338,y,-.568,.098,.030,.021);
  p.surface('powder',graphite,0,2.02,.52,.79,.07,.07);
  p.led(reserved?0x73c1d9:iron,-.30,2.02,.56,.11,.025,.02);
  p.decal?.('rack',.27,2.02,.557,.12,.050);
  p.surface('grille',dark,0,2.187,-.065,.76,.023,.71);
  for(let i=0;i<7;i++)p.surface('powder',iron,0,2.203,-.289+i*.074,.71,.019,.022);
  p.box(0xc9c39d,.31,2.192,.423,.177,.016,.097);
  const door=hingedParts(p,.53,.588,unit.frontOpen===false?0:Math.PI*.73);
  door.surface('grille',0x3e4c4e,-.468,1.13,0,.83,1.71,.026);
  for(const x of [-.922,-.014])door.surface('powder',iron,x,1.13,0,.064,1.866,.056);
  for(const y of [.22,2.047])door.surface('powder',iron,-.468,y,0,.876,.068,.058);
  for(const y of [.42,1.86]){
    p.surface('galvanized',steel,.559,y,.582,.080,.13,.087);
    door.surface('galvanized',steel,-.064,y,.02,.092,.084,.026);
  }
  pull(door,-.86,1.18,.022,.082,.231,.028);
  for(const mounted of rigs) mountedRig(p,mounted,view,modeColor);
  if(['heat','thermal','load','usage','mode'].includes(view)){
    for(let i=0;i<rigs.length;i++){
      p.led(modeColor(rigs[i],view),-.39+i*.14,2.185,.477,.094,.026,.067);
    }
  }
}

function feed(p){
  equipmentBase(p,1.02,1.46,1.01,0x939794);
  p.skin('powder',0xa3a5a0,0,1.282,.517,.947,.641,.079);
  p.skin('powder',0x909590,0,.662,.517,.947,.569,.079);
  p.surface('powder',0x668a72,0,1.53,.572,.839,.052,.025);
  p.surface('rubber',graphite,-.09,1.343,.571,.493,.194,.053);
  screen(p,-.096,1.347,.614,.401,.160);
  p.surface('grille',dark,.282,1.333,.584,.132,.180,.032);
  p.led(0x9ec793,.281,1.389,.610,.037,.021,.014);
  pull(p,.392,.927,.573,.085,.234,.026);
  p.decal('feed',-.312,1.151,.573,.139,.058);
  p.surface('powder',graphite,-.047,.688,.582,.648,.434,.062);
  p.skin('plastic',0x536064,-.048,.713,.619,.572,.349,.052);
  p.decal('hw-breaker',-.048,.718,.650,.527,.311);
  p.surface('plastic',0x8e5147,.049,.696,.654,.078,.061,.025);
  p.surface('plastic',0x789373,.182,.696,.654,.077,.061,.025);
  pull(p,-.195,.634,.655,.14,.091,.022);
  p.surface('powder',0x7d817c,0,.329,.539,.886,.19,.034);
  vents(p,.0,.324,.569,.741,.094,5);
  for(const x of [-.40,.40])screws(p,x,.331,.567,.039,.08);
  p.surface('powder',0x808781,0,.968,-.529,.924,1.219,.053);
  p.surface('powder',0x969b94,0,1.459,-.56,.848,.129,.034);
  screws(p,0,.946,-.560,.823,1.07);
  p.surface('rubber',dark,0,.262,-.536,.502,.080,.067);
  p.surface('powder',graphite,0,.730,-.564,.580,.257,.056);
  p.decal('hw-pdu-io',0,.730,-.598,.546,.239,Math.PI);
  for(const [x,color] of [[-.16,0x354548],[.16,0x6d5246]]){
    p.surface('rubber',dark,x,.614,-.572,.083,.061,.048);
    p.tube?.('rubber',color,.032,x,.590,-.574,x,.340,-.578);
  }
}

function cool(p){
  equipmentBase(p,.84,1.34,1.04,0x465557);
  p.skin('powder',0x545e5d,0,1.274,.535,.761,.409,.084);
  p.surface('powder',graphite,.027,1.319,.583,.457,.217,.048);
  p.decal('hw-cool-display',.027,1.325,.610,.400,.185);
  p.led(0xa6c8b3,.166,1.278,.616,.025,.014,.013);
  p.surface('powder',graphite,0,.699,.543,.760,.728,.082);
  p.surface('grille',dark,0,.705,.596,.665,.663,.020);
  for(let i=0;i<13;i++){
    const y=.402+i*.047;
    p.surface('powder',iron,0,y,.622,.644,.023,.072,.44);
    if(i%3===0)p.surface('plastic',0x536b6e,-.283,y-.005,.657,.041,.013,.019);
  }
  for(const x of [-.360,.360]) p.surface('powder',0x718a8e,x,.760,.599,.037,.897,.037);
  p.surface('powder',graphite,0,.264,.571,.718,.125,.055);
  pull(p,.303,1.110,.593,.073,.129,.025);
  p.decal('cool',-.248,1.468,.589,.152,.055);
  p.surface('powder',graphite,0,.971,-.544,.728,.970,.055);
  for(const y of [.72,1.165]){
    fan(p,0,y,-.580,.412,-1);
    p.decal('hw-fan',0,y,-.644,.391,.388,Math.PI);
  }
  p.surface('powder',iron,0,.357,-.541,.724,.219,.045);
  for(const x of [-.24,.24]){
    p.surface('galvanized',steel,x,.292,-.574,.110,.088,.12);
    p.surface('plastic',x<0?0x628b99:0xacb9ae,x,.291,-.642,.065,.066,.049);
    p.surface('galvanized',0x8c9995,x,.239,-.672,.061,.039,.042);
    p.tube?.('galvanized',x<0?0x729ba5:0xb08e67,.051,x,.291,-.651,x,.205,-.706);
  }
  screws(p,0,.956,-.581,.636,.907);
}

function ups(p){
  equipmentBase(p,1.02,1.02,1.0,0x585d59);
  p.skin('powder',0x414747,0,.729,.520,.946,.933,.084);
  p.surface('powder',0x4c5a58,-.291,.753,.576,.299,.855,.072);
  p.surface('plastic',graphite,-.290,1.028,.621,.256,.218,.048);
  p.decal('hw-ups-display',-.291,1.035,.649,.213,.171);
  p.surface('rubber',graphite,-.426,.744,.617,.032,.729,.028);
  p.led(0x94caa1,-.425,.749,.640,.012,.691,.013);
  p.decal('ups',-.310,.827,.617,.169,.061);
  p.surface('powder',graphite,.147,.713,.569,.610,.802,.058);
  for(let i=0;i<4;i++){
    const y=.409+i*.201;
    p.skin('powder',i%2===0?0x565e5b:0x515956,.154,y,.613,.542,.174,.059);
    vents(p,.104,y,.651,.296,.104,4);
    pull(p,.322,y,.648,.142,.118,.020);
    p.led(0x91bb88,-.067,y+.032,.650,.020,.023,.017);
    p.box(0x8d998f,-.062,y-.034,.650,.030,.018,.016);
    p.surface('plastic',dark,.379,y+.045,.651,.073,.019,.016);
  }
  p.surface('powder',iron,0,.765,-.526,.897,.746,.052);
  vents(p,0,.585,-.560,.756,.361,12,-1);
  p.surface('powder',graphite,-.211,.991,-.561,.268,.124,.053);
  p.surface('powder',graphite,.143,.991,-.561,.268,.124,.053);
  screws(p,0,.743,-.560,.818,.648);
  p.decal('hw-pdu-io',-.211,.991,-.593,.243,.104,Math.PI);
  p.decal('hw-pdu-io',.143,.991,-.593,.243,.104,Math.PI);
}

function net(p){
  equipmentBase(p,1.01,1.11,1.0,0x4e5e68);
  p.surface('powder',graphite,0,.754,.527,.930,.948,.082);
  for(const x of [-.420,.420]){
    p.surface('galvanized',steel,x,.781,.583,.040,.791,.043);
    for(let i=0;i<6;i++)p.box(dark,x,.434+i*.119,.611,.020,.022,.021);
  }
  p.surface('powder',0x4d565a,0,1.078,.587,.795,.122,.066);
  p.decal('hw-patch',0,1.078,.624,.762,.111);
  p.surface('powder',0x526372,0,.853,.587,.795,.157,.066);
  p.decal('hw-48p',0,.853,.624,.762,.137);
  p.surface('powder',0x384d58,0,.632,.587,.795,.157,.066);
  p.decal('hw-48p',0,.632,.624,.762,.137);
  const cords=[[-.287,-.216,0x6ba497],[-.208,-.139,0xbda667],[-.116,-.081,0x7a9fb2],[.005,.047,0x9da591],[.142,.185,0x6a8e9b],[.232,.240,0xa29168]];
  for(const [a,b,color] of cords){
    for(const [x,y] of [[a,1.083],[b,.863]])p.surface('plastic',color,x,y,.649,.028,.034,.045);
    const cable=[[a,1.083,.663],[a*.94+b*.06,1.044,.728],[(a+b)/2,.978,.77],[a*.13+b*.87,.899,.719],[b,.863,.663]];
    for(let i=1;i<cable.length;i++)p.tube?.('rubber',color,.016,...cable[i-1],...cable[i]);
  }
  p.surface('powder',iron,0,.751,.622,.744,.043,.049);
  for(const x of [-.28,-.14,0,.14,.28])
    p.surface('plastic',0x707875,x,.751,.651,.048,.025,.018);
  p.decal('net',.286,1.223,.575,.165,.068);
  vents(p,0,.392,.588,.791,.144,5);
  p.surface('powder',graphite,0,.787,-.531,.891,.725,.060);
  for(const y of [.875,.642]){
    p.surface('galvanized',steel,0,y,-.568,.775,.152,.038);
    for(const x of [-.277,.277])fanCassette(p,x,y,-.587,.133,-1,true);
    for(let i=0;i<3;i++)fanCassette(p,-.113+i*.112,y,-.587,.100,-1);
  }
  screws(p,0,.785,-.566,.794,.624);
}

function highFeed(p){
  equipmentBase(p,1.08,1.75,1.06,0x899d93);
  p.skin('powder',0xa0aaa1,0,1.258,.552,.976,1.232,.119);
  p.surface('powder',0x486658,0,1.671,.626,.847,.085,.025);
  screen(p,-.184,1.435,.637,.369,.177);
  p.decal('aux-feed',.274,1.436,.638,.229,.095);
  p.surface('powder',graphite,0,1.012,.618,.775,.443,.068);
  for(const [sign,color] of [[-1,0x6a8f87],[1,0xa28762]]){
    const x=sign*.187;
    p.surface('galvanized',color,x,1.019,.666,.327,.313,.056);
    p.decal('hw-breaker',x,1.021,.701,.292,.286);
    p.led(0x9aca9d,x,.851,.693,.041,.018,.012);
  }
  pull(p,.402,.886,.644,.079,.236,.026);
  vents(p,0,.487,.643,.835,.226,9);
  p.surface('powder',0x4d6358,0,.969,-.554,.941,1.324,.080);
  for(const y of [.572,1.035]){
    p.surface('powder',graphite,0,y,-.619,.745,.312,.067);
    p.decal('hw-pdu-io',0,y,-.658,.702,.271,Math.PI);
  }
  p.surface('galvanized',0x8c9b8d,0,1.700,-.611,.754,.209,.057);
  vents(p,0,1.697,-.643,.666,.157,7,-1);
  screws(p,0,.971,-.601,.843,1.18);
}
function longUPS(p){
  equipmentBase(p,1.08,1.47,1.12,0x6d7060);
  p.skin('powder',0x515853,0,1.008,.581,.998,1.313,.113);
  screen(p,-.240,1.440,.653,.313,.177);
  p.decal('dual-ups',.200,1.448,.647,.238,.091);
  for(const [x,colour] of [[-.228,0x829e8c],[.225,0xb4a474]]){
    p.surface('powder',graphite,x,.946,.644,.386,.688,.046);
    for(let i=0;i<3;i++){
      const y=.731+i*.205;
      p.skin('powder',0x777e70,x,y,.678,.346,.166,.043);
      vents(p,x-.038,y,.706,.196,.099,4);
      pull(p,x+.106,y,.713,.077,.081,.013);
      p.led(colour,x-.143,y+.037,.715,.026,.014,.012);
    }
    p.surface('powder',graphite,x,1.172,-.596,.381,.668,.060);
    p.decal('hw-pdu-io',x,1.225,-.632,.354,.217,Math.PI);
    fanCassette(p,x,.952,-.632,.213,-1,true);
  }
  vents(p,0,.463,.644,.831,.174,6);
  vents(p,0,.487,-.597,.840,.176,8,-1);
  screws(p,0,1.123,-.600,.899,1.017);
}
function hydronicCooler(p,isLiquid){
  const tint=isLiquid?0x728a8a:0x5c737c;
  equipmentBase(p,1.0,1.65,1.05,tint);
  p.skin('powder',tint,0,1.059,.547,.925,1.458,.082);
  const label=isLiquid?'direct-cooler':'row-exchanger';
  p.decal(label,-.045,1.603,.598,.503,.109);
  if(isLiquid){
    p.surface('powder',graphite,0,1.246,.603,.743,.370,.049);
    p.decal('hw-hydronic',0,1.246,.635,.688,.331);
    for(const [x,t] of [[-.253,0x6ca7ad],[.251,0xb08a6d]]){
      p.surface('galvanized',0x879a96,x,.818,.608,.192,.192,.111);
      p.surface('plastic',t,x,.818,.680,.125,.129,.054);
      p.tube('galvanized',t,.076,x,.767,.691,x,.487,.691);
      p.tube('galvanized',t,.076,x,.487,.691,0,.487,.678);
      p.led(t,x,.637,.692,.037,.103,.015);
    }
    vents(p,0,.339,.621,.717,.148,7);
    for(const y of [.73,1.197])fanCassette(p,0,y,-.577,.354,-1,true);
  }else{
    for(const y of [.639,1.119]){
      const diameter=.416;
      fan(p,0,y,.609,diameter);
      p.decal('hw-fan',0,y,.669,diameter*.93,diameter*.93);
    }
    p.surface('galvanized',0x849b98,0,1.499,.601,.754,.102,.056);
    p.led(0xa6c8b3,.25,1.506,.638,.036,.027,.014);
    vents(p,0,1.116,-.573,.833,1.13,18,-1);
  }
  for(const [x,t] of [[-.301,0x5c9ca6],[.301,0xa48366]]){
    p.surface('galvanized',0x899c93,x,.405,-.572,.189,.189,.130);
    p.tube('galvanized',t,.073,x,.405,-.642,x,.408,-.779);
    p.tube('galvanized',t,.073,x,.408,-.779,x,.270,-.793);
    p.surface('plastic',t,x,.273,-.791,.108,.100,.103);
  }
  pull(p,.364,1.349,.605,.085,.187,.024);
  screws(p,0,1.078,-.555,.878,1.287);
}
export function buildGenerator(b,[x,z],{rotation=0,display='off',load=0}={}){
  const p=localParts(b,{rotation,display},x,z);
  const run=display==='running'||display==='active'||display==='on';
  const unitW=2.4, unitD=1.09;
  p.surface('rubber',0x263230,0,.148,0,unitW+.131,.145,unitD+.139);
  p.skin('powder',0x737961,0,.684,0,unitW,1.02,unitD);
  p.skin('powder',0xa7a284,0,1.206,0,unitW+.047,.10,unitD+.05);
  for(const x of [-.911,-.560,.560,.911]){
    p.surface('powder',graphite,x,.122,.594,.182,.098,.021);
  }
  for(const x of [-.665,.041]){
    p.skin('powder',0x939478,x,.705,.566,.638,.728,.073);
    pull(p,x+.235,.737,.617,.092,.221,.021);
    for(const y of [.493,.878])p.surface('galvanized',0x818b80,x-.281,y,.615,.049,.097,.032);
  }
  p.surface('powder',0x51594e,.765,.703,.573,.644,.728,.067);
  p.surface('powder',graphite,.760,.801,.623,.521,.325,.043);
  p.decal('hw-gen-control',.757,.800,.650,.475,.287);
  p.decal('generator',.754,.474,.621,.438,.104);
  p.surface('plastic',graphite,-.980,.993,.613,.132,.071,.029);
  p.led(run?0x9dca91:0xa99d79,-.978,.993,.635,.031,.028,.015);
  if(run){p.led(0xaed1a0,.749,.611,.652,.348*Math.max(.08,Math.min(1,load/12)),.014,.011);}
  p.surface('grille',0x2d3936,0,.676,-.560,unitW-.261,.846,.041);
  for(const x of [-.715,0,.715]) vents(p,x,.678,-.589,.635,.752,12,-1);
  p.surface('powder',graphite,0,.121,-.592,unitW-.136,.13,.024);
  for(const x of [-.80,.80]){
    p.surface('galvanized',steel,x,1.282,-.365,.197,.082,.201);
    p.tube('galvanized',0x8a968e,.086,x,1.306,-.370,x,1.493,-.370);
    p.tube('galvanized',graphite,.095,x,1.486,-.370,x,1.486,-.531);
  }
  p.led(run?0x8caa78:0x6d7063,0,.157,.633,.876,.021,.024);
}

export function buildUnit(b,unit,position,rigs,view,modeColor,reserved){
  const [x,z]=position;
  const p=localParts(b,unit,x,z);
  switch(unit.kind){
    case 'rack':rack(p,unit,rigs,view,modeColor,reserved);break;
    case 'feed':if(unit.variant==='feed-high')highFeed(p);else feed(p);break;
    case 'cool':if(unit.variant==='cool-row'||unit.variant==='cool-liquid')hydronicCooler(p,unit.variant==='cool-liquid');else cool(p);break;
    case 'ups':if(unit.variant==='ups-long')longUPS(p);else ups(p);break;
    case 'net':net(p);break;
  }
  p.led(unit.display==='fault'?0xe78763:unitColors[unit.kind]??steel,0,.113,.671,.56,.025,.043);
  if(view==='infra'||view==='connections'||view==='infrastructure'){
    const zoneColor=[0xbcd3a3,0xdeb599,0xb8a5da][unit.zone??0];
    if(zoneColor)for(let tick=0;tick<(unit.zone??0)+1;tick++)p.led(zoneColor,.40+tick*.072,.12,.65,.054,.03,.13);
  }
  p.box(graphite,0,.109,.80,.16,.02,.15,0,Math.PI/4);
}

export function heightOf(unit){
  return unit?(unit.variant==='feed-high'?2.03:unit.variant==='ups-long'?1.76:unit.variant==='cool-row'||unit.variant==='cool-liquid'?1.96:unitHeight[unit.kind]??1):.11;
}

export function drawLinks(b,units,slots,view){
  const isInfra=view==='infra'||view==='connections'||view==='infrastructure';
  const installed=(kind)=>units.filter(unit=>unit.kind===kind);
  const racks=installed('rack');
  for(const module of units){
    let targets;
    if(module.kind==='feed') targets=racks.concat(installed('ups'));
    else if(module.kind==='net'||module.kind==='cool'||module.kind==='ups') targets=racks;
    else continue;
    const [x,z]=slots[module.slot];
    const color=isInfra?unitColors[module.kind]:(module.kind==='cool'?0x49717b:0x54686a);
    const channel=({feed:-.23,ups:-.07,net:.09,cool:.25})[module.kind];
    const busX=x+channel;
    const busZ=z+.94+channel;
    for(const target of targets){
      if((module.zone??0)!==(target.zone??0))continue;
      const [tx,tz]=slots[target.slot];
      const targetX=tx+channel;
      const gauge=isInfra?.044:.021;
      const emit=isInfra?b.led:b.box;
      if(Math.abs(x-tx)>.1) emit(color,(busX+targetX)/2,.023,busZ,Math.abs(busX-targetX),.023,gauge);
      emit(color,busX,.023,(z+busZ)/2,gauge,.023,Math.abs(busZ-z));
      if(Math.abs(tz-busZ)>.04)emit(color,targetX,.023,(tz+busZ)/2,gauge,.023,Math.abs(tz-busZ));
    }
  }
}

export function ghostParts(b,ghost,[x,z],occupied){
  const y=occupied?heightOf(occupied)+.18:.12;
  const p=localParts(b,ghost,x,z);
  const color=ghost.valid===false?0xf08c71:0x96dac5;
  p.led(color,0,y,.0,1.24,.027,.015);
  p.led(color,0,y,.0,.015,.027,1.24);
  for(const end of [-1,1]){
    p.led(color,end*.68,y,0,.025,.041,1.37);
    p.led(color,0,y,end*.68,1.37,.041,.025);
  }
  p.led(color,0,y+.024,.89,.053,.033,.37);
  p.led(color,-.069,y+.024,1.008,.052,.033,.23,0,-.7);
  p.led(color,.069,y+.024,1.008,.052,.033,.23,0,.7);
}
