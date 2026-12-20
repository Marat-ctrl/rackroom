import {towerCooling,rearPanel} from './hardware-detail.mjs';
const room={width:8,depth:6.6,back:-3.20,left:-3.90};
const oak=0xb09572, warmOak=0x9b7d5f, linen=0xd6caba, sheet=0xe6dcc8;
const clay=0x9d6754, quilt=0x7d8c84, frame=0x514b44, ivory=0xd5ccba;
const green=0x637871, shadow=0x332c28;

function floor(b){
  b.surface('rubber',shadow,0,-.343,0,8.16,.116,6.76);
  b.surface('concrete',0x62615b,0,-.174,0,8,.244,6.6);
  b.surface('wood',0x8c755e,0,-.044,0,7.93,.085,6.53);
  const tones=[0xae9170,0xb59b7b,0xa88e72,0xaa906c,0xb49b82,0xaf9070];
  const boardWidth=7.888/29, leftEdge=-3.944;
  for(let n=0;n<29;n++){
    const x=leftEdge+(n+.5)*boardWidth;
    const start=-3.257, end=3.246, offsets=[.58,1.29,.91,1.72];
    let begin=start;
    for(let i=0, stop=start+offsets[n%4];begin<end;stop+=1.69,i++){
      const finish=Math.min(stop,end), length=finish-begin;
      b.surface('wood',tones[(n+i*2)%tones.length],x,-.013,(begin+finish)/2,boardWidth-.008,.040,length-.012);
      begin=finish;
    }
  }
}

function windowAndSill(b){
  const z=room.back+.116, x=-.82, y=1.94;
  b.surface('wood',warmOak,x,y,z,2.44,1.32,.154);
  b.surface('plastic',ivory,x,y,z+.08,2.30,1.20,.064);
  b.surface('daylight',0xffffff,x,1.97,z+.117,2.12,1.00,.025);
  b.led(0xdedbc8,x,1.51,z+.134,2.12,.071,.011);
  for(const dx of [-1.12,0,1.12])b.surface('plastic',ivory,x+dx,y,z+.135,.039,1.16,.048);
  for(const dy of [-.56,-.11,.56])b.surface('plastic',ivory,x,y+dy,z+.132,2.31,.048,.045);
  b.surface('wood',oak,x,1.321,z+.10,2.52,.083,.32);
  b.surface('plastic',0x847b70,x,1.71,z+.171,.097,.023,.024);
  for(const side of [-1,1]){
    for(let i=0;i<6;i++)b.surface('paint',i%2===0?0xc6b59b:0xaf9e87,x+side*(1.215+i*.051),1.907,z+.22+Math.cos(i*Math.PI)*.014,.055,1.66,.046);
  }
  b.tube?.('powder',frame,.035,x-1.58,2.782,z+.228,x+1.58,2.782,z+.228);
  b.surface('powder',frame,x-1.52,2.745,z+.20,.083,.10,.079);
  b.surface('powder',frame,x+1.52,2.745,z+.20,.083,.10,.079);
}

function outlet(b){
  const x=.96,y=.33,z=room.back+.12;
  b.surface('plastic',0xd6cfc0,x,y,z,.174,.102,.018);
  for(const dx of [-.039,.039]){
    b.surface('plastic',0xbdbaac,x+dx,y,z+.010,.062,.060,.005);
    b.box(frame,x+dx-.012,y,z+.015,.006,.020,.008);
    b.box(frame,x+dx+.012,y,z+.015,.006,.020,.008);
  }
}

function walls(b){
  const {back,left}=room;
  b.surface('paint',0xbab5a8,0,1.49,back,7.95,2.98,.202);
  b.surface('paint',0x858d7d,left,1.49,-.072,.200,2.98,6.317);
  b.surface('wood',0x6d6152,0,.063,back+.128,7.71,.119,.052);
  b.surface('wood',0x6d6152,left+.125,.063,-.034,.052,.119,6.11);
  b.surface('wood',0xa18b71,0,2.945,back,7.98,.104,.235);
  b.surface('wood',0x9f896e,left,2.945,-.050,.228,.105,6.34);
  windowAndSill(b);
  outlet(b);
  const shelfX=2.57;
  b.surface('wood',oak,shelfX,1.94,back+.27,1.59,.055,.320);
  for(const x of [1.907,3.223])b.surface('powder',frame,x,1.83,back+.16,.035,.23,.14);
  let bookX=1.978;
  for(const [w,h,tint] of [[.105,.18,0x776b5e],[.081,.203,clay],[.074,.159,0x647469],[.109,.195,0xb2a58c],[.115,.158,0x8e6e5f]]){
    b.surface('cardboard',tint,bookX+w/2,1.972+h/2,back+.254,w,h,.166);
    bookX+=w+.009;
  }
  b.surface('powder',clay,3.08,2.041,back+.268,.163,.147,.175);
  for(const n of [0,1,2])b.surface('paint',0x5d7559,3.071+n*.032,2.145+n*.017,back+.268+n*.014,.031,.12,.026,0,0,(n-1)*.52);
  // A pair of small prints on the accent wall gives the bed its own area.
  for(const [z,tint] of [[-.36,clay],[.19,green]]){
    b.surface('wood',frame,left+.112,1.86,z,.041,.56,.399);
    b.surface('cardboard',ivory,left+.138,1.86,z,.011,.512,.357);
    b.surface('paint',tint,left+.145,1.91,z-.037,.012,.22,.115);
    b.surface('paint',0x94826a,left+.147,1.80,z+.045,.012,.144,.123);
  }
}

function bed(b){
  const x=-2.56,z=.43;
  b.contact?.(x,z,2.22,3.05);
  b.surface('wood',warmOak,x,.188,z,1.79,.215,2.54);
  for(const dx of [-.78,.78])for(const dz of [-1.09,1.09]){
    b.surface('wood',frame,x+dx,.082,z+dz,.085,.157,.082);
  }
  b.surface('wood',oak,x,.612,z-1.202,1.82,.989,.106);
  for(let n=-5;n<=5;n++)b.surface('wood',n%2===0?0xa38a70:warmOak,x+n*.154,.728,z-1.144,.128,.588,.019);
  b.skin?.('cloth',sheet,x,.352,z,1.732,.186,2.395);
  if(!b.skin)b.surface('cloth',sheet,x,.352,z,1.732,.186,2.395);
  b.surface('cloth',linen,x,.467,z+.24,1.753,.059,1.89);
  b.surface('cloth',quilt,x,.504,z+.252,1.80,.061,1.77);
  b.surface('cloth',quilt,x,.429,z+1.149,1.812,.151,.049);
  for(const dx of [-.902,.902])b.surface('cloth',quilt,x+dx,.434,z+.291,.048,.151,1.717);
  for(let n=0;n<9;n++)b.surface('paint',0x74847e,x,.538,z-.534+n*.198,1.719,.008,.013);
  b.surface('paint',0xa89885,x,.542,z+.89,1.822,.048,.283);
  for(let n=0;n<11;n++)b.surface('paint',0xb7a58f,x-.816+n*.163,.566,z+.891,.016,.004,.279);
  for(const dx of [-.406,.406]){
    b.skin?.('cloth',sheet,x+dx,.497,z-.868,.669,.165,.424,-.072,0,dx*.14);
    if(!b.skin)b.surface('cloth',sheet,x+dx,.497,z-.868,.669,.165,.424,-.072,0,dx*.14);
  }
}
function nightstand(b){
  const standX=-1.38, standZ=-.76;
  b.contact?.(standX,standZ,.78,.834);
  b.surface('wood',oak,standX,.219,standZ,.497,.373,.491);
  b.surface('wood',warmOak,standX,.235,standZ+.249,.450,.189,.029);
  b.surface('powder',frame,standX,.241,standZ+.273,.107,.026,.046);
  b.surface('wood',oak,standX,.423,standZ,.535,.045,.531);
  b.disk(0xe4c695,standX,.643,standZ,.264,.198,.266);
  b.led(0xe7bd85,standX,.548,standZ,.178,.017,.167);
  b.disk(frame,standX,.453,standZ,.164,.035,.162);
}

function desk(b){
  b.contact?.(0,-.80,2.30,1.35);
  b.surface('wood',oak,0,.701,-.80,1.883,.058,1.029);
  for(const dx of [-.815,.815])for(const dz of [-.393,.393]){
    b.surface('powder',frame,dx,.343,-.80+dz,.051,.684,.052);
    b.surface('rubber',shadow,dx,.027,-.80+dz,.075,.037,.070);
  }
  b.surface('powder',frame,0,.567,-1.272,1.68,.068,.039);
  b.surface('powder',frame,.80,.583,-.765,.043,.049,.741);
  b.surface('powder',0x524e43,.743,.332,-1.276,.082,.313,.051);
  for(const y of [.249,.332,.414]){
    b.surface('plastic',0x262925,.743,y,-1.247,.054,.047,.015);
    b.box(0x736d5b,.743,y,-1.237,.012,.014,.006);
  }
  cable(b,0x4c4940,.012,[[.744,.207,-1.251],[.793,.165,-1.221],[.814,.093,-1.194],[.814,.018,-1.191]]);
  b.surface('wood',warmOak,-.881,.588,-.849,.083,.162,.543);

  // Peripherals stay at the tabletop edge: the centre is reserved for the player's hardware.
  b.disk(frame,.775,.742,-1.138,.183,.022,.183);
  b.tube?.('powder',frame,.024,.775,.749,-1.140,.785,.986,-1.145);
  b.tube?.('powder',frame,.023,.785,.986,-1.145,.701,.993,-.992);
  for(const [x,y,z] of [[.775,.756,-1.139],[.785,.985,-1.145],[.703,.989,-1.000]])b.disk(0x5d5d52,x,y,z,.041,.018,.041);
  (b.skin??b.surface)('powder',0x525b52,.705,.985,-.990,.174,.075,.174,-.28);
  b.surface('powder',0x717467,.705,.952,-.975,.151,.012,.137,-.28);
  b.led(0xf7ddaf,.706,.950,-.971,.118,.007,.107,-.30);
  b.decal?.('desk-lamp-glow',.59,.733,-.94,.72,.69,-Math.PI/2);
  b.surface('rubber',0x4a483e,.795,.751,-1.152,.028,.022,.021);
  b.tube?.('rubber',0x4f4c40,.007,.795,.749,-1.155,.858,.733,-1.290);
}
export function deskChair(b,x=0,z=0){
  b.contact?.(x,z,.85,1.00);
  for(const angle of [0,1.26,2.52,3.78,5.04]){
    const cx=Math.cos(angle)*.285, cz=Math.sin(angle)*.285;
    b.tube?.('plastic',frame,.029,x,.105,z,x+cx,.080,z+cz);
    b.disk(shadow,x+cx,.046,z+cz,.089,.057,.086);
  }
  b.disk(frame,x,.212,z,.074,.237,.074);
  b.disk(0xa5afb1,x,.368,z,.045,.124,.045);
  b.surface('powder',frame,x,.409,z,.302,.044,.249);
  for(const side of [-1,1]){
    b.tube?.('powder',frame,.026,x+side*.189,.423,z+.04,x+side*.273,.472,z+.04);
    b.tube?.('powder',frame,.026,x+side*.273,.472,z+.04,x+side*.273,.642,z+.04);
    (b.skin??b.surface)('rubber',0x313b3d,x+side*.273,.650,z+.048,.064,.035,.255);
  }
  (b.skin??b.surface)('cloth',0x485f5b,x,.69,z+.207,.428,.132,.092,.16);
  b.skin?.('plastic',green,x,.456,z,.576,.091,.494);
  if(!b.skin)b.surface('plastic',green,x,.456,z,.576,.091,.494);
  b.tube?.('powder',frame,.048,x,.44,z+.179,x,.789,z+.291);
  b.skin?.('plastic',green,x,.784,z+.281,.50,.396,.095,.20);
  if(!b.skin)b.surface('plastic',green,x,.784,z+.281,.50,.396,.095,.20);
}

function cable(b,color,diameter,points){
  if(!b.tube)return;
  for(let i=1;i<points.length;i++)b.tube('rubber',color,diameter,...points[i-1],...points[i]);
}

export function displayState(rig){
  if(!rig||rig.offline||rig.tripped)return 'off';
  if(rig.diagnostic)return 'diagnostic';
  return rig.mode==='idle'?'ready':'working';
}

export function addBedroomComputer(b,rig,view,modeColor,caseOpen=false,{caseOnly=false,peripheralsOnly=false,monitor=null}={}){
  const z=-.8,x=.32, power=rig?modeColor(rig,view):0x555952;
  const skin=b.skin??b.surface;
  const display=displayState(rig), running=display==='working'||display==='diagnostic';
  const caseBlack=0x343939, panel=0x242829;
  if(!peripheralsOnly){
    {
      for(const y of [.772,1.270])b.surface('powder',caseBlack,x,y,z,.342,.021,.518);
      b.surface('powder',caseBlack,x-.158,1.020,z,.022,.510,.513);
      b.surface('powder',caseBlack,x,1.020,z-.249,.332,.51,.025);
      b.surface('plastic',0x37534b,x-.097,1.045,z-.014,.015,.350,.353);
      b.surface('galvanized',0x778481,x-.074,1.092,z+.042,.032,.126,.118);
      for(const dz of [-.057,-.080])b.surface('plastic',0x334444,x-.071,1.079,z+dz,.032,.154,.014);
      if(rig){
        b.surface('plastic',0x4c575c,x-.019,.950,z-.027,.243,.022,.315);
        b.surface('grille',0x333e44,x-.019,.927,z-.027,.228,.024,.293);
        b.led(power,x-.105,.947,z+.130,.018,.014,.013);
      }
      b.surface('powder',0x41494b,x+.014,.841,z-.136,.256,.139,.206);
      // Motherboard is vertical; its socket, DIMMs and headers face the open side.
      for(const dy of [-.135,.145])for(const dz of [-.146,.146]){
        b.disk(0xabaea1,x-.085,1.049+dy,z-.014+dz,.015,.007,.015,0,0,Math.PI/2);
      }
      for(let i=0;i<5;i++){
        const dz=z-.10-i*.018;
        b.surface('plastic',0x273c3e,x-.085,1.121,dz,.018,.151,.009);
        if(i===1||i===3)b.surface('powder',0x585f62,x-.068,1.124,dz,.019,.137,.007);
      }
      towerCooling(b,x,z,running);
      for(const dz of [-.118,-.154]){
        b.surface('brushed',0x475861,x-.044,1.121,z+dz,.034,.137,.012);
        if(running)b.led(0x8ed6cd,x-.026,1.121,z+dz,.003,.124,.006);
        for(const dy of [-.063,.063])b.surface('plastic',0xaab2ad,x-.044,1.121+dy,z+dz,.04,.009,.015);
      }
      for(const [dy,dz] of [[.115,.10],[.114,.122],[.098,.124],[-.04,.132],[-.06,.132]]){
        b.disk(0x9ca49a,x-.081,1.049+dy,z+dz,.013,.018,.013,0,0,Math.PI/2);
      }
      if(rig){
        // GPU shroud, exposed heatsink edge and horizontal PCI bracket are all distinct.
        for(let i=0;i<16;i++)b.surface('brushed',0x9a9e93,x+.107,.950,z-.143+i*.016,.010,.030,.005);
        b.surface('brushed',0x91968e,x-.018,.947,z-.186,.25,.033,.014);
        b.decal?.('gpu-edge',x+.120,.958,z-.022,.20,.020,0,Math.PI/2);
        cable(b,0x353639,.010,[[x+.06,.964,z+.091],[x+.09,.923,z+.118],[x+.103,.863,z+.069],[x+.105,.846,z-.047]]);
      }
      b.decal?.('psu-sticker',x+.144,.845,z-.136,.151,.067,0,Math.PI/2);
      cable(b,0x484441,.014,[[x-.057,1.116,z-.159],[x-.048,1.053,z-.194],[x+.055,.978,z-.212],[x+.079,.890,z-.211]]);
      if(caseOpen){
      const turn=Math.PI*.67,hingeX=x+.171,hingeZ=z-.235;
      const sideX=hingeX+.240*Math.sin(turn),sideZ=hingeZ+.240*Math.cos(turn);
      b.surface('powder',0x616861,sideX,1.020,sideZ,.028,.453,.481,0,turn);
      b.surface('powder',panel,sideX-.018*Math.cos(turn),1.020,sideZ+.018*Math.sin(turn),.012,.416,.442,0,turn);
      }
    }
    for(const dx of [-.126,.126])for(const dz of [-.186,.186]){
      b.surface('rubber',0x222522,x+dx,.751,z+dz,.052,.044,.058);
    }
    b.surface('powder',0x4a4b45,x,1.028,z+.263,.321,.476,.030);
    b.surface('grille',0x222729,x,1.014,z+.286,.267,.376,.018);
    for(const y of [.927,1.084]){
      b.disk(running?0x70cac4:0x505c60,x,y,z+.293,.154,.014,.154,Math.PI/2);
      b.disk(0x394244,x,y,z+.295,.133,.012,.133,Math.PI/2);
      b.disk(0x272d2e,x,y,z+.302,.043,.010,.043,Math.PI/2);
      if(running)b.decal?.('fan-running',x,y,z+.309,.145,.145);
      b.rotor?.(0x5a6972,x,y,z+.305,.13,.13,.13);
      b.disk(0x242c33,x,y,z+.31,.042,.012,.042,Math.PI/2);
      b.disk(0xabb4b8,x,y,z+.317,.018,.003,.018,Math.PI/2);
    }
    for(const sign of [-1,1]){
      skin('brushed',0x37434c,x+sign*.148,1.027,z+.287,.028,.473,.055);
      for(const y of [.823,1.224])b.disk(0x88959b,x+sign*.148,y,z+.316,.012,.006,.012,Math.PI/2);
    }
    for(const y of [.821,1.205])for(let i=-4;i<=4;i++)
      b.surface('brushed',0x636e73,x+i*.027,y,z+.298,.018,.009,.014);
    if(!caseOpen){
      b.surface('glass',0xbdd4d9,x+.171,1.020,z,.007,.443,.45);
      for(const dy of [-.235,.235])b.surface('powder',panel,x+.172,1.020+dy,z,.025,.039,.517);
      for(const dz of [-.235,.235])b.surface('powder',panel,x+.172,1.020,z+dz,.025,.44,.047);
      if(running)b.led(0x86d7ce,x+.153,1.23,z,.008,.007,.40);
      for(const y of [.831,1.207])for(const dz of [-.23,.23]){
        b.disk(0x808581,x+.185,y,z+dz,.016,.009,.025,0,0,Math.PI/2);
      }
    }
    b.surface('grille',0x202728,x,1.285,z-.059,.263,.017,.310);
    b.surface('plastic',0x1d2121,x,1.291,z+.173,.272,.017,.100);
    for(const px of [.238,.304])b.surface('plastic',0x0d1112,px,1.303,z+.178,.048,.009,.028);
    b.disk(0x747c78,.411,1.304,z+.182,.044,.012,.044);
    b.led(power,.411,1.309,z+.183,.024,.004,.024);
    b.led(power,.416,1.22,z+.286,.019,.012,.008);
    b.surface('galvanized',0x777e7a,x,1.006,z-.271,.251,.384,.016);
    b.surface('grille',0x333735,x+.045,1.095,z-.283,.112,.116,.012);
    b.surface('plastic',0x262b29,x-.083,1.095,z-.284,.057,.140,.016);
    for(let i=0;i<4;i++)b.surface('powder',0x4d5654,x,1.004-i*.028,z-.285,.168,.013,.012);
    if(rig)b.led(power,x-.084,1.092,z-.294,.014,.025,.006);
    b.decal?.('case-io',x,1.310,z+.225,.220,.028,-Math.PI/2);
    rearPanel(b,x,z);
    if(caseOnly)return;
  }
  const mx=-.392,{w=.654,h=.352,trim=.025,color=0x272c2d,stand=0}=monitor??{};
  const chin=1.151-h*.5-.012;
  if(stand===0)skin('rubber',color,mx,.749,z+.015,.38,.034,.235);
  else if(stand===1)b.disk(color,mx,.748,z,.245,.028,.245);
  else for(const sign of [-1,1])skin('brushed',color,mx+sign*.109,.746,z+.031,.278,.023,.042,0,-sign*.55);
  b.surface('brushed',color,mx,.952,z-.037,.067,.388,.049);
  skin('plastic',color,mx,1.147,z+.049,w+2*trim,h+2*trim+.012,.067,-.09);
  b.surface('glass',0x10161c,mx,1.151,z+.086,w,h,.009,-.09);
  b.surface('powder',color,mx,chin,z+.086+h*.045,w+trim,.017,.01,-.09);
  if(display!=='off')b.led(display==='diagnostic'?0xe9aa5d:0x9bd5b7,mx+w*.42,chin,z+.093+h*.045,.014,.004,.003);
  for(let i=0;i<3;i++)b.surface('brushed',0x9ca5a5,mx-.012+i*.012,chin,z+.092+h*.045,.008,.006,.003);
  b.surface('plastic',0x394040,-.359,.766,z+.42,.56,.035,.160);
  for(let row=0;row<5;row++){
    for(let col=0;col<18;col++){
      const space=row===4&&col===4;
      if(row===4&&col>4&&col<11)continue;
      const tint=row===0&&col===0?0xba6849:col===17&&row===2?0x478e90:col<2||col>13?0x566268:0x889194;
      b.surface('plastic',tint,-.606+(col+(space?3:0))*.029,.791,z+.36+row*.029,space?.199:.026,.016,.025);
    }
  }
  if(b.oval){
    b.oval(0x202728,.084,.765,z+.414,.083,.05,.128);
    b.oval(0x454e52,.084,.774,z+.421,.082,.054,.116);
  }else skin('plastic',0x262b30,.084,.775,z+.414,.085,.057,.124);
  for(const dx of [-.017,.017])skin('plastic',0x51585a,.084+dx,.789,z+.388,.032,.011,.058,-.29);
  b.disk(0x15191b,.084,.795,z+.393,.024,.009,.024,0,0,Math.PI/2);
  b.surface('rubber',0x524b46,.089,.736,z+.406,.165,.010,.195);
  if(!peripheralsOnly){
    b.surface('rubber',0x23292c,mx,.91,z-.078,.032,.023,.047);
    b.surface('rubber',0x292d31,x-.067,.954,z-.322,.038,.018,.042);
    cable(b,0x29302e,.010,[[mx,.91,z-.1],[mx,.88,z-.154],[mx,.785,z-.20],[-.35,.746,z-.263],[-.17,.738,z-.335],[.10,.738,z-.383],[.19,.756,z-.405],[.24,.815,z-.41],[.253,.921,z-.394],[.253,.954,z-.363],[.253,.954,z-.342]]);
  }
  if(!peripheralsOnly)cable(b,0x32322d,.013,[[.387,.85,z-.332],[.387,.85,z-.378],[.399,.833,z-.402],[.439,.771,z-.435],[.579,.738,z-.494],[.69,.735,z-.538],[.739,.694,z-.551],[.753,.435,z-.548],[.753,.335,z-.474],[.743,.332,-1.233]]);
  if(!peripheralsOnly)b.contact?.(x,z,.56,.61,.739);
}

function rug(b){
  const x=1.75,z=1.405;
  b.surface('paint',0x9a8d7f,x,.016,z,1.66,.022,2.13);
  b.surface('paint',0xa79986,x,.028,z,1.59,.009,1.98);
  for(const edge of [-.695,.695])b.surface('paint',0x81796a,x+edge,.035,z,.022,.006,1.892);
  for(let i=0;i<20;i++)for(const dz of [-1.081,1.081]){
    b.surface('rubber',0xab9d86,x-.754+i*.078,.026,z+dz,.015,.008,.078);
  }
}
function dresser(b){
  const dresserX=2.75,dresserZ=-2.49;
  b.disk(0xbc7554,2.18,.995,dresserZ,.21,.19,.21);
  b.disk(0x513b2c,2.18,1.095,dresserZ,.185,.012,.185);
  for(let i=0;i<9;i++){
    const a=i*2.4;
    (b.skin??b.surface)('paint',i%2?0x427357:0x729459,2.18+.075*Math.cos(a),1.175+i*.009,dresserZ+.075*Math.sin(a),.067,.24,.037,.58,a,.28);
  }
  b.contact?.(dresserX,dresserZ,1.63,.93);
  b.surface('wood',warmOak,dresserX,.460,dresserZ,1.46,.777,.679);
  b.surface('wood',oak,dresserX,.864,dresserZ,1.510,.071,.725);
  for(const y of [.244,.482,.727]){
    b.surface('wood',oak,dresserX,y,dresserZ+.352,1.369,.213,.053);
    b.surface('powder',frame,dresserX,y+.025,dresserZ+.386,.193,.026,.025);
  }
  b.surface('cardboard',clay,2.47,.918,dresserZ,.362,.030,.24);
  b.surface('cardboard',0x778477,2.512,.949,dresserZ-.023,.320,.030,.216,0,.14);
  b.surface('rubber',0xb1a389,3.182,.963,dresserZ-.048,.188,.107,.177);
}

export function createBedroom(parts,label,place=(_,draw)=>draw()){
  const b=parts();
  floor(b);
  walls(b);
  for(const [key,draw] of Object.entries({bed,desk,stand:nightstand,rug,dresser}))place(key,()=>draw(b),b);
  return b.build();
}

export function createBedroomCeiling(parts,label){
  const b=parts();
  b.surface('paint',0xd6cbb7,0,2.977,0,7.975,.069,6.572);
  b.disk(0xb5ab9a,.06,2.912,.13,.109,.065,.109);
  b.tube?.('powder',frame,.017,.06,2.882,.13,.06,2.759,.13);
  b.disk(0xb5a089,.06,2.744,.13,.240,.123,.240);
  b.disk(0xcdbaa2,.06,2.704,.13,.431,.091,.431);
  b.led(0xffe6c0,.06,2.654,.13,.302,.015,.313);
  return b.build();
}

const box={x:-.68,y:.729,z:-.55,yaw:0,halfDepth:.132};
const closedBox={...box,halfWidth:.157,height:.11};
const openBox={...box,halfWidth:.215,height:.143};
export function deliveryArea(phase){
  return phase==='delivered'?closedBox:phase==='open'?openBox:null;
}

export function addGpuDelivery(b,phase){
  const area=deliveryArea(phase);
  if(!area)return;
  const {x,y:h,z}=area, kraft=0xa98556;
  b.surface('wood',kraft,x,h+.013,z,.31,.026,.26);
  for(const dx of [-.149,.149])b.surface('wood',kraft,x+dx,h+.049,z,.012,.086,.26);
  for(const dz of [-.124,.124])b.surface('wood',kraft,x,h+.049,z+dz,.286,.086,.012);
  if(phase==='delivered'){
    b.surface('wood',0xb69465,x,h+.096,z,.311,.015,.261);
    b.surface('plastic',0xc4a36a,x,h+.105,z,.048,.002,.261);
    b.surface('paint',0xdfd7bd,x+.078,h+.106,z-.039,.072,.002,.053);
    for(let i=0;i<5;i++)b.surface('paint',0x53504a,x+.052+i*.012,h+.108,z-.037,.004,.002,.031);
  }else{
    for(const side of [-1,1])b.surface('wood',0xb49060,x+side*.178,h+.114,z,.084,.013,.26,0,0,-side*.65);
    b.surface('plastic',0x777a72,x,h+.043,z,.273,.023,.20);
    b.surface('powder',0x2d3536,x,h+.067,z,.233,.025,.113);
    b.surface('brushed',0x85857f,x+.121,h+.067,z,.009,.025,.117);
    for(const dx of [-.062,.056]){
      b.disk(0x484f4e,x+dx,h+.082,z,.072,.008,.072);
      b.disk(0x262b2c,x+dx,h+.088,z,.026,.004,.026);
    }
  }
}
