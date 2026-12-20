const round=(n,d=0)=>Number(n.toFixed(d));
const named=(category,id,name,price,level,family,spec)=>Object.freeze({category,id,name,price,level,family,...spec});
const stages=[
  {id:'m4',family:'Кремень',socket:'M4',memory:'DDR4',form:'mATX',level:0,cores:[2,4,6,8,10],tdp:[28,39,52,68,88],lanes:16,clock:2.6,price:42,cap:128},
  {id:'m5',family:'Ярус',socket:'M5',memory:'DDR5',form:'ATX',level:0,cores:[4,6,8,12,16],tdp:[35,53,71,99,125],lanes:24,clock:2.9,price:70,cap:192},
  {id:'t4',family:'Створ',socket:'T4',memory:'DDR4',form:'ATX',level:1,cores:[6,8,12,16,24],tdp:[52,70,95,124,165],lanes:40,clock:2.3,price:104,cap:512},
  {id:'t5',family:'Кедр',socket:'T5',memory:'DDR5',form:'E-ATX',level:1,cores:[8,12,16,24,32],tdp:[65,82,117,166,210],lanes:64,clock:2.45,price:153,cap:768},
  {id:'r5',family:'Подъём',socket:'R5',memory:'DDR5',form:'E-ATX',level:2,cores:[24,32,48,64,96],tdp:[118,149,198,251,326],lanes:96,clock:1.75,price:325,cap:1024}
];

const budget={...stages[0],id:'m3',family:'Клин',socket:'M3',memory:'DDR3',clock:2.05,price:29,cap:32};

const cpuProfiles=[
  {id:'e',name:'E',clock:-.22,boost:.5,power:.78,price:.89},
  {id:'s',name:'S',clock:0,boost:.72,power:1,price:1},
  {id:'x',name:'X',clock:.24,boost:1.05,power:1.18,price:1.19}
];
const cpus=stages.flatMap(platform=>platform.cores.flatMap((cores,index)=>cpuProfiles.map(profile=>{
  const stage=platform.id==='m4'&&[2,6].includes(cores)?budget:platform;
  const clockGhz=round(stage.clock+profile.clock-index*.055,2), tdp=round(stage.tdp[index]*profile.power);
  return named('cpu','cpu-'+stage.id+'-'+cores+profile.id,stage.family+' '+cores+' '+profile.name,
    round((stage.price+index*(stage.price*.32+8))*profile.price),stage.level,stage.family,{
      socket:stage.socket,cores,threads:cores*(stage.level||index>=2?2:1),clockGhz,
      boostGhz:round(clockGhz+profile.boost,2),tdp,efficiency:round(cores*clockGhz/tdp,3),
      lanes:stage.lanes,memory:stage.memory,ecc:stage.level>0
    });
})));

const boardProfiles=[
  {id:'mini',name:'Мини',gpu:1,drive:1,sata:2,ram:2,power:.53},
  {id:'base',name:'Базовая',gpu:1,drive:2,sata:4,ram:2,power:.69},
  {id:'io',name:'I/O',gpu:2,drive:3,sata:5,ram:4,power:.78},
  {id:'plus',name:'Плюс',gpu:2,drive:4,sata:6,ram:4,power:.92},
  {id:'multi',name:'Multi',gpu:3,drive:3,sata:6,ram:4,power:1.01},
  {id:'work',name:'Рабочая',gpu:4,drive:5,sata:8,ram:4,power:1.19}
];
const boards=stages.flatMap((family,platform)=>boardProfiles.map((profile,index)=>{
  const stage=family.id==='m4'&&[0,2].includes(index)?budget:family;
  const model=stage===budget&&index===2?{...profile,id:'base',name:'Базовая',drive:0,power:.88}:profile;
  const enterprise=stage.level===2;
  const formFactor=platform<3&&index===0?'ITX':platform===0&&index>=4?'ATX':stage.form;
  const ramSlots=Math.min(8,model.ram*(stage.level>0&&index>=3?2:1));
  return named('board','board-'+stage.id+'-'+model.id,stage.family+' '+model.name,
    (stage===budget?31:45)+stage.level*56+platform*13+index*(stage===budget?8:17),stage.level,stage.family,{
      socket:stage.socket,memory:stage.memory,ramSlots,maxRamGb:stage.cap*ramSlots/(stage.level?8:4),
      ecc:stage.level>0,gpuSlots:enterprise?model.gpu+1:model.gpu,driveSlots:model.drive+(enterprise?2:0),
      nvmeSlots:model.drive+(enterprise?2:0),sataPorts:model.sata+(enterprise?2:0),pcieLanes:stage.lanes,
      lanes:stage.lanes,formFactor,cpuTdp:round(stage.tdp.at(-1)*model.power),watts:18+platform*8+index*3
    });
}));

const memoryLines=[
  {id:'b3',family:'Береста',memory:'DDR3',level:0,speed:1066,width:2,ecc:false,price:11},
  {id:'o4',family:'Орешник',memory:'DDR4',level:0,speed:2666,width:8,ecc:false,price:28},
  {id:'b5',family:'Слюда',memory:'DDR5',level:0,speed:4000,width:16,ecc:false,price:39},
  {id:'e4',family:'Брус',memory:'DDR4',level:1,speed:2400,width:16,ecc:true,price:56},
  {id:'e5',family:'Кварц',memory:'DDR5',level:1,speed:4400,width:24,ecc:true,price:72}
];
const kitSlots=[[1,1],[1,2],[1,4],[2,1],[2,2],[2,4],[4,1],[4,2],[4,4],[8,1],[8,2],[8,4],[4,3]];
const memory=memoryLines.flatMap(line=>kitSlots.map(([sticks,rank],index)=>{
  const modules=line.memory==='DDR3'?Math.min(4,sticks):sticks;
  const gb=modules*rank*line.width;
  const speed=line.memory==='DDR3'?[1066,1333,1600,1866][index%4]:line.speed+(index%4)*(line.memory==='DDR4'?133:200);
  return named('ram','ram-'+line.id+'-'+(index+1),line.family+' '+modules+'×'+(gb/modules)+' ГБ '+speed,
    round(line.price*modules*(.52+rank*.48)+index*2),line.level,line.family,
    {memory:line.memory,gb,modules,speed,ecc:line.ecc,watts:round(modules*(line.ecc?3.4:2.1)*(.8+rank*.2),1)});
}));

const powerLines=[
  {id:'sfx',family:'Прут',level:0,formFactor:'SFX',watts:[300,375,425,475,525,600],efficiency:.81,price:39},
  {id:'atx',family:'Маяк',level:0,formFactor:'ATX',watts:[450,500,550,650,700,750],efficiency:.82,price:43},
  {id:'atx-plus',family:'Шина',level:1,formFactor:'ATX',watts:[625,725,850,950,1050,1150],efficiency:.875,price:73},
  {id:'rack',family:'Грань',level:2,formFactor:'CRPS',watts:[800,900,1100,1250,1450,1650],efficiency:.88,price:115},
  {id:'dual',family:'Дубль',level:2,formFactor:'CRPS',watts:[1200,1400,1600,1800,2000,2400],efficiency:.905,price:179,redundant:true}
];
const power=powerLines.flatMap(line=>line.watts.map((watts,index)=>{
  return named('psu','psu-'+line.id+'-'+watts,line.family+' '+watts+' Вт',line.price+index*14,line.level,line.family,{
    watts,efficiency:round(line.efficiency+index*.008,3),gpuConnectors:Math.max(1,Math.floor((watts-150)/160)),
    formFactor:line.formFactor,redundant:line.redundant??false
  });
}));

const coolingLines=[
  {id:'low',family:'Уступ',level:0,sockets:['M3','M4','M5'],tdp:[38,49,61,73,87,103,124,151],height:36,price:16,liquid:false},
  {id:'tower',family:'Тяга',level:0,sockets:['M3','M4','M5'],tdp:[87,101,119,135,159,179,201,226],height:118,price:31,liquid:false},
  {id:'dual',family:'Трап',level:1,sockets:['M4','M5','T4','T5'],tdp:[140,169,193,217,243,269,290,324],height:124,price:59,liquid:false},
  {id:'aio',family:'Петля',level:2,sockets:['M5','T4','T5','R5'],tdp:[238,262,285,310,337,369,402,441],height:54,price:94,liquid:true}
];
const cooling=coolingLines.flatMap(line=>line.tdp.map((tdp,index)=>{
  return named('cooling','cool-'+line.id+'-'+tdp,line.family+' '+tdp+' Вт',line.price+index*(line.liquid?14:7),
    line.level,line.family,{sockets:Object.freeze([...line.sockets]),tdp,watts:round((line.liquid?7:2)+index*1.15,1),
      heightMm:line.height+(line.liquid?0:index*(line.id==='low'?2:5)),liquid:line.liquid,
      radiatorMm:line.liquid?[120,140,240,240,280,280,360,360][index]:0
    });
}));

export const platformParts=Object.freeze([...cpus,...memory,...boards,...power,...cooling]);
