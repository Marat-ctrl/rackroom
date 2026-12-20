import {platformParts} from './platform-parts.mjs';

const round=(value,digits=0)=>Number(value.toFixed(digits));
const freezePart=(part,visual)=>Object.freeze({...part,visual:Object.freeze(visual)});
const code=(index)=>String(index+1).padStart(2,'0');

const gpuCoolers=[
  {name:'blower',fans:1,depth:190,height:38},
  {name:'dual-axial',fans:2,depth:211,height:38},
  {name:'triple-axial',fans:3,depth:268,height:56},
  {name:'passive-duct',fans:0,depth:184,height:37},
  {name:'low-profile',fans:1,depth:121,height:18}
];
// Each family starts with a different PCB, memory bus and workload target.
const gpuFamilies=[
  ['Vector','inference',3,4,0,4,.72,3.8,46],
  ['Sparrow','entry',4,8,0,4,.62,5.1,51],
  ['Keel','mixed',1,12,0,4,1.08,8.5,85],
  ['Tern','mining',1,6,0,3,.78,11,101],
  ['Silt','efficiency',4,4,0,3,.54,3.9,36],
  ['Hatch','inference',0,12,1,4,1.79,7.8,123],
  ['Finch','memory',3,20,1,4,1.63,8.1,119],
  ['Trace','mixed',1,16,1,4,2.1,13.2,138],
  ['Bridle','training',2,16,1,4,2.71,12.4,197],
  ['Morrow','mining',2,12,1,4,1.71,22.3,207],
  ['Pylon','memory',0,32,2,5,3.11,14.2,169],
  ['Prism','training',2,32,2,5,4.21,17.4,239],
  ['Ledger','inference',3,24,2,5,3.43,9.3,154],
  ['Floe','training',2,40,2,5,4.89,20.2,268],
];
const gpuProfiles=[
  {name:'E',compute:.86,rate:.90,watts:.81,sink:0},
  {name:'S',compute:1,rate:1,watts:1,sink:1},
  {name:'X',compute:1.12,rate:1.08,watts:1.16,sink:2},
];
const gpuCards=gpuFamilies.flatMap(([family,role,style,baseVram,level,pcie,baseCompute,baseRate,baseWatts],f)=>{
  const cooler=gpuCoolers[style], slots=style===4?1:style===2?3:2;
  const memories=baseVram===6?[6,8,10,12,16]:[0,1,2,3,4].map(bin=>baseVram+bin*(baseVram<=8?2:baseVram<=16?4:8));
  return memories.flatMap((vram,bin)=>gpuProfiles.map((profile,p)=>{
    const watts=Math.min(style===4?72:style===3?220:425,round(baseWatts*profile.watts+bin*(style===4?3.5:style===3?9:13)));
    const lanes=role==='mining'||style===4?4:level===0||style===3?8:16;
    const connectors=Math.max(0,Math.ceil((watts-75)/150));
    const compute=round(baseCompute*(1+bin*.126)*profile.compute,3);
    const rate=round(baseRate*(1+bin*(role==='mining'?.124:.071))*profile.rate,2);
    const lengthMm=cooler.depth+[0,4,10,19,30][bin]+profile.sink*(style===4?4:8)+f%4*3;
    const sku=family.toUpperCase().slice(0,3)+'-'+vram+profile.name;
    return freezePart({
      id:'gpu-nx-'+family.toLowerCase()+'-'+code(bin*3+p),category:'gpu',kind:'gpu',sku,name:family+' '+sku,
      family:family.toLowerCase(),series:family,role,level,watts,kw:watts/1000,heat:round(watts*.97/1000,4),
      cooling:cooler.name,lanes,pcie,slots,vram,compute,rate,lengthMm,connectors,
      price:round(27+vram*(4+level*.9)+compute*26+rate*1.6+watts*.29),
    },{
      width:style===4?69:108+f%4*3,depth:lengthMm,height:cooler.height+profile.sink*(style===4?1:2),
      style,layout:f*4+p,cells:cooler.fans,ports:role==='training'||style===3?0:role==='mining'?1:2+bin%2,
      vents:3+bin+profile.sink,ribs:3+f%4+bin,offset:[0,2,5,9,14][bin],
    });
  }));
});

const cpuFamilies=[
  ['Песок','M3','DDR3',0,0,[2,3,4,5,6],1.90,30,.19,16,26],
  ['Глина','M3','DDR3',0,0,[2,3,4,5,6],2.20,31,.22,16,32],
  ['Уголь','M4','DDR4',0,0,[2,4,6,8,10],2.62,34,.24,16,45],
  ['Берег','M4','DDR4',0,0,[4,6,8,10,12],2.87,39,.27,16,55],
  ['Срез','M5','DDR5',0,0,[4,6,8,12,16],3.02,47,.30,24,70],
  ['Ковка','M5','DDR5',0,0,[6,8,10,12,16],3.30,49,.33,24,83],
  ['Ясень','T4','DDR4',1,1,[6,8,12,16,24],2.25,69,.31,40,102],
  ['Полюс','T4','DDR4',1,1,[8,10,14,18,24],2.51,72,.32,40,124],
  ['Галс','T5','DDR5',1,1,[8,12,16,24,32],2.44,82,.37,64,151],
  ['Орбита','T5','DDR5',1,1,[12,16,20,28,40],2.63,88,.40,64,177],
  ['Вектор','R5','DDR5',2,2,[24,36,48,64,96],1.88,128,.44,96,330],
];
const cpuProfiles=[
  {name:'E',clock:-.22,boost:.35,power:.79},
  {name:'S',clock:0,boost:.53,power:1},
  {name:'X',clock:.26,boost:.71,power:1.14},
];
const cpuPackages={M3:[37.5,37.5],M4:[40,40],M5:[40,45],T4:[56,48],T5:[60,55],R5:[72,66]};
const cpus=cpuFamilies.flatMap(([family,socket,memory,level,style,coreTiers,baseClock,basePower,ipc,lanes,basePrice],f)=>
  coreTiers.flatMap((cores,bin)=>cpuProfiles.map((profile,p)=>{
    const socketIdx=f%2, packageSize=cpuPackages[socket], ecc=style>0;
    const clockGhz=round(baseClock+profile.clock-bin*(style===2?.07:.035),2);
    const boostGhz=round(clockGhz+profile.boost-(style===2?.07:0),2);
    const tdp=round((basePower+bin*(style===2?43:style===1?25:socket==='M3'?7:socket==='M4'?11:17))*profile.power);
    const suffix=cores+' '+profile.name;
    return freezePart({
      id:'cpu-nx-'+socket.toLowerCase()+'-'+socketIdx+'-'+code(bin*3+p),category:'cpu',name:family+' '+suffix,
      family,socket,memory,ecc,level,cores,threads:cores*(style||socket!=='M3'&&bin>=2?2:1),clockGhz,boostGhz,tdp,
      lanes,efficiency:round(ipc*(1-bin*.027)*(p===0?1.12:p===2?.91:1),3),
      price:round(basePrice+cores*(4+3*level)+boostGhz*9+tdp*.25),
    },{
      width:packageSize[0],depth:packageSize[1],height:style===2?4.7:style===1?3.8:3,
      style,layout:f*4+p,cells:style===2?3+bin*2:style===1?2+bin:1+Math.floor(bin*.6),ports:0,
      vents:2+style+socketIdx,ribs:2+p+bin,offset:bin*.65+socketIdx*.32,
    });
  }))
);

const ramFamilies=[
  ['Дуб','DDR3',false,0,2,0,[1,2,4,4,4],[1,1,1,2,4],1066,11],
  ['Липа','DDR3',false,0,2,1,[1,2,2,2,4],[4,2,3,4,3],1333,13],
  ['Гранат','DDR4',false,0,4,0,[1,2,4,4,4],[1,1,1,2,4],2133,16],
  ['Гнейс','DDR4',false,0,4,1,[1,2,2,4,4],[1,1,2,4,8],2666,20],
  ['Туя','DDR4',false,0,4,2,[1,2,2,4,4],[1,2,4,4,8],3066,24],
  ['Карст','DDR4',true,1,8,4,[1,2,4,4,8],[1,1,1,2,4],2133,29],
  ['Пихта','DDR4',true,1,8,4,[1,2,4,4,8],[1,2,2,4,8],2533,34],
  ['Мел','DDR5',false,0,8,0,[1,2,4,4,4],[1,1,1,2,4],4000,26],
  ['Сланец','DDR5',false,0,8,1,[1,2,2,4,4],[2,2,4,4,6],4600,31],
  ['Иней','DDR5',false,1,12,3,[1,2,2,4,4],[1,1,2,2,4],5200,38],
  ['Диабаз','DDR5',true,1,16,4,[1,2,4,4,8],[1,1,2,4,4],4000,49],
  ['Полевой шпат','DDR5',true,1,24,4,[1,2,4,4,8],[1,1,2,4,4],5000,63],
  ['Базальт','DDR5',true,2,32,4,[1,2,4,4,8],[1,2,2,4,4],5600,78],
];
const ramSpeed={
  DDR3:[800,1066,1333,1600,1866,2133,2400],
  DDR4:[1866,2133,2400,2533,2666,2800,2933,3000,3066,3200,3333,3466,3600,3733,3866,4000,4133],
  DDR5:[3600,3800,4000,4200,4400,4600,4800,5000,5200,5400,5600,5800,6000,6200,6400,6600,6800,7200],
};
const ramKey=({memory,gb,modules,speed,ecc})=>[memory,gb,modules,speed,ecc].join('|');
const occupiedRam=new Set(platformParts.filter(part=>part.category==='ram').map(ramKey));
function selectMemorySpeed(memory,gb,modules,ecc,base,p){
  const pool=ramSpeed[memory], preferred=pool[pool.indexOf(base)+p];
  const sortByNear=(a,b)=>Math.abs(a-preferred)-Math.abs(b-preferred)||a-b;
  const speed=[...pool].sort(sortByNear).find(speed=>!occupiedRam.has(ramKey({memory,gb,modules,speed,ecc})));
  if(speed===undefined)throw new Error('Memory speed options exhausted for '+[memory,gb,modules,ecc].join('/'));
  occupiedRam.add(ramKey({memory,gb,modules,speed,ecc}));
  return speed;
}
const memory=ramFamilies.flatMap(([family,memory,ecc,level,width,style,moduleTiers,densityTiers,baseSpeed,price],f)=>
  moduleTiers.flatMap((modules,bin)=>[0,1,2].map(p=>{
    const gbPerModule=width*densityTiers[bin], gb=gbPerModule*modules;
    const options=ramSpeed[memory];
    const speed=selectMemorySpeed(memory,gb,modules,ecc,baseSpeed,p);
    return freezePart({
      id:'ram-nx-'+f+'-'+code(bin*3+p),category:'ram',name:family+' '+modules+'×'+gbPerModule+' ГБ '+speed,
      family,memory,ecc,level,gb,modules,speed,
      watts:round(modules*(1.15+width*.057+(ecc?.8:0)+densityTiers[bin]*.18+p*.24),1),
      price:round(modules*(price*.6+gbPerModule*(memory==='DDR3'?2.6:1.6)+(speed-options[0])*.014)),
    },{
      width:133.35,depth:1.5+(style===0?0:1.2+style*.46+p*.35),
      height:[30,32,37,44,31][style]+(style===0?0:p*.65),
      style,layout:f*4+p,cells:Math.min(18,4+densityTiers[bin]*2+(ecc?2:0)),ports:0,
      vents:style===0||style===4?0:4+p*2,ribs:3+bin+(style===3?3:0),offset:bin*.9+(memory==='DDR5'?2:0),
    });
  }))
);

const driveFamilies=[
  ['SpindleAir','capacity','hdd','sata','2.5',0,0,0,[500,750,1000,1500,2000],116,106,.080,120,3.1,23],
  ['PlatterVault','capacity','hdd','sata','3.5',0,1,0,[2000,3000,4000,6000,8000],174,159,.091,160,6.2,47],
  ['HeliumBay','capacity','hdd','sata','3.5',1,1,0,[8000,10000,12000,16000,22000],240,223,.097,260,8,107],
  ['ShelfFlash','entry','ssd','sata','2.5',0,2,0,[240,480,960,1920,3840],467,359,54,102,2.2,27],
  ['RackFlash','endurance','ssd','sata','2.5',1,2,0,[480,960,1920,3840,7680],481,399,67,280,2.9,46],
  ['Needle','entry','ssd','nvme','m2',0,3,3,[256,512,1024,2048,4096],2220,1550,212,182,2.8,34],
  ['Ribbon','balanced','ssd','nvme','m2',1,4,4,[512,1024,2048,4096,8192],4500,3700,453,409,4.5,72],
  ['Ingot','endurance','ssd','nvme','u2',2,5,5,[1600,3200,6400,12800,15360],7990,6035,903,1960,10.1,271],
  ['BulkDock','capacity','ssd','nvme','u2',2,5,4,[1920,3840,7680,15360,30720],4810,3500,591,1130,8.3,218],
];
const driveTypes=[
  {name:'Eco',read:.92,write:.89,iops:.86,endurance:.89,watts:.79},
  {name:'Std',read:1,write:1,iops:1,endurance:1,watts:1},
  {name:'Pro',read:1.08,write:1.15,iops:1.19,endurance:1.29,watts:1.13},
];
const drives=driveFamilies.flatMap(([family,role,media,bus,formFactor,level,style,pcie,sizes,baseRead,baseWrite,baseIOPS,baseCycles,basePower,basePrice],f)=>
  sizes.flatMap((capacity,bin)=>driveTypes.map((profile,p)=>{
    const solid=media==='ssd', limit=bus==='sata'?560:pcie===3?3500:pcie===4?7450:14100;
    const read=Math.min(limit,round(baseRead*profile.read*(1+bin*(solid?.043:.034))));
    const write=Math.min(read,limit-13,round(baseWrite*profile.write*(1+bin*(solid?.047:.031))));
    const iops=round(baseIOPS*profile.iops*(1+bin*(solid?.093:.037)),3);
    const watts=round((basePower+bin*(solid?.55:.35))*profile.watts,1);
    const endurance=round(baseCycles*profile.endurance*(1+bin*(solid?.6:.21)));
    const width=formFactor==='3.5'?101.6:formFactor==='m2'?22:69.85;
    const depth=formFactor==='3.5'?147:formFactor==='m2'?(style===3?[42,60,80,80,80][bin]:[80,80,80,110,110][bin]):100;
    const height=style===0?(bin>2?9.5:7):style===1?26.1:style===2?7:style===3?2.45:style===4?4+p*1.1:15;
    const label=family+' '+profile.name+' · '+capacity+' ГБ';
    return freezePart({
      id:'drive-nx-'+family.toLowerCase()+'-'+code(bin*3+p),category:'drive',kind:'drive',sku:family+' '+profile.name,name:label,
      family:family.toLowerCase(),series:family,role,media,interface:bus,formFactor,level,pcie,lanes:bus==='sata'?0:4,
      kw:watts/1000,watts,heat:round(watts*(solid?.92:.77)/1000,4),capacity,read,write,iops,endurance,
      price:round(basePrice+capacity*(solid?(style===5?.033:.038):.015)+read*.004+iops*.06+endurance*.012),
    },{
      width,depth,height,style,layout:f*4+p,cells:solid?2+bin:1+bin,ports:bus==='sata'?2:1,
      vents:style===4||style===5?4+bin+p:0,ribs:3+f%3+p+bin,offset:bin*1.35+p*.5,
    });
  }))
);

export const extraComputePilot=Object.freeze([gpuCards,cpus,memory,drives].flatMap(parts=>
  [0,16,32,48,64].map(index=>parts[index])));
export const extraCompute=Object.freeze([...gpuCards,...cpus,...memory,...drives]);
