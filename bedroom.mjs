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
  b.led(0xb6cbd4,x,1.97,z+.117,2.12,1.00,.025);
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
  const x=0,z=.48;
  b.contact?.(x,z,.85,1.00);
  for(const angle of [0,1.26,2.52,3.78,5.04]){
    const cx=Math.cos(angle)*.285, cz=Math.sin(angle)*.285;
    b.tube?.('plastic',frame,.029,x,.105,z,x+cx,.080,z+cz);
    b.disk(shadow,x+cx,.046,z+cz,.089,.057,.086);
  }
  b.disk(frame,x,.249,z,.063,.331,.064);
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

export function addBedroomComputer(b,rig,view,modeColor,caseOpen=false,{caseOnly=false,peripheralsOnly=false}={}){
  const z=-.8,x=.32, power=rig?modeColor(rig,view):0x555952;
  const skin=b.skin??b.surface;
  const display=displayState(rig), running=display==='working'||display==='diagnostic';
  const caseBlack=0x343939, panel=0x242829;
  if(!peripheralsOnly){
    if(caseOpen){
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
      b.disk(0x323d40,x-.035,1.092,z+.042,.104,.018,.104,0,0,Math.PI/2);
      b.disk(0x6d7877,x-.022,1.092,z+.042,.039,.013,.039,0,0,Math.PI/2);
      for(let i=0;i<7;i++){
        const a=i*Math.PI*2/7;
        b.surface('plastic',0x495657,x-.018,1.092+Math.sin(a)*.033,z+.042+Math.cos(a)*.033,.005,.028,.012,a+.6);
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
      const turn=Math.PI*.67,hingeX=x+.171,hingeZ=z-.235;
      const sideX=hingeX+.240*Math.sin(turn),sideZ=hingeZ+.240*Math.cos(turn);
      b.surface('powder',0x616861,sideX,1.020,sideZ,.028,.453,.481,0,turn);
      b.surface('powder',panel,sideX-.018*Math.cos(turn),1.020,sideZ+.018*Math.sin(turn),.012,.416,.442,0,turn);
    }else skin('powder',caseBlack,x,1.020,z,.342,.520,.518);
    for(const dx of [-.126,.126])for(const dz of [-.186,.186]){
      b.surface('rubber',0x222522,x+dx,.751,z+dz,.052,.044,.058);
    }
    b.surface('powder',0x4a4b45,x,1.028,z+.263,.321,.476,.030);
    b.surface('grille',0x222729,x,1.014,z+.286,.267,.376,.018);
    for(const y of [.927,1.084]){
      b.disk(0x394244,x,y,z+.295,.133,.012,.133,Math.PI/2);
      b.disk(0x272d2e,x,y,z+.302,.043,.010,.043,Math.PI/2);
      if(running)b.decal?.('fan-running',x,y,z+.309,.145,.145);
      for(let i=0;i<5;i++){
        const a=i*Math.PI*.4;
        b.surface('plastic',0x2d3536,x+Math.cos(a)*.040,y+Math.sin(a)*.040,z+.302,.045,.017,.007,0,0,a+.55);
      }
    }
    if(!caseOpen){
      b.surface('powder',0x616861,x+.175,1.020,z,.022,.453,.481);
      b.surface('powder',panel,x+.189,1.020,z,.012,.416,.442);
      for(const y of [.831,1.207])for(const dz of [-.193,.193]){
        b.disk(0x808581,x+.198,y,z+dz,.025,.009,.025,0,0,Math.PI/2);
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
    if(caseOnly)return;
  }
  const mx=-.392;
  b.surface('rubber',0x292d2c,mx,.756,z+.015,.38,.034,.235);
  b.surface('powder',0x333936,mx,.927,z-.039,.062,.322,.081);
  skin('plastic',0x272c2d,mx,1.147,z+.049,.705,.422,.067,-.09);
  if(display!=='off'){
    b.decal?.(display==='working'&&rig.mode==='mine'?'home-console':'bench-screen',mx,1.151,z+.086,.654,.352,-.09);
    b.led(display==='diagnostic'?0xe9aa5d:0x9bd5b7,mx+.275,1.152,z+.093,.014,.013,.003);
    if(running)b.decal?.('screen-bounce',-.38,.735,z+.224,.77,.49,-Math.PI/2);
  }else b.surface('glass',0x304147,mx,1.151,z+.086,.657,.354,.009,-.09);
  b.surface('plastic',0x394040,-.359,.766,z+.42,.56,.035,.160);
  if(b.decal)b.decal('keyboard-top',-.359,.786,z+.417,.522,.139,-Math.PI/2);
  b.surface('plastic',0x3e4441,-.359,.787,z+.468,.221,.006,.025);
  skin('plastic',0x3e4543,.084,.783,z+.414,.085,.057,.124);
  b.surface('rubber',0x524b46,.089,.736,z+.406,.165,.010,.195);
  if(!peripheralsOnly)cable(b,0x29302e,.010,[[mx,.91,z-.089],[mx,.755,z-.222],[-.17,.750,z-.335],[.10,.752,z-.343],[.24,.963,z-.287]]);
  if(!peripheralsOnly)cable(b,0x32322d,.013,[[.419,.852,z-.287],[.439,.771,z-.361],[.579,.738,z-.473],[.739,.637,z-.476],[.753,.335,z-.474],[.743,.332,-1.233]]);
  if(!peripheralsOnly)b.contact?.(x,z,.56,.61,.739);
}

function rugAndDresser(b){
  const x=1.75,z=1.405;
  b.surface('paint',0x9a8d7f,x,.016,z,1.66,.022,2.13);
  b.surface('paint',0xa79986,x,.028,z,1.59,.009,1.98);
  for(const edge of [-.695,.695])b.surface('paint',0x81796a,x+edge,.035,z,.022,.006,1.892);
  for(let i=0;i<20;i++)for(const dz of [-1.081,1.081]){
    b.surface('rubber',0xab9d86,x-.754+i*.078,.026,z+dz,.015,.008,.078);
  }
  const dresserX=2.75,dresserZ=-2.49;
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

export function createBedroom(parts,label){
  const b=parts();
  floor(b);
  walls(b);
  bed(b);
  desk(b);
  rugAndDresser(b);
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
