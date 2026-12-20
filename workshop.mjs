import {partsById} from './parts-catalog.mjs';
import {fitGpuLength,gpuLengthMm,gpuClearanceMm} from './catalog-fit.mjs';

export const workshopParts=partsById;
const empty=Object.freeze({});
const listFields=Object.freeze({ram:'ram',gpus:'gpu',drives:'drive'});
const scalarFields=['cpu','board','psu','cooling','case','link'];
const configFields=new Set([...Object.keys(listFields),...scalarFields,'raid']);
const raidModes=['none','mirror','stripe'];
const maximumStock=99, maximumBuilds=50;
const presets={
  mining:['Бюджетная ферма','Домашняя добыча с низким порогом входа.',{
    cpu:'cpu-m3-2e',board:'board-m3-mini',ram:['ram-b3-2'],gpus:['gpu-flint-01'],drives:['drive-shale-01'],
    psu:'psu-sfx-300',cooling:'cool-low-38',case:'case-lira-s3'
  }],
  training:['Лаборатория малых моделей','Достаточно VRAM для обучения и ECC-память.',{
    cpu:'cpu-t4-12s',board:'board-t4-plus',ram:['ram-e4-5'],gpus:['gpu-duct-05'],drives:['drive-slip-05'],
    psu:'psu-atx-plus-850',cooling:'cool-dual-193',case:'case-mayak-core-4'
  }],
  api:['Узел API под пик','Мощная пара ускорителей, быстрый канал и резервное питание.',{
    cpu:'cpu-t5-24s',board:'board-t5-plus',ram:['ram-e5-8'],gpus:['gpu-basin-09','gpu-basin-09'],
    drives:['drive-slip-05','drive-slip-05'],psu:'psu-dual-1400',cooling:'cool-aio-402',
    case:'case-skala-spur-4',link:'link-sayan-ridge-25',raid:'mirror'
  }],
  storage:['Хранилище с зеркалом','Четыре SATA SSD, ECC и два сетевых порта по 10 Гбит/с.',{
    cpu:'cpu-t4-12e',board:'board-t4-work',ram:['ram-e4-5'],gpus:[],
    drives:['drive-shale-03','drive-shale-03','drive-shale-03','drive-shale-03'],
    psu:'psu-atx-plus-625',cooling:'cool-dual-140',case:'case-mayak-vault-4',link:'link-rima-10t',raid:'mirror'
  }]
};
function freezeConfig(config){
  for(const field of Object.keys(listFields))Object.freeze(config[field]);
  return Object.freeze(config);
}
export const workshopPresets=Object.freeze(Object.fromEntries(Object.entries(presets).map(([id,[name,description,config]])=>[
  id,Object.freeze({id,name,description,config:freezeConfig({link:null,raid:'none',...config})})
])));
export const workshopActions=Object.freeze(['workshopBuyPart','workshopSellPart','workshopBuild','workshopSwap',
  'workshopInstall','workshopUninstall','workshopDismantle']);
export const newWorkshop=()=>({version:1,nextBuildId:1,stock:{},builds:[]});
export const workshopStock=g=>g.workshop?.stock??empty;
const money=x=>Math.round(x*100)/100;
const total=(parts,get)=>parts.reduce((sum,part)=>sum+get(part),0);
const clamp=(number,low,high)=>Math.max(low,Math.min(high,number));
const canonicalForm=value=>String(value??'').toLowerCase().replace(/^matx$/,'micro-atx').replace(/^itx$/,'mini-itx');
const partOf=id=>typeof id==='string'&&Object.hasOwn(workshopParts,id)?workshopParts[id]:null;

function canonicalConfig(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!configFields.has(k)))return null;
  const config={};
  for(const field of scalarFields)config[field]=input[field]??null;
  for(const field of Object.keys(listFields)){
    const parts=input[field]??[];
    if(!Array.isArray(parts)||parts.length>24)return null;
    config[field]=[...parts];
  }
  config.raid=input.raid??'none';
  return config;
}

function driveStats(drives,raid,link){
  const capacities=drives.map(drive=>drive.capacity);
  const storageGb=capacities.reduce((sum,gb)=>sum+gb,0);
  const minGb=Math.min(...capacities), mirrored=raid==='mirror', stripe=raid==='stripe';
  const usableStorageGb=mirrored?minGb*(drives.length/2):stripe?minGb*drives.length:storageGb;
  const readMBps=total(drives,d=>d.read);
  const writeMBps=mirrored?total(drives,d=>d.write)/2:total(drives,d=>d.write);
  const absolute=total(drives,d=>d.iops*1000);
  const iops=mirrored?absolute*.75:absolute;
  const cap=link?.role==='storage'?link.storageGbps*125*.93:Infinity;
  return {storageGb,usableStorageGb,storageGB:usableStorageGb,readMBps:Math.round(Math.min(readMBps,cap)),
    writeMBps:Math.round(Math.min(writeMBps,cap)),iops:money(iops),enduranceTBW:money(total(drives,d=>d.endurance)/(mirrored?2:1)),
    drives:Object.freeze(drives.map(drive=>Object.freeze({...drive,iops:money(drive.iops*1000)}))),raid};
}

function performance({cpu,board,ram,gpus,drives,psu,cooling,chassis,link,raid}){
  const parts=[cpu,board,...ram,...gpus,...drives,psu,cooling,chassis,...(link?[link]:[])];
  const ramGb=total(ram,r=>r.gb), vram=Math.max(0,...gpus.map(gpu=>gpu.vram));
  const gpuVramTotal=total(gpus,gpu=>gpu.vram);
  const peakGpu=total(gpus,gpu=>gpu.watts??gpu.kw*1000);
  const strips=total(ram,r=>r.watts);
  const diskIdle=total(drives,d=>d.idleW??(d.watts??6)*.40);
  const diskPeak=total(drives,d=>d.watts??Math.max(4,d.idleW??0));
  const support=board.watts+strips+cooling.watts+(chassis.idleW??chassis.watts??0)+(link?.idleW??0);
  const peakDC=peakGpu+cpu.tdp+support+diskPeak;
  const networkGbps=link?.role==='network'?link.networkGbps:1;
  const disk=driveStats(drives,raid,link);
  const gpuCompute=total(gpus,gpu=>gpu.compute);
  const cpuGpuBalance=clamp(cpu.cores*cpu.clockGhz/Math.max(1,gpuCompute*4),.48,1);
  const rawCompute=gpuCompute*cpuGpuBalance;
  const compute=money(rawCompute*clamp(ramGb/Math.max(12,gpuVramTotal),.47,1));
  const trainFactor=money(clamp(.74+ramGb/320+disk.readMBps/15000,.78,1.20));
  const apiFactor=money(clamp(.72+networkGbps/62+cpu.cores/120,.76,1.25));
  const atWall=dc=>Number((dc/(1000*psu.efficiency)).toFixed(3));
  const idleKw=atWall(peakGpu*.06+cpu.tdp*.20+support*.68+diskIdle);
  const mineKw=gpus.length?atWall(peakGpu*.87+cpu.tdp*.25+support+diskIdle):idleKw;
  const trainKw=gpus.length?atWall(peakGpu*.91+cpu.tdp*.73+support+diskPeak*.70):idleKw;
  const apiKw=gpus.length?atWall(peakGpu*.69+cpu.tdp*.58+support+diskIdle):idleKw;
  const storageKw=atWall(peakGpu*.06+cpu.tdp*.72+support+diskPeak);
  const kw=Math.max(mineKw,trainKw,apiKw,storageKw);
  const bottlenecks=Object.freeze({
    mining:!gpus.length?'Нет видеокарты':cpu.cores<4?'Процессор замедляет подачу нагрузки':'Видеокарты',
    training:!gpus.length?'Нет ускорителя':vram<8?'Видеопамять одной карты':cpuGpuBalance<.85?'Процессор':
      ramGb<gpuVramTotal?'Оперативная память':disk.readMBps<650?'Чтение набора данных':'Вычисления GPU',
    api:!gpus.length?'Нет ускорителя':networkGbps<5?'Сетевой канал':cpuGpuBalance<.85?'Процессор':'Вычисления GPU',
    storage:disk.readMBps>networkGbps*125*.93?'Сеть для передачи данных':
      drives.some(d=>d.media==='hdd')?'Задержка дисков':'Скорость массива'
  });
  return Object.freeze({
    price:total(parts,part=>part.price),kw,idleKw,mineKw,trainKw,apiKw,storageKw,
    peakWatts:Math.round(peakDC/psu.efficiency),dcWatts:Math.round(peakDC),headroomW:Math.round(psu.watts-peakDC),
    coolingW:chassis.coolingWatts,heat:Math.round(kw*1000),rate:money(total(gpus,gpu=>gpu.rate)*clamp(cpu.cores/4,.60,1)),
    compute,vram,gpuVramTotal,ramGb,ecc:ram.every(row=>row.ecc)&&board.ecc&&cpu.ecc,cores:cpu.cores,threads:cpu.threads,
    networkGbps,network:networkGbps,trainFactor,apiFactor,...disk,dual:psu.redundant===true,hall:chassis.rack,u:chassis.sizeU,
    renderKind:chassis.rack?'gpu-server':gpus.length>1?'gpu-efficient':'gpu-used',
    caseFamily:chassis.family,gpuCount:gpus.length,bottlenecks,
    bottleneck:!gpus.length?bottlenecks.storage:chassis.rack?bottlenecks.training:bottlenecks.mining,
    category:gpus.length?'compute':'storage',partLevel:Math.max(...parts.map(p=>p.level))
  });
}

export function designWorkshopBuild(input){
  const config=canonicalConfig(input);
  const issues=[];
  const issue=(code,message)=>issues.push({code,message});
  const result=spec=>({config,error:issues[0]?.message??null,issues,spec});
  if(!config){issue('config','Конфигурация повреждена.');return result(null);}
  const safePart=(id,field,label,optional=false)=>{
    if(optional&&id===null)return null;
    const value=partOf(id);
    if(value?.category!==field){issue('part-'+field,'Выбери: '+label+'.');return null;}
    return value;
  };
  const labels={cpu:'процессор',board:'плата',psu:'блок питания',cooling:'охлаждение',case:'корпус',link:'интерфейс'};
  const single=Object.fromEntries(scalarFields.map(field=>[field,safePart(config[field],field,labels[field],field==='link')]));
  const arrays=Object.fromEntries(Object.entries(listFields).map(([key,field])=>[
    key,config[key].map(id=>safePart(id,field,({ram:'память',gpu:'видеокарта',drive:'накопитель'})[field])).filter(Boolean)
  ]));
  const {cpu,board,psu,cooling,case:chassis,link}=single;
  const {ram,gpus,drives}=arrays;
  if(!ram.length)issue('ram-empty','Добавь хотя бы один комплект памяти.');
  if(!drives.length)issue('drive-empty','Без загрузочного накопителя сборка не работает.');
  if(!raidModes.includes(config.raid))issue('raid','Выбери одиночные диски, зеркало или чередование.');
  if(issues.length)return result(null);
  if(cpu.socket!==board.socket)issue('socket','Сокеты процессора и платы не совпадают.');
  if(cpu.tdp>board.cpuTdp)issue('board-power','Плата не рассчитана на такой процессор.');
  if(ram.some(kit=>kit.memory!==board.memory||cpu.memory&&kit.memory!==cpu.memory))
    issue('memory','Тип памяти несовместим с платой или процессором.');
  if(total(ram,kit=>kit.modules)>board.ramSlots||total(ram,kit=>kit.gb)>board.maxRamGb)
    issue('ram-capacity','Плата не вмещает столько модулей или памяти.');
  if(ram.some(kit=>kit.ecc)&&(!cpu.ecc||!board.ecc||ram.some(kit=>!kit.ecc)))
    issue('ecc','Для ECC нужны совместимые процессор, плата и все комплекты памяти одного типа.');
  if(!chassis.formFactors.includes(canonicalForm(board.formFactor)))issue('case-board','Плата не помещается в выбранный корпус.');
  if(!chassis.psuFormFactors.includes(canonicalForm(psu.formFactor)))issue('case-psu','Блок питания не подходит к корпусу.');
  if(!cooling.sockets.includes(cpu.socket))issue('cooler-socket','Охлаждение не крепится на сокет процессора.');
  if(cooling.tdp<cpu.tdp)issue('cooler-rating','Охлаждение не отводит тепло выбранного процессора.');
  if(cooling.heightMm>chassis.maxCoolerMm||(cooling.radiatorMm??0)>chassis.radiatorMm)
    issue('cooler-fit','Кулер или радиатор не помещается в корпус.');
  const tooLong=gpus.find(part=>!fitGpuLength(part,chassis));
  if(tooLong)issue('gpu-length','Видеокарта '+gpuLengthMm(tooLong)+' мм, в корпусе доступно '+gpuClearanceMm(chassis)+' мм.');
  if(gpus.length>chassis.gpus||gpus.length>board.gpuSlots||total(gpus,gpu=>gpu.slots)+(link?1:0)>chassis.slots)
    issue('slots','Недостаточно слотов расширения или места для видеокарт.');
  const driveAtSlot=drives.filter(drive=>!['m2','m.2'].includes(drive.formFactor));
  if(driveAtSlot.length>chassis.driveBays)issue('bays','В корпусе не хватает отсеков для накопителей.');
  const sata=drives.filter(d=>d.interface==='sata').length;
  const nvme=drives.filter(d=>d.interface==='nvme').length;
  const sas=drives.filter(d=>d.interface==='sas').length;
  const extras=link?.role==='storage'?link.driveBays:0;
  const allowedExtra=key=>link?.driveInterfaces?.includes(key);
  const requiredExtra=[
    ['sata',Math.max(0,sata-board.sataPorts)],['nvme',Math.max(0,nvme-(board.nvmeSlots??board.driveSlots))],['sas',sas]
  ];
  if(requiredExtra.some(([bus,count])=>count&&!allowedExtra(bus))||total(requiredExtra,item=>item[1])>extras)
    issue('drive-ports','Не хватает совместимых портов материнской платы или контроллера.');
  const directNVMe=Math.min(nvme,board.nvmeSlots??board.driveSlots);
  const usedLanes=total(gpus,gpu=>gpu.lanes)+4*directNVMe+(link?.pcieLanes??0);
  if(usedLanes>Math.min(board.pcieLanes??board.lanes??16,cpu.lanes??16))
    issue('lanes','Не хватает линий PCIe для выбранной связки.');
  if(total(gpus,gpu=>gpu.connectors??Math.max(0,Math.ceil(((gpu.watts??gpu.kw*1000)-75)/150)))>psu.gpuConnectors)
    issue('connectors','Недостаточно отдельных разъёмов питания видеокарт.');
  if(config.raid==='mirror'&&(drives.length<2||drives.length%2!==0)||config.raid==='stripe'&&drives.length<2)
    issue('raid-count','Для зеркала нужна чётная пара дисков, для чередования минимум два диска.');
  const spec=performance({cpu,board,ram,gpus,drives,psu,cooling,chassis,link,raid:config.raid});
  if(spec.dcWatts>psu.watts*.92)issue('psu-rating','Блоку питания не хватает запаса для пиковой нагрузки.');
  if(spec.dcWatts>chassis.coolingWatts)issue('case-cooling','Корпус не отводит столько тепла.');
  return result(issues.length?null:spec);
}

function countConfig(config){
  const counts={};
  for(const id of [...scalarFields.map(field=>config[field]),...Object.keys(listFields).flatMap(field=>config[field])]){
    if(id)counts[id]=(counts[id]??0)+1;
  }
  return counts;
}
function adjustStock(stock,counts,dir){
  const next={...stock};
  for(const [id,count] of Object.entries(counts)){
    const n=(next[id]??0)+dir*count;
    if(n===0)delete next[id];else next[id]=n;
  }
  return next;
}
export function workshopQuote(g,input,presetId,returningConfig){
  const preset=typeof presetId==='string'&&Object.hasOwn(workshopPresets,presetId)?workshopPresets[presetId]:null;
  const quote=designWorkshopBuild(input??preset?.config);
  if(quote.error)return {...quote,needed:{},missing:[],cost:0};
  const stock=returningConfig?adjustStock(workshopStock(g),countConfig(returningConfig),1):workshopStock(g);
  const needed=countConfig(quote.config);
  const missing=Object.entries(needed).map(([id,count])=>{
    const quantity=Math.max(0,count-(stock[id]??0));
    return {id,quantity,count:quantity,price:workshopParts[id].price,cost:workshopParts[id].price*quantity};
  }).filter(row=>row.quantity);
  return {...quote,needed,missing,cost:total(missing,row=>row.cost)};
}

const specCache=new WeakMap();
export function workshopBuildSpec(build){
  if(!build||typeof build!=='object'||!build.config||typeof build.name!=='string')return null;
  const remembered=specCache.get(build);
  if(remembered?.config===build.config&&remembered.name===build.name)return remembered.spec;
  const {spec}=designWorkshopBuild(build.config);
  const named=spec?Object.freeze({...spec,name:build.name}):null;
  specCache.set(build,{config:build.config,name:build.name,spec:named});
  return named;
}

export function workshopRigSpec(g,rig,defaults={}){
  if(typeof rig?.kind==='string'&&rig.kind.startsWith('workshop-')){
    const found=g.workshop?.builds.find(row=>'workshop-'+row.id===rig.kind&&row.rigId===rig.id);
    return found?workshopBuildSpec(found):null;
  }
  return defaults[rig?.kind]??null;
}

function wearPool(stored,id){return stored.usedDrives?.[id]??[];}
function saveWear(stored,id,list){
  if(list.length)(stored.usedDrives??={})[id]=list;
  else if(stored.usedDrives)delete stored.usedDrives[id];
}
export function receiveWorkshopStock(g,id,condition){
  const part=partOf(id), stored=g.workshop??newWorkshop();
  if(!part||(stored.stock[id]??0)>=maximumStock||condition!=null&&(!Number.isFinite(condition)||condition<0||condition>1))return false;
  stored.stock=adjustStock(stored.stock,{[id]:1},1);g.workshop=stored;
  if(part.category==='drive'&&condition>0)saveWear(stored,id,[...wearPool(stored,id),condition]);
  return true;
}
export function removeWorkshopStock(g,id,condition){
  const part=partOf(id), stored=g.workshop;
  if(!part||!(stored?.stock[id]>0))return false;
  if(part.category==='drive'){
    const list=wearPool(stored,id).slice();
    if(condition>0){
      const index=list.findIndex(value=>Math.abs(value-condition)<1e-8);
      if(index<0)return false;
      list.splice(index,1);
    }else if(list.length>=stored.stock[id])return false;
    saveWear(stored,id,list);
  }
  stored.stock=adjustStock(stored.stock,{[id]:1},-1);
  return true;
}
function returnDriveWear(stored,build){
  if(!build?.driveWear)return;
  build.config.drives.forEach((id,index)=>{
    const partWear=build.driveWear[index];
    if(partWear>0)saveWear(stored,id,[...wearPool(stored,id),partWear]);
  });
}
function installDriveWear(stored,config){
  return config.drives.map(id=>{
    const list=wearPool(stored,id).slice();
    const partWear=list.shift()??0;
    saveWear(stored,id,list);
    return partWear;
  });
}
export function dispatchWorkshop(g,action,args={},hooks={}){
  if(!workshopActions.includes(action))return 'Неизвестное действие мастерской.';
  const stored=g.workshop??newWorkshop();
  const commitStock=stock=>{g.workshop??=stored;g.workshop.stock=stock;};
  const charge=(delta,label)=>{if(delta){if(hooks.charge)hooks.charge(delta,label);else g.cash+=delta;}};
  const part=partOf(args.id);
  if(action==='workshopBuyPart'||action==='workshopSellPart'){
    const qty=args.quantity??1;
    if(!part||!Number.isInteger(qty)||qty<1||qty>maximumStock)return 'Укажи деталь и количество.';
    const owned=stored.stock[part.id]??0,buy=action==='workshopBuyPart';
    if(buy&&part.level>(hooks.level??Infinity))return 'Этот класс деталей откроется на следующей площадке.';
    const secondhand=!buy&&part.category==='drive'?wearPool(stored,part.id).slice(0,qty):[];
    const cost=buy?qty*part.price:Math.round(part.price*.60)*(qty-secondhand.length)+secondhand.reduce((sum,wear)=>sum+Math.round(part.price*.60*(1-wear)),0);
    if(buy&&(owned+qty>maximumStock||g.cash<cost))return owned+qty>maximumStock?'На складе нет места.':'Не хватает денег.';
    if(!buy&&owned<qty)return 'На складе нет такого количества деталей.';
    commitStock(adjustStock(stored.stock,{[part.id]:qty},buy?1:-1));
    if(secondhand.length)saveWear(stored,part.id,wearPool(stored,part.id).slice(qty));
    charge(buy?-cost:cost,(buy?'Детали: ':'Продано: ')+part.name);
    return null;
  }
  const build=stored.builds.find(row=>row.id===Number(args.id));
  if(action!=='workshopBuild'&&!build)return 'Выбери существующую сборку.';
  if(action==='workshopBuild'||action==='workshopSwap'){
    if(action==='workshopBuild'&&stored.builds.length>=maximumBuilds)return 'На складе уже 50 сборок.';
    const preset=typeof args.presetId==='string'&&Object.hasOwn(workshopPresets,args.presetId)?workshopPresets[args.presetId]:null;
    const name=String(args.name??build?.name??preset?.name??'Сборка '+stored.nextBuildId).trim();
    if(!name||name.length>60)return 'Название должно содержать от 1 до 60 символов.';
    const quote=workshopQuote(g,args.config,args.presetId,build?.config);
    if(quote.error)return quote.error;
    if(quote.cost&&args.buyMissing!==true)return 'Не хватает деталей на складе.';
    if(quote.missing.some(row=>workshopParts[row.id].level>(hooks.level??Infinity)))
      return 'Некоторые детали пока недоступны на этом этапе.';
    if(quote.cost>g.cash)return 'Не хватает денег на недостающие детали.';
    const spec=Object.freeze({...quote.spec,name});
    const oldStock=build?adjustStock(stored.stock,countConfig(build.config),1):stored.stock;
    const delivered=adjustStock(oldStock,Object.fromEntries(quote.missing.map(item=>[item.id,item.quantity])),1);
    const nextStock=adjustStock(delivered,quote.needed,-1);
    if(Object.values(nextStock).some(count=>count>maximumStock))return 'После замены не хватит места на складе.';
    if(build&&build.rigId!==null){
      const error=hooks.resize?.(g,build,spec,args);
      if(error)return error;
      if(!hooks.resize)return 'Перед заменой деталей сними сборку с установки.';
    }
    commitStock(nextStock);
    charge(-quote.cost,'Детали для сборки: '+name);
    const config=freezeConfig(quote.config);
    returnDriveWear(stored,build);
    const driveWear=installDriveWear(stored,config);
    if(build){build.name=name;build.config=config;build.driveWear=driveWear;}
    else stored.builds.push({id:stored.nextBuildId++,name,config,driveWear,rigId:null});
    hooks.log?.((build?'Обновлена сборка: ':'Собрано: ')+name,0);
    return null;
  }
  if(action==='workshopInstall'){
    if(build.rigId!==null)return 'Сборка уже установлена.';
    const install=hooks.install?.(g,build,workshopBuildSpec(build),args);
    if(!install||install.error||!Number.isSafeInteger(install.rigId))return install?.error??'Невозможно установить сборку.';
    build.rigId=install.rigId;
    hooks.onInstalled?.(g,build);
    hooks.log?.('Установлена сборка: '+build.name,0);
    return null;
  }
  if(action==='workshopUninstall'){
    if(build.rigId===null)return 'Сборка пока на складе.';
    const rig=g.rigs.find(row=>row.id===build.rigId);
    if(!rig||!hooks.uninstall)return 'Сборка недоступна.';
    const error=hooks.uninstall(g,build,rig,args);
    if(error)return error;
    build.rigId=null;
    hooks.log?.('Снята сборка: '+build.name,0);
    return null;
  }
  if(build.rigId!==null)return 'Сначала сними сборку с установки.';
  const next=adjustStock(stored.stock,countConfig(build.config),1);
  if(Object.values(next).some(count=>count>maximumStock))return 'На складе не хватает места для деталей.';
  commitStock(next);
  returnDriveWear(stored,build);
  stored.builds=stored.builds.filter(row=>row!==build);
  hooks.log?.('Разобрано: '+build.name,0);
  return null;
}

export function validateWorkshop(g){
  const state=g.workshop;
  const customized=g.rigs.filter(r=>typeof r.kind==='string'&&r.kind.startsWith('workshop-'));
  if(state===undefined)return customized.length===0;
  if(!state||state.version!==1||!Number.isSafeInteger(state.nextBuildId)||state.nextBuildId<1||
    !state.stock||typeof state.stock!=='object'||Array.isArray(state.stock)||
    !Array.isArray(state.builds)||state.builds.length>maximumBuilds)return false;
  if(Object.entries(state.stock).some(([id,count])=>!partOf(id)||!Number.isInteger(count)||count<1||count>maximumStock))return false;
  const validWear=value=>Number.isFinite(value)&&value>=0&&value<=1;
  if(state.usedDrives!==undefined&&(!state.usedDrives||typeof state.usedDrives!=='object'||Array.isArray(state.usedDrives)||
    Object.entries(state.usedDrives).some(([id,rows])=>partOf(id)?.category!=='drive'||!Array.isArray(rows)||!rows.length||
      rows.length>(state.stock[id]??0)||rows.some(wear=>!validWear(wear)||wear===0))))return false;
  const ids=new Set(), links=new Set();
  for(const build of state.builds){
    if(!build||!Number.isSafeInteger(build.id)||build.id<1||build.id>=state.nextBuildId||ids.has(build.id)||
      typeof build.name!=='string'||build.name.trim()!==build.name||!build.name||build.name.length>60||
      designWorkshopBuild(build.config).error||
      build.driveWear!==undefined&&(!Array.isArray(build.driveWear)||build.driveWear.length!==build.config.drives.length||
        build.driveWear.some(wear=>!validWear(wear))))return false;
    ids.add(build.id);
    if(build.rigId===null)continue;
    if(!Number.isSafeInteger(build.rigId)||links.has(build.rigId)||
      !customized.some(rig=>rig.id===build.rigId&&rig.kind==='workshop-'+build.id&&
        (rig.buildId===undefined||rig.buildId===build.id)))return false;
    links.add(build.rigId);
  }
  return customized.every(r=>links.has(r.id));
}
