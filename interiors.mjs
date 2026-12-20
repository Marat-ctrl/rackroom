const steel=0x9ca5a5, graphite=0x303938, shadow=0x252928;
const cream=0xbcb8a9;
const wallBack=(depth)=>-depth/2+.16;
const wallLeft=(width)=>-width/2+.16;

function garageFloor(b){
  b.surface('concrete',0x99978c,0,-.061,0,9.78,.122,7.77);
  b.box(0x69685d,0,.001,-.15,9.64,.007,.024);
  b.box(0x67665f,-2.62,.001,.02,.032,.006,7.66);
  for(let i=0;i<5;i++){
    const x=1.28+i*.65, z=2.77+Math.sin(i*1.6)*.14;
    b.surface('rubber',0x6a6960,x,.006,z,.48,.008,.072,0,.15+i*.02);
  }
  for(const x of [-3.35,3.35])b.box(0x8c7847,x,.007,3.42,2.38,.009,.054);
}

function hallMeasures(layout){
  const askedWidth=Number(layout?.width), askedDepth=Number(layout?.depth);
  const width=Number.isFinite(askedWidth)&&askedWidth>=6?askedWidth:12;
  const depth=Number.isFinite(askedDepth)&&askedDepth>=6?askedDepth:11;
  return {width,depth,standard:width===12&&depth===11};
}

function hallAisles(slots,depth,standard){
  if(standard)return {supply:[-1.76,3.54],return:[.84],scuffs:[[3.65,2.50,.90,.48,.2],[-.58,-1.62,1.14,.55,-.2]]};
  const rows=[...new Set(slots.map(cell=>cell[1]))].sort((a,b)=>a-b);
  if(!rows.length)return {supply:[],return:[],scuffs:[]};
  const lanes=rows.slice(1).map((z,i)=>({gap:z-rows[i],z:(z+rows[i])/2})).filter(lane=>lane.gap>=2.23).map(lane=>lane.z);
  const last=rows.at(-1), edge=depth/2-.49;
  if(edge-last>=1.32)lanes.push((last+.72+edge)/2);
  return {supply:lanes.filter((_,i)=>i%2===0),return:lanes.filter((_,i)=>i%2===1),scuffs:[]};
}

function tileFloor(b,slots,{width,depth,standard},lanes){
  b.surface('powder',0x393e3d,0,-.079,0,width-.28,.088,depth-.28);
  const columns=standard?20:Math.max(1,Math.round((width-.25)/.587));
  const rows=standard?18:Math.max(1,Math.round((depth-.30)/.594));
  const xPitch=standard?.587:(width-.27)/columns, zPitch=standard?.594:(depth-.30)/rows;
  const palette=standard?[0xb1b5b2,0xaab0ae,0xa4aeac,0xb6b8b5,0xa7aeab]:
    depth>=width*1.36?[0x9ca8a7,0xa4adac,0x97a4a4,0xa9b3b0,0x9ea9a7]:
    width>12?[0xb0b4b1,0xa9b1ae,0xa1aaaa,0xb7b9b4,0xabb1ac]:
    [0xb2b1a6,0xa9ac9d,0xa6a998,0xb5b6aa,0xaeafa2];
  for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
    const x=(column-(columns-1)/2)*xPitch,z=(row-(rows-1)/2)*zPitch;
    const shade=palette[(row*5+column*3+Math.floor(row/5))%5];
    b.surface('pbr-tile',shade,x,-.021,z,xPitch-.013,.042,zPitch-.014);
  }
  const span=width-1.63;
  const ports=standard?[-4.40,-2.05,.30,2.65,5.00]:Array.from({length:Math.max(3,Math.floor(span/2.1))},()=>0);
  if(!standard){
    const count=ports.length;
    for(let i=0;i<count;i++)ports[i]=(i-(count-1)*.5)*span/count;
  }
  for(const z of lanes.supply){
    b.box(0x496a73,0,.008,z+.38,span,.009,.034);
    b.box(0x496a73,0,.008,z-.38,span,.009,.034);
    for(const x of ports)ventTile(b,x,z);
  }
  for(const z of lanes.return)b.box(0xa27653,0,.007,z,span,.009,.035);
  for(const [x,z] of slots){
    for(const dx of [-.91,.91]){
      b.box(0xb49958,x+dx,.011,z,.028,.010,1.30);
      b.box(0xb49958,x+dx*.84,.011,z-.64,.31,.010,.030);
      b.box(0xb49958,x+dx*.84,.011,z+.64,.31,.010,.030);
    }
  }
}

function ventTile(b,x,z){
  b.surface('rubber',0x22292c,x,.006,z,.59,.010,.54);
  for(let i=-6;i<=6;i++)b.surface('galvanized',0x858f90,x+i*.044,.011,z,.018,.009,.51);
  for(const zz of [z-.251,z-.128,z+.128,z+.251])b.box(0x69767a,x,.013,zz,.58,.008,.017);
}

function base(b,w,d){
  b.surface('rubber',shadow,0,-.449,0,w+.25,.13,d+.25);
  b.surface('concrete',0x555752,0,-.261,0,w,.245,d);
  b.surface('powder',0x4c5554,0,-.102,d/2-.117,w,.105,.17);
  b.surface('powder',0x434d4d,w/2-.085,-.105,0,.147,.10,d);
}

function garageWalls(b,back,left){
  b.surface('paint',cream,0,1.49,back,9.73,2.98,.22);
  b.surface('paint',0xb6b0a1,left,1.49,-.13,.22,2.98,7.52);
  b.surface('powder',0x656856,0,.49,back+.12,9.61,.96,.04);
  b.surface('powder',0x666b56,left+.126,.49,-.12,.04,.96,7.40);
  b.surface('rubber',0x444640,0,.064,back+.159,9.56,.116,.048);
  b.surface('rubber',0x444640,left+.155,.064,-.15,.048,.116,7.42);
  b.surface('wood',0x897a61,0,2.94,back,9.76,.11,.29);
  b.surface('wood',0x897a61,left,2.94,-.13,.31,.10,7.51);
  for(const x of [-4.33,4.42]){
    b.surface('wood',0x968267,x,1.57,back+.133,.11,2.75,.086);
  }
  windowBay(b,left+.15,-.83,1.58,2.09,1.04);
  b.surface('galvanized',0x686f6b,0,2.60,back+.17,8.88,.036,.034);
  for(const x of [-3.98,-1.92,.17,2.07,4.15]){
    b.surface('powder',steel,x,2.60,back+.19,.065,.09,.067);
  }
  b.surface('galvanized',0x80806f,-3.96,2.04,back+.20,.040,1.18,.042);
  b.surface('powder',0x686d67,-3.96,1.40,back+.21,.33,.32,.13);
  b.surface('plastic',0x444542,-3.96,1.40,back+.284,.20,.18,.022);
  b.led(0xd0a75c,-3.96,1.42,back+.30,.084,.013,.012);
  for(const x of [-2.13,2.05])stripLight(b,x,2.68,back+.63,1.83,0xffddb4);
}

function windowBay(b,x,z,y,w,h){
  b.surface('powder',0x766e5b,x,y,z,.114,h+.19,w+.18);
  b.surface('daylight',0xffffff,x+.060,y,z,.016,h*.89,w*.94);
  for(const offset of [-.47,0,.47]){
    b.surface('wood',0xa79c84,x+.076,y,z+w*offset,.04,h,.040);
  }
  b.surface('wood',0xad9d80,x+.092,y-.008,z,.05,.041,w*.95);
  b.surface('wood',0xa09679,x+.119,y-h*.55,z,.23,.09,w+.17);
}

function stripLight(b,x,y,z,length,tint){
  b.surface('powder',0x898981,x,y,z,length,.090,.235);
  b.led(tint,x,y-.047,z,length-.13,.010,.16);
  b.surface('plastic',0xd1d2c4,x,y-.032,z+.10,length-.017,.044,.023);
  b.surface('plastic',0xd1d2c4,x,y-.032,z-.10,length-.017,.044,.023);
}

function workshop(b,back){
  const deskZ=back+.63, boardZ=back+.18;
  b.surface('wood-bench',0x9e7950,1.68,.879,deskZ,4.65,.095,.85);
  for(const x of [-.52,3.88]){
    b.surface('powder',0x4c524e,x,.43,deskZ-.293,.071,.84,.071);
    b.surface('powder',0x4c524e,x,.43,deskZ+.293,.071,.84,.071);
    b.surface('powder',0x565b54,x,.21,deskZ,.067,.067,.59);
  }
  b.surface('powder',0x47504a,1.68,.21,deskZ,4.41,.066,.70);
  b.surface('wood',0x7e6249,1.68,.851,deskZ+.419,4.63,.036,.022);
  for(const x of [-.26,1.0,2.7,3.8])b.decal?.('bench-edge',x,.856,deskZ+.433,.42,.028);
  // Shallow drawer unit and vise stay within the existing workbench footprint.
  b.surface('powder',0x566460,3.52,.507,deskZ-.033,.702,.445,.543);
  for(const y of [.365,.504,.647]){
    b.surface('powder',0x687570,3.52,y,deskZ+.245,.675,.123,.036);
    b.surface('brushed-handle',0x89938c,3.52,y+.013,deskZ+.275,.235,.018,.026);
    b.surface('plastic',0x505752,3.754,y,deskZ+.266,.076,.027,.014);
  }
  for(const z of [deskZ-.257,deskZ+.191]){
    b.surface('rubber',0x3e4744,3.24,.266,z,.071,.036,.059);
    b.surface('rubber',0x3e4744,3.78,.266,z,.071,.036,.059);
  }
  b.surface('wood',0x9a7958,1.61,1.55,boardZ,4.42,1.02,.068);
  for(let row=0;row<7;row++)for(let col=0;col<35;col++){
    b.disk(0x634f39,-.45+col*.118,1.15+row*.126,boardZ+.034,.019,.008,.019,Math.PI/2);
  }
  for(const [x,y,t] of [[-.19,1.68,16],[.09,1.52,-8],[.37,1.64,6],[1.41,1.68,0],[1.64,1.47,-8],[2.20,1.67,-22],[2.51,1.56,22],[2.80,1.54,8],[3.12,1.72,-5]]){
    const twist=t*Math.PI/180;
    b.surface('galvanized',0x9ea5a1,x,y,boardZ+.056,.034,.28,.044,0,0,twist);
    b.surface('rubber',[0x574535,0x444b43,0x665848][Math.floor((x+1)*5)%3],x+.067*Math.sin(twist),y-.142,boardZ+.057,.058,.129,.054,0,0,twist);
  }
  b.surface('galvanized',0x787970,3.34,1.64,boardZ+.056,.64,.029,.045,0,0,.17);
  b.surface('wood',0x735e4b,3.03,1.587,boardZ+.068,.147,.113,.048,0,0,.17);
  b.surface('powder',0x706752,.27,2.104,boardZ+.125,1.53,.097,.167);
  b.led(0xffdfad,.27,2.046,boardZ+.151,1.422,.018,.116);
  b.decal?.('bench-lamp-glow',.33,1.675,boardZ+.061,1.91,.73);
  b.decal?.('desk-lamp-glow',.22,.931,deskZ-.084,1.56,.64,-Math.PI/2);
  b.surface('powder',0x494d40,-.39,1.02,deskZ,.17,.22,.52);
  b.surface('galvanized',0x9e9d8b,-.39,1.14,deskZ+.02,.25,.056,.42);
  b.surface('galvanized',0x5e6558,-.39,1.199,deskZ+.02,.098,.064,.23);
  b.tube?.('galvanized',0x91968a,.026,-.531,1.061,deskZ+.214,-.262,1.061,deskZ+.214);
  b.surface('rubber',0x4a5247,1.28,.934,deskZ+.06,1.47,.012,.63);
  b.surface('plastic',0x3b4140,1.08,1.108,deskZ-.21,.73,.407,.066,-.08);
  if(b.decal)b.decal('bench-screen',1.08,1.110,deskZ-.172,.656,.335,-.08);
  else b.led(0x718b7c,1.08,1.110,deskZ-.172,.656,.335,.008,-.08);
  b.surface('plastic',0x4e524d,1.09,.98,deskZ-.212,.067,.101,.10);
  b.surface('plastic',0x3e4340,1.10,.934,deskZ-.231,.22,.025,.17);
  b.surface('plastic',0x333a36,.97,.935,deskZ+.233,.514,.028,.141,0,-.1);
  const meter=b.skin??b.surface;
  meter('rubber',0x604c31,2.44,.960,deskZ+.097,.295,.052,.455,0,-.16);
  b.surface('plastic',0x3c4041,2.44,.989,deskZ+.097,.247,.017,.399,0,-.16);
  b.surface('glass',0x829779,2.47,1.003,deskZ-.025,.139,.009,.087,0,-.16);
  b.disk(0x302d28,2.42,1.003,deskZ+.133,.101,.023,.101);
  b.decal?.('bench-meter',2.45,1.004,deskZ+.072,.063,.029,-Math.PI/2,0,-.16);
  if(b.tube)for(const [color,dx,end] of [[0x643a32,-.06,2.93],[0x292c2a,.034,3.04]]){
    const from=[2.45+dx,1.002,deskZ+.29], first=[2.60+dx,.960,deskZ+.322], second=[2.76+dx,.95,deskZ+.221], tip=[end,.944,deskZ+.177];
    for(const [a,c] of [[from,first],[first,second],[second,tip]])b.tube('rubber',color,.011,...a,...c);
    b.tube('galvanized',0x999389,.020,...tip,end+.085,.944,deskZ+.164);
  }

  b.surface('powder',0x586952,3.59,.99,deskZ+.18,.291,.129,.258);
  b.surface('galvanized',0x8d9993,3.60,1.083,deskZ+.173,.409,.046,.258);
  b.surface('rubber',0x2d332c,3.59,1.117,deskZ+.177,.261,.029,.219);
  carton(b,2.62,.245,deskZ,.78,.31,.51);
  carton(b,3.47,.245,deskZ,.56,.27,.54);
  carton(b,.01,.245,deskZ,.64,.21,.53);
}
function storageShelf(b,back){
  const x=-2.84,z=back+.53;
  for(let i=0;i<4;i++){
    b.surface('plastic',[0x923f32,0xc7994e,0x356a77,0x555f60][i],x-.66+i*.213,.925,z,.17,.247,.25);
    b.surface('plastic',0x222525,x-.66+i*.213,.925+.139,z,.09,.031,.13);
    b.surface('paint',0xede0bc,x-.66+i*.213,.923,z+.128,.12,.068,.012);
  }
  for(const y of [.14,.59,1.08,1.61,2.12])b.surface('galvanized',0x79796e,x,y,z,1.92,.058,.74);
  for(const dx of [-.90,.90])for(const dz of [-.33,.33]){
    b.surface('powder',0x66685e,x+dx,1.15,z+dz,.052,2.25,.056);
  }
  carton(b,-3.32,.17,z,.62,.31,.51);
  carton(b,-2.58,.17,z,.60,.34,.53);
  carton(b,-2.60,1.11,z,.76,.32,.51);
  carton(b,-3.40,1.64,z,.53,.27,.50);
  b.surface('plastic',0x5b6255,-3.25,.70,z,.75,.22,.55);
  b.surface('powder',0x65594e,-2.44,1.72,z,.64,.22,.54);
  b.surface('plastic',0x545e57,-2.60,2.17,z,.73,.113,.54);
}

function carton(b,x,y,z,w,h,d){
  b.surface('cardboard',0xaa8860,x,y+h/2,z,w,h,d);
  b.surface('cardboard',0x776451,x,y+h,z,w*.98,.014,d*.98);
  b.surface('plastic',0xad9974,x,y+h+.009,z,.036,.006,d);
  b.surface('plastic',0xcdc2a7,x+w*.22,y+h*.63,z+d*.501,w*.30,h*.23,.005);
}

function roofAndService(b,back,left,{width,depth,standard}){
  const sidePositions=standard?[-3.67,-.83,2.15]:[-depth*.333,-depth*.075,depth*.195];
  b.surface('powder',0xa1a8a4,0,1.55,back,width-.24,3.1,.22);
  b.surface('powder',0x949e9c,left,1.55,-.15,.22,3.1,depth-.69);
  b.surface('rubber',0x4b5352,0,.095,back+.142,width-.42,.17,.071);
  b.surface('rubber',0x4b5352,left+.143,.095,-.17,.071,.17,depth-.77);
  b.surface('galvanized',0x737e83,0,3.07,back,width-.21,.15,.45);
  b.surface('galvanized',0x737e83,left,3.07,-.22,.42,.15,depth-.64);
  const rearSeams=standard?10:Math.max(5,Math.round(width/1.17));
  const sideSeams=standard?9:Math.max(4,Math.round(depth/1.17));
  for(let col=0;col<rearSeams;col++){
    const x=standard?-5.24+col*1.165:(col+.5-rearSeams*.5)*(width-.35)/rearSeams;
    b.box(0x667376,x,1.36,back+.111,.017,2.68,.028);
  }
  for(let n=0;n<sideSeams;n++){
    const z=standard?-4.72+n*1.171:(n+.5-sideSeams*.5)*(depth-.65)/sideSeams-.14;
    b.box(0x667376,left+.113,1.36,z,.024,2.70,.022);
  }
  const doorX=width/2-2.32;
  b.surface('powder',0x535f60,doorX,1.093,back+.149,1.199,2.191,.062);
  b.surface('powder',0x505a5a,doorX,1.09,back+.16,1.14,2.16,.068);
  b.surface('powder',0x687476,doorX,1.077,back+.204,.985,2.10,.045);
  b.surface('glass',0x6f8489,doorX-.15,1.58,back+.23,.203,.482,.017);
  b.surface('powder',0x616f71,doorX-.15,1.58,back+.237,.237,.024,.021);
  b.surface('galvanized',0x929e9d,doorX+.291,1.002,back+.246,.135,.034,.065);
  b.surface('brushed',0xa2abaa,doorX,.157,back+.230,.923,.174,.017);
  for(const y of [.341,1.675]){
    b.surface('powder',0x414f51,doorX-.516,y,back+.224,.041,.134,.034);
    b.surface('brushed',0x808a8b,doorX-.498,y,back+.246,.018,.117,.020);
  }
  b.surface('rubber',0x455353,doorX-.15,1.334,back+.241,.222,.018,.009);
  b.surface('rubber',0x455353,doorX-.15,1.825,back+.241,.222,.018,.009);
  b.surface('plastic',0x444e4b,doorX+.622,1.10,back+.166,.111,.170,.026);
  b.led(0x9fb391,doorX+.622,1.135,back+.183,.043,.018,.008);
  b.surface('galvanized',0xafb6b0,doorX,2.31,back+.18,.525,.13,.06);
  b.led(0xc8d7b5,doorX,2.315,back+.213,.46,.085,.008);
  b.surface('galvanized',0x929b99,.1,2.71,back+.49,width-1.32,.34,.39);
  // Scale cues are repeated at panel joints, not spread as decorative clutter.
  for(const x of [-width*.402,-width*.30,-width*.195]){
    b.surface('powder',0x89938e,x,.675,back+.133,.68,.66,.054);
    b.surface('powder',0x737e79,x,.675,back+.169,.629,.606,.020);
    b.surface('brushed',0x8e9993,x+.24,.675,back+.185,.041,.141,.024);
    for(const dy of [-.214,-.246,-.278])b.surface('grille',0x4d5652,x,.675+dy,back+.181,.445,.012,.007);
  }
  for(let i=0;i<rearSeams;i++){
    const x=standard?-4.95+i*1.106:(i+.5-rearSeams*.5)*(width-.94)/rearSeams+.03;
    b.surface('galvanized',0x747e81,x,2.71,back+.49,.025,.37,.43);
  }
  for(const x of (standard?[-3.69,-.40,2.83]:[-width*.308,-.40,width*.236])){
    b.surface('powder',0x5a676c,x,2.66,back+.704,1.17,.143,.029);
    for(let i=-6;i<=6;i++)b.box(0x809092,x+i*.082,2.66,back+.722,.027,.090,.012);
  }
  ladderTray(b,0,2.97,back+.81,width-1.38);
  for(const x of (standard?[-3.67,-.29,3.07]:[-width*.305,-.29,width*.256]))stripLight(b,x,2.98,back+.90,1.66,0xe1eff8);
  for(const z of sidePositions){
    b.surface('galvanized',0x727d7b,left+.325,2.81,z,.291,.30,.81);
    b.surface('powder',0x657478,left+.309,2.68,z,.26,.027,.725);
  }
}

function ladderTray(b,x,y,z,len){
  for(const edge of [-.205,.205])b.surface('galvanized',0x7d8b8b,x,y,z+edge,len,.073,.040);
  for(let k=0;k<28;k++)b.surface('galvanized',0x849294,x+(k-13.5)*len/29,y-.019,z,.036,.026,.397);
  for(const [i,tint] of [0x526266,0x545756,0x6e6253].entries()){
    b.surface('rubber',tint,x,y+.006,z+(i-1)*.067,len-.125,.031,.037);
  }
}

function padMarkers(b,slots,hall){
  for(const [x,z] of slots){
    if(!hall){
      b.surface('rubber',0x454947,x,.036,z,1.83,.061,1.31);
      b.surface('powder',0x515951,x,.070,z,1.66,.018,1.16);
    }else{
      b.surface('powder',0x717d7d,x,.014,z,1.33,.031,1.18);
      b.surface('powder',0x535f60,x,.037,z,1.28,.038,1.12);
      for(const wx of [-.53,.53])for(const wz of [-.43,.43]){
        b.disk(0x9ca6a2,x+wx,.058,z+wz,.066,.009,.066);
      }
    }
    b.surface('rubber',0x333b37,x,.021,z+.824,.64,.032,.198);
  }
}

export function createInterior(stage,roomNumber,slots,{parts,label,layout,place=(_,draw)=>draw(),cart}){
  const hall=stage>0, measures=hall?hallMeasures(layout):{width:10,depth:8,standard:false};
  const {width,depth,standard}=measures;
  const b=parts();
  if(!b.surface)b.surface=(_,color,...dims)=>b.box(color,...dims);
  const back=wallBack(depth),left=wallLeft(width);
  const lanes=hall?hallAisles(slots,depth,standard):null;
  base(b,width,depth);
  if(hall){
    tileFloor(b,slots,measures,lanes);
    roofAndService(b,back,left,measures);
    // Wall status board and patch leads.
    const cx=width*.32;
    b.surface('powder',0x202c33,cx,1.62,back+.128,1.58,.85,.063);
    for(let i=0;i<8;i++){
      const x=cx-.63+i*.18;
      b.surface('plastic',0x586776,x,1.8,back+.172,.14,.31,.04);
      for(let j=0;j<3;j++)b.led(i%3===0?0xe9a44f:0x59ddba,x,1.88-j*.08,back+.2,.08,.026,.015);
      b.tube?.('rubber',i%2?0x4c83a6:0xbca35d,.021,x,1.62,back+.2,x+.06,1.29,back+.24);
    }
    if(cart)place('cart',()=>serviceCart(b),b);
  }else{
    garageFloor(b);
    garageWalls(b,back,left);
    place('bench',()=>workshop(b,back),b);
    place('shelf',()=>storageShelf(b,back),b);
  }
  padMarkers(b,slots,hall);
  if(hall){
    const scuffs=standard?lanes.scuffs:lanes.supply.slice(0,2).map((z,i)=>[(i===0?-.58:width*.24),z,.82,.32,i===0?-.10:.12]);
    for(const [x,z,w,d,rotation] of scuffs)b.decal?.('floor-scuffs',x,.016,z,w,d,-Math.PI/2,0,rotation);
  }else{
    b.decal?.('floor-scuffs',1.73,.019,-2.61,1.39,.53,-Math.PI/2,0,.15);
    b.decal?.('floor-scuffs',-.55,.019,3.11,1.26,.59,-Math.PI/2,0,-.24);
  }
  const group=b.build();
  group.add(label(hall?'ЗАЛ / '+String(Math.max(1,roomNumber)).padStart(2,'0'):'МАСТЕРСКАЯ',hall?1.62:2.30,
    hall?(standard?1.84:width*.153):1.55,hall?2.20:2.34,back+.150));
  for(let i=0;i<slots.length;i++){
    const [x,z]=slots[i];
    group.add(label(String(i+1).padStart(2,'0'),.58,x,.039,z+.825,true,158));
  }
  if(hall&&standard){
    group.add(label('ПОДАЧА ВОЗДУХА',1.50,3.81,.015,3.20,true,92));
    group.add(label('ВОЗВРАТ ВОЗДУХА',1.50,3.81,.015,.69,true,92));
  }else if(hall){
    const x=width/2-1.15;
    for(const z of lanes.supply)group.add(label('ПОДАЧА ВОЗДУХА',1.39,x,.015,z-.21,true,92));
    for(const z of lanes.return)group.add(label('ВОЗВРАТ ВОЗДУХА',1.39,x,.015,z-.19,true,92));
  }
  return group;
}

export function createCeiling(stage,{parts,layout}){
  const hall=stage>0;
  const {width:w,depth:d,standard}=hall?hallMeasures(layout):{width:10,depth:8,standard:false};
  const ceiling=hall?3.37:3.09;
  const bars=hall?(standard?[-3.65,-1.7,.74,3.07]:[-.332,-.155,.067,.279].map(r=>r*d)):[-2.2,.25,2.4];
  const b=parts();
  b.surface('paint',hall?0xa9aea9:0xa69b85,0,ceiling,0,w,.09,d);
  b.surface('paint',hall?0xa3a9a7:0xb8a78d,w/2-.15,ceiling/2,0,.165,ceiling,d);
  b.surface('paint',hall?0x9ca5a3:0xa69883,0,ceiling/2,d/2-.105,w,ceiling,.16);
  b.surface('rubber',hall?0x46534f:0x505045,w/2-.25,.105,0,.06,.17,d-.12);
  for(const z of bars){
    b.surface('galvanized',0x727975,0,ceiling-.12,z,w-.3,.14,.12);
    for(const x of [-w*.28,w*.28]){
      b.surface('powder',0x78827f,x,ceiling-.15,z,.05,.22,.05);
      const tint=hall?0xe5f2fb:0xffe6c6;
      stripLight(b,x,ceiling-.22,z,1.78,tint);
    }
  }
  if(hall){
    const side=w/2-1.38;
    for(const dx of [-.204,.204])b.surface('galvanized',0x948263,side+dx,3.05,0,.048,.077,d-.62);
    const rungs=standard?24:Math.max(10,Math.round((d-.82)/.43));
    for(let i=0;i<rungs;i++)b.surface('galvanized',0xa59c79,side,3.019,standard?-4.95+i*.43:(i-(rungs-1)/2)*(d-.98)/rungs,.406,.024,.052);
    for(const dx of [-.129,-.042,.045,.138])b.surface('rubber',dx<0?0x605a4d:0x4c5654,side+dx,3.053,.04,.031,.034,d-1.04);
    for(const z of bars){
      for(const dx of [-.21,.21]) {
        b.tube?.('galvanized',0xa7aaa0,.024,side+dx,3.029,z,side+dx,ceiling-.022,z);
      }
      b.surface('powder',0x596760,side,2.995,z,.513,.038,.077);
      for(const dx of [-.14,.14])b.surface('powder',0xb7a058,side+dx,3.083,z,.043,.029,.052);
    }
    const branchZ=-d*.24;
    const branchLength=side+w*.31;
    const branchX=(side-w*.31)*.5;
    ladderTray(b,branchX,3.11,branchZ,branchLength);
    for(const x of [-w*.28,-w*.025,w*.25]){
      for(const dz of [-.202,.202])b.tube?.('galvanized',0xaaa79a,.020,x,3.107,branchZ+dz,x,ceiling-.026,branchZ+dz);
    }
    for(const x of [-w*.205,w*.205]){
      b.surface('galvanized',0x6d7777,x,3.06,0,.31,.29,d-.57);
      for(const z of (standard?[-3.8,-1.2,1.32,3.86]:[-.346,-.109,.12,.351].map(r=>r*d))){
        b.surface('powder',0x7f8882,x,2.895,z,.37,.025,.59);
        b.surface('grille',0x515e5c,x,2.878,z,.267,.011,.44);
      }
    }
  }else{
    for(const y of [.39,.69,.99,1.29,1.59,1.89,2.19,2.49]){
      b.surface('galvanized',0x8e8d7e,-1.2,y,d/2-.202,4.28,.25,.07);
      b.surface('powder',0x6a6e64,-1.2,y-.139,d/2-.249,4.28,.022,.023);
    }
    for(const x of [-3.37,.96])b.surface('rubber',0x585a51,x,1.43,d/2-.245,.06,2.61,.12);
  }
  return b.build();
}

function serviceCart(b){
  for(const x of [-.399,.399])for(const z of [-.24,.24]){
    b.disk(0x192331,x,.085,z,.15,.062,.15,Math.PI/2);
    b.surface('galvanized',0x8798a0,x,.5,z,.04,.79,.04);
  }
  for(const y of [.205,.55,.88]){
    b.surface('powder',0x236581,0,y,0,.92,.063,.612);
    b.surface('powder',0x388dab,0,y+.045,.29,.92,.09,.03);
  }
  for(const x of [-.21,.21])carton(b,x,.237,0,.36,.205,.41);
  b.surface('plastic',0x2a343b,0,.64,0,.66,.114,.45);
  b.surface('powder',0xe99936,-.14,.962,0,.48,.096,.32);
  b.surface('rubber',0x292f33,-.14,1.018,0,.21,.02,.048);
}
