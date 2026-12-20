import {platformParts} from './platform-parts.mjs';
import {siteParts} from './site-parts.mjs';

const targets={board:220,psu:180,cooling:180,link:160,case:200};
const freeze=Object.freeze;
const round=(x,places=0)=>Number(x.toFixed(places));
const visual=(width,depth,height,style,layout,cells,ports)=>freeze({width,depth,height,style,layout,cells,ports});
const part=(category,id,name,family,price,level,geometry,spec)=>freeze({
  category,id:`${category}-v26-${id}`,name,family,price:round(price),level,visual:geometry,...spec
});

const platforms=[
  ['M3','DDR3',0,16,16,56,95],['M4','DDR4',0,16,32,49,105],['M5','DDR5',0,24,48,65,155],
  ['T4','DDR4',1,40,64,78,185],['T5','DDR5',1,64,96,95,250],['R5','DDR5',2,96,128,150,390]
];
const boardForms=[
  ['ITX',170,170,2,1,1,4],['mATX',244,244,4,2,3,6],['ATX',244,305,4,3,4,8],
  ['E-ATX',305,330,8,4,6,12]
];
const boards=platforms.flatMap(([socket,memory,grade,lanes,cap,base,vrm],si)=>
  boardForms.flatMap(([formFactor,width,depth,slots,gpuMax,nvmeMax,sataMax],fi)=>{
    if(fi===3&&grade<1||socket==='R5'&&fi<2||socket==='M3'&&fi>1) return [];
    return [
      ['Узел',1,1,.6],['Поток',2,1,.76],['Хранилище',1,2,.8],['Расширение',3,1,.93],['Ферма',4,0,1.05]
    ].flatMap(([series,gpu,drives,power],style)=>{
      if(socket==='M3'&&style!==0&&style!==2) return [];
      const gpuSlots=Math.min(gpuMax,gpu);
      const nvmeSlots=Math.min(nvmeMax,Math.max(0,drives+(grade>0?fi-1:0)),Math.floor((lanes-8)/4));
      return [0,1,2].map(revision=>{
        const ramSlots=fi===0||socket==='M3'&&revision===0?2:fi===3&&revision!==1?8:4;
        const maxRamGb=ramSlots*cap*(revision===0?.5:1);
        const sataPorts=Math.min(sataMax,(style===2?4:2)+revision*2+(fi>=2?2:0));
        const cpuTdp=round(vrm*power+revision*7);
        const ecc=grade>0&&(style!==0||revision===2);
        return part('board',`${socket.toLowerCase()}-${fi}-${style}-${revision}`,
          `Контур ${socket} ${formFactor} / ${series} ${revision+1}`,'Контур',
          base+fi*17+gpuSlots*10+nvmeSlots*9+sataPorts*3+ramSlots*3+cpuTdp*.18,
          grade,visual(width,depth,23+si*3+revision*2,style,si*3+revision,ramSlots,sataPorts),
          {socket,memory,ramSlots,maxRamGb,ecc,gpuSlots,driveSlots:nvmeSlots,nvmeSlots,sataPorts,
            pcieLanes:lanes,lanes,formFactor,cpuTdp,watts:round(8+si*6+sataPorts*.7+nvmeSlots*1.1)});
      });
    });
  }));

const psuForms=[
  ['SFX',125,63.5,100,[300,400,500,600,700,800]],
  ['ATX',150,86,140,[450,550,650,750,850,1000,1200,1500]],
  ['CRPS',73.5,40,185,[550,750,900,1100,1300,1600,1800,2200,2400]]
];
const supplies=psuForms.flatMap(([formFactor,width,height,baseDepth,power],fi)=>power.flatMap((watts,wi)=>
  [
    ['Базовый',.82,.67,false,0],['Модульный',.875,.8,false,12],['Тихий',.903,.72,false,20],
    ['Плотный',.925,.94,false,4],['Пик',.882,1,false,24],['Эконом',.944,.82,false,17],
    ['Резерв',.922,.94,true,29],['Резерв Эко',.946,.83,true,37]
  ].flatMap(([series,eff,util,redundant,extraDepth],style)=>{
    if(redundant&&fi!==2||fi===0&&wi>=4&&style===0) return [];
    return [0,1].map(layout=>{
      const gpuConnectors=Math.max(1,Math.floor(((watts-120)/150)*util)-layout);
      const efficiency=round(eff+((wi+fi)%4)*.003-layout*.006+fi*.001,3);
      const level=redundant||watts>=1300?2:watts>=750||efficiency>.91?1:0;
      const depth=baseDepth+extraDepth+(fi===0?0:Math.floor(wi/2)*8)+layout*5;
      return part('psu',`${fi}-${watts}-${style}-${layout}`,
        `Полюс ${formFactor} ${watts} / ${series}${layout?' L':''}`,'Полюс',
        15+watts*.067+(efficiency-.8)*220+(redundant?77:0)+gpuConnectors*4,level,
        visual(redundant?width*2:width,depth,height,style,layout,redundant?2:1,gpuConnectors),
        {watts,efficiency,gpuConnectors,formFactor,redundant});
    });
  })));

const coolerMounts=[
  ['Desktop',['M3','M4','M5'],0],['Current',['M4','M5'],0],['Workstation',['M5','T4','T5'],1],
  ['Server',['T4','T5','R5'],2],['Universal',['M4','M5','T4','T5','R5'],1]
];
const coolerBodies=[
  ['Низкий',false,0,92,91,36,64],['Наклонный',false,0,102,108,52,80],
  ['Верхний поток',false,0,124,112,68,106],['Одна башня',false,0,110,76,108,124],
  ['Башня 120',false,0,125,94,149,154],['Две башни',false,0,139,112,148,181],
  ['Две башни XL',false,0,152,132,161,205],['1U направленный',false,0,83,115,31,76],
  ['2U направленный',false,0,96,138,58,150],['Жидкость 120',true,120,120,153,41,134],
  ['Жидкость 140',true,140,140,171,45,158],['Жидкость 240',true,240,120,274,42,225],
  ['Жидкость 280',true,280,140,314,44,260],['Жидкость 360',true,360,120,397,46,300],
  ['Жидкость 420',true,420,140,460,48,337]
];
const cpuFloor=new Map(platforms.map(([socket])=>[socket,Math.min(...platformParts
  .filter(p=>p.category==='cpu'&&p.socket===socket).map(p=>p.tdp))]));
const coolers=coolerMounts.flatMap(([mount,sockets,grade],mi)=>
  coolerBodies.flatMap(([series,liquid,radiatorMm,width,depth,h,rating],style)=>{
    if(style===7&&grade===0||liquid&&mi===0||radiatorMm>=360&&grade===0) return [];
    return [0,1,2].map(layout=>{
      const heightMm=h+layout*3;
      const tdp=rating+layout*(liquid?24:16)+(grade===2?12:0);
      if(sockets.some(socket=>tdp<cpuFloor.get(socket))) return null;
      const level=Math.max(grade,radiatorMm>=280?2:liquid||tdp>170?1:0);
      const cells=liquid?Math.round(radiatorMm>=140&&radiatorMm%140===0?radiatorMm/140:radiatorMm/120):style===5||style===6?2:1;
      return part('cooling',`${mi}-${style}-${layout}`,
        `Хлад ${mount} / ${series} ${['S','D','H'][layout]}`,'Хлад',
        8+tdp*.23+(liquid?24:0)+layout*6,level,
        visual(width+mi*2,depth+layout*4,heightMm,style,layout*5+mi,cells,liquid?2:0),
        {sockets:freeze([...sockets]),tdp,watts:round((liquid?5.8:1.6)+cells*1.8+layout*1.6,1),
          heightMm,liquid,radiatorMm});
    }).filter(Boolean);
  }));

const linkTypes=[
  ['Медь','network','rj45',[1,2.5,5,10],[1,2,4,8],[]],
  ['Оптика','network','sfp',[1,10],[1,2,4,8],[]],
  ['Оптика25','network','sfp28',[10,25],[1,2,4,8],[]],
  ['Оптика50','network','sfp56',[25,50],[1,2,4],[]],
  ['Магистраль','network','qsfp',[40,50,100],[1,2,4],[]],
  ['Магистраль DD','network','qsfp-dd',[100,200],[1,2],[]],
  ['Массив','storage','mini-sas',[24,48],[1,2,4],['sata','sas']],
  ['Кассета','storage','oculink',[16,32],[2,4,8],['nvme']],
  ['Кассета HD','storage','slimsas',[32,64],[1,2,4],['nvme']]
];
const adapters=linkTypes.flatMap(([series,role,iface,rates,portSizes,driveInterfaces],style)=>
  rates.flatMap((perPortGbps,ri)=>portSizes.flatMap((ports,pi)=>{
    const gbps=ports*perPortGbps;
    return [1,2,4,8,16].filter(lanes=>gbps<=lanes*28.5&&gbps>=(lanes/2)*4&&!(style===6&&lanes<4)).map((pcieLanes,layout)=>{
      const driveBays=role==='network'?0:ports*(style===6?4:style===8?4:1);
      const level=gbps>=100||driveBays>=16?2:gbps>=20||driveBays>=4?1:0;
      const watts=round(2+gbps*.051+ports*(style===0?.65:1.03)+pcieLanes*.26,1);
      return part('link',`${style}-${ri}-${pi}-${pcieLanes}`,
        `Спектр ${series} ${ports}×${perPortGbps} x${pcieLanes}`,'Спектр',
        13+gbps*.67+pcieLanes*3.1+ports*5+driveBays*4,level,
        visual(16+4*Math.max(1,ports/4),68+pcieLanes*6+ri*8,ports>=4?106:70,style,ri*6+layout,pcieLanes,ports),
        {role,interface:iface,ports,perPortGbps,gbps,pcieLanes,watts,idleW:watts,driveBays,
          networkGbps:role==='network'?gbps:0,storageGbps:role==='storage'?gbps:0,
          driveInterfaces:freeze([...driveInterfaces])});
    });
  })));

const chassis=[
  ['Шаттл',0,155,252,205,['mini-itx'],['sfx'],2,1,2,50,0,205],
  ['Портатив',0,184,290,263,['mini-itx'],['sfx'],3,1,2,76,120,295],
  ['Верстак',0,234,345,306,['micro-atx','mini-itx'],['atx','sfx'],4,2,3,146,240,510],
  ['Мастерская',0,238,440,424,['atx','micro-atx','mini-itx'],['atx','sfx'],7,2,4,160,280,730],
  ['Башня',0,266,502,517,['e-atx','atx','micro-atx','mini-itx'],['atx'],8,3,5,176,360,920],
  ['Рама',0,300,496,352,['atx','micro-atx','mini-itx'],['atx'],8,4,2,190,360,1180],
  ['Периферия',2,437,330,0,['micro-atx','mini-itx'],['sfx','crps'],2,1,3,49,0,270],
  ['Узел',3,437,475,0,['atx','micro-atx','mini-itx'],['atx','crps'],4,2,5,89,120,540],
  ['Плотность',4,437,577,0,['e-atx','atx','micro-atx'],['crps'],7,3,6,130,240,970],
  ['Вычисления',5,437,675,0,['e-atx','atx','micro-atx'],['crps'],9,4,6,157,360,1520],
  ['Обучение',6,437,757,0,['e-atx','atx','micro-atx'],['crps'],12,6,8,193,420,2060],
  ['Хранилище',4,437,614,0,['mini-itx'],['crps'],2,0,12,104,0,396]
];
const cases=chassis.flatMap(([series,sizeU,width,depth,h,forms,supplies,slots,gpus,bays,clearance,rad,thermal],style)=>
  [
    ['База',0,0,1,0],['Воздух',14,-1,1.25,8],['Диски',36,2,.92,0],
    ['Тихий',24,0,.83,4],['Поток',29,-1,1.42,12]
  ].flatMap(([variant,extraDepth,extraBays,air,extraHeight],layout)=>[0,1,2,3].map(size=>{
    const rack=sizeU>0, mount=rack?'rack':'tower';
    const depthMm=depth+extraDepth+size*24, driveBays=Math.max(1,bays+extraBays+(size>>1));
    const maxCoolerMm=clearance+extraHeight+size*4;
    const radiatorMm=rad&&size>=2&&[120,240,280,360].includes(rad)&&depthMm>rad+60?[140,280,360,420][[120,240,280,360].indexOf(rad)]:rad;
    const coolingWatts=round(thermal*(air+size*.045));
    const watts=round((rack?7:2)+coolingWatts*.017+(layout===4?5:0),1);
    const level=gpus>=4||driveBays>=14?2:gpus>=2||rack&&sizeU>=3?1:0;
    return part('case',`${style}-${layout}-${size}`,
      `Створ ${series} / ${variant} ${rack?sizeU+'U ':''}${depthMm}`,'Створ',
      16+depthMm*.068+driveBays*5+coolingWatts*.06+slots*2,level,
      visual(width+(rack?0:size*4),depthMm,rack?sizeU*44.45-2:h+extraHeight+size*10,style,layout*4+size,driveBays,slots),
      {mount,rack,sizeU,depthMm,slots,gpus,driveBays,coolingWatts,airflow:coolingWatts,watts,idleW:watts,
        maxCoolerMm,radiatorMm,maxGpuMm:gpus?depthMm-(rack?82:54)-(layout===2?24:0):0,formFactors:freeze([...forms]),psuFormFactors:freeze([...supplies])});
  })));

const fields={
  board:['socket','formFactor','ramSlots','maxRamGb','ecc','gpuSlots','nvmeSlots','sataPorts','pcieLanes','cpuTdp'],
  psu:['formFactor','efficiency','gpuConnectors','redundant'],
  cooling:['sockets','tdp','heightMm','liquid','radiatorMm'],
  link:['role','interface','ports','perPortGbps','pcieLanes','driveBays'],
  case:['mount','sizeU','slots','gpus','driveBays','coolingWatts','maxCoolerMm','radiatorMm','formFactors','psuFormFactors']
};
const old=[...platformParts,...siteParts];
const pools={board:boards,psu:supplies,cooling:coolers,link:adapters,case:cases};
// Interleave design families instead of letting the first family exhaust the SKU budget.
const pilotIds=[
  'board-v26-m3-0-0-0','board-v26-m4-1-3-0','board-v26-t4-2-2-0','board-v26-r5-3-4-0',
  'psu-v26-0-300-0-0','psu-v26-1-450-1-0','psu-v26-2-550-3-0','psu-v26-2-550-6-0',
  'cooling-v26-0-0-0','cooling-v26-4-3-0','cooling-v26-3-7-1','cooling-v26-4-11-0',
  'link-v26-0-0-2-1','link-v26-2-0-0-1','link-v26-4-0-0-2','link-v26-6-0-2-4',
  'case-v26-0-0-0','case-v26-3-0-0','case-v26-8-0-0','case-v26-11-2-0'
];
function choose(category,pool,target) {
  const groups=new Map();
  const prior=old.filter(p=>p.category===category);
  const key=p=>JSON.stringify(fields[category].map(field=>p[field]));
  const functional=new Set(prior.map(key));
  const geometric=new Set();
  for(const p of pool){
    const geom=JSON.stringify(p.visual);
    if(functional.has(key(p))||geometric.has(geom)) continue;
    functional.add(key(p)); geometric.add(geom);
    const anchor=[p.socket??p.formFactor??p.sockets?.join('/')??p.interface??p.mount,p.visual.style].join('/');
    const group=groups.get(anchor)??[];
    group.push(p);
    groups.set(anchor,group);
  }
  const result=[...groups.values()].flat().filter(p=>pilotIds.includes(p.id));
  const selected=new Set(result);
  const need=target-prior.length;
  for(let i=0;result.length<need;i++){
    const batch=[...groups.values()].flatMap(group=>{
      if(i>=group.length) return [];
      const j=i%2===0?i/2:group.length-(i+1)/2;
      return [group[j]];
    });
    if(!batch.length) throw Error(`Insufficient unique options for ${category} (${result.length}/${need})`);
    for(const p of batch) if(!selected.has(p)&&result.length<need){ result.push(p); selected.add(p); }
  }
  return result;
}
const selection=Object.entries(targets).map(([category,target])=>choose(category,pools[category],target));
export const extraPlatform=freeze(selection.flat());
export const extraPlatformPilot=freeze(pilotIds.map(id=>{
  const candidate=extraPlatform.find(p=>p.id===id);
  if(!candidate) throw Error(`Missing pilot SKU: ${id}`);
  return candidate;
}));
