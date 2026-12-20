import {fitGpuLength,gpuLengthMm,gpuClearanceMm,apiEfficiency} from './catalog-fit.mjs';
import {partImage} from './art-image.mjs';
import * as workshop from './workshop.mjs';

const categories=[
  {id:'cpu',name:'Процессоры',short:'CPU',slot:'cpu'},
  {id:'board',name:'Платы',short:'MB',slot:'board'},
  {id:'ram',name:'Память',short:'RAM',slot:'ram'},
  {id:'gpu',name:'Графика',short:'GPU',slot:'gpus'},
  {id:'drive',name:'Накопители',short:'SSD',slot:'drives'},
  {id:'psu',name:'Питание',short:'PSU',slot:'psu'},
  {id:'cooling',name:'Охлаждение',short:'FAN',slot:'cooling'},
  {id:'case',name:'Корпуса',short:'U',slot:'case'},
  {id:'link',name:'Связь',short:'NIC',slot:'link'},
];
const modes={catalog:'Каталог',builder:'Конфигуратор',stock:'Склад и узлы'};
const pageSize=12;
const order=new Intl.Collator('ru',{numeric:true});
const number=new Intl.NumberFormat('ru',{maximumFractionDigits:2});
const n=value=>number.format(value);
const money=value=>n(value)+' $';
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const own=(dict,key)=>Object.hasOwn(dict,key);
const parts=()=>workshop.workshopParts??{};
const presets=()=>workshop.workshopPresets??{};
const stockFor=g=>workshop.workshopStock(g)??{};
const partId=(part,key)=>part?.id??key??'';
const nameOf=id=>parts()[id]?.name??id;
const ownBuilds=g=>Array.isArray(g.workshop?.builds)?g.workshop.builds:Object.values(g.workshop?.builds??{});
const emptyConfig=()=>({cpu:null,board:null,ram:[],gpus:[],drives:[],psu:null,cooling:null,case:null,link:null,raid:'none'});
const copyConfig=cfg=>({...emptyConfig(),...cfg,ram:[...(cfg?.ram??[])],gpus:[...(cfg?.gpus??[])],drives:[...(cfg?.drives??[])]});
const categoryOf=part=>({gpus:'gpu',drives:'drive',motherboard:'board',storage:'drive',network:'link',chassis:'case',cooler:'cooling',memory:'ram',power:'psu'})[part?.category]??part?.category;
const countMap=ids=>ids.reduce((found,id)=>({...found,[id]:(found[id]??0)+1}),{});
const resultCache=new WeakMap();
const progression=g=>g.stage?2:!Array.isArray(g.systems)?2:g.systems[0]?.site!=='bedroom'||g.systems[1]?.site==='garage'?1:0;
const partLevel=part=>part?.level??0;
const unlockHint=part=>partLevel(part)===1?'Откроется в гараже':'Откроется в машинном зале';
const filterLabels=[['available','Доступны сейчас'],['all','Все, включая закрытые'],['stock','Есть на складе'],['budget','По карману'],['compatible','Без новых конфликтов']];
const sortLabels=[['price','Сначала дешевле'],['high','Сначала дороже'],['name','По названию'],['level','По уровню'],
  ['api-watt','API: больше вычислений на ватт'],['power','Мощность, Вт ↓'],['vram','Объём VRAM ↓'],['u','Высота, U ↑'],['efficiency','Производительность / $ ↓']];
function stockCount(pile,id){
  const count=pile[id];
  return Number.isSafeInteger(count)?count:Number.isSafeInteger(count?.quantity)?count.quantity:0;
}
function allInstalled(config){
  return Object.entries(config).flatMap(([key,value])=>key==='raid'?[]:Array.isArray(value)?value.filter(Boolean):value?[value]:[]);
}
function attr(name,value){return ' '+name+'="'+esc(value)+'"';}
function btn(label,action,key='',options={}){
  return '<button type="button"'+attr('data-action',action)+(key!==''?attr('data-key',key):'')+
    (options.cls?attr('class',options.cls):'')+(options.pressed!==undefined?attr('aria-pressed',String(options.pressed)):'')+
    (options.disabled?' disabled':'')+(options.title?attr('title',options.title):'')+'>'+esc(label)+'</button>';
}
function select(label,token,options,active){
  return '<label class="work-field"><span>'+esc(label)+'</span><select'+attr('data-workshop-input',token)+' aria-label="'+esc(label)+'">'+
    options.map(([key,title,hint])=>'<option'+attr('value',key)+(hint?attr('data-hint',hint):'')+(key===active?' selected':'')+'>'+esc(title)+'</option>').join('')+'</select></label>';
}
export function newWorkshopView(){
  return {mode:'catalog',category:'cpu',query:'',maxMm:'',filter:'available',sort:'price',page:0,compare:[],
    config:emptyConfig(),name:'',presetId:null,editId:null,selectedBuild:null,pickTarget:null,quantities:{}};
}
export function workshopViewChange(view,target){
  const token=target?.dataset?.workshopInput;
  if(!token)return false;
  const value=String(target.value??'');
  if(token==='query'){
    view.query=value.slice(0,100);view.page=0;
  }else if(token==='maxMm'){
    view.maxMm=/^\d{0,3}$/.test(value)?value:'';view.page=0;
  }else if(token==='filter'&&filterLabels.some(([key])=>key===value)){
    view.filter=value;view.page=0;
  }else if(token==='sort'&&sortLabels.some(([key])=>key===value)){
    view.sort=value;view.page=0;
  }else if(token==='name'){
    view.name=value.slice(0,52);
  }else if(token==='raid'&&['none','mirror','stripe'].includes(value)){
    view.config.raid=value;
  }else if(token.startsWith('qty:')&&own(parts(),token.slice(4))){
    view.quantities[token.slice(4)]=Math.max(1,Math.min(99,Math.floor(Number(value)||1)));
  }else return false;
  return true;
}
function configWithPart(view,part){
  const category=categories.find(kind=>kind.id===categoryOf(part));
  const next=copyConfig(view.config);
  if(!category)return next;
  const slot=category.slot,id=part.id;
  if(!Array.isArray(next[slot])){
    next[slot]=id;
    return next;
  }
  const pos=view.pickTarget?.slot===slot?view.pickTarget.index:null;
  if(Number.isInteger(pos)&&pos>=0&&pos<next[slot].length)next[slot][pos]=id;
  else next[slot].push(id);
  return next;
}
function issueText(issue){
  if(typeof issue==='string')return issue;
  return issue?.message??issue?.reason??issue?.label??issue?.code??'';
}
function issueRows(result){
  return Array.from(new Set([...(Array.isArray(result?.issues)?result.issues:[]).map(issueText),issueText(result?.error)].filter(Boolean)));
}
function formatFactor(name){
  return String(name??'').toLowerCase().replace(/^matx$/,'micro-atx').replace(/^itx$/,'mini-itx');
}
function draftConflicts(config){
  const read=id=>parts()[id];
  const cpu=read(config.cpu), board=read(config.board), cooler=read(config.cooling), chassis=read(config.case), psu=read(config.psu);
  const memory=config.ram.map(read).filter(Boolean);
  const cards=config.gpus.map(read).filter(Boolean);
  const drives=config.drives.map(read).filter(Boolean);
  const addon=read(config.link);
  const sum=(rows,key)=>rows.reduce((total,row)=>total+(row[key]??0),0);
  const issues=[];
  if(cpu&&board&&cpu.socket!==board.socket)issues.push('Сокет '+cpu.socket+' не подходит к плате '+board.socket+'.');
  if(cpu&&board&&cpu.tdp>board.cpuTdp)issues.push('Для платы слишком высок TDP процессора.');
  if((board||cpu)&&memory.some(r=>r.memory!==(board??cpu).memory))issues.push('Нужна память '+(board??cpu).memory+'.');
  if(board&&(sum(memory,'modules')>board.ramSlots||sum(memory,'gb')>board.maxRamGb))issues.push('Не хватает слотов или объёма памяти на плате.');
  if(memory.some(r=>r.ecc)&&((cpu&&!cpu.ecc)||(board&&!board.ecc)||memory.some(r=>!r.ecc)))issues.push('ECC требует совместимую плату, процессор и память одного типа.');
  if(board&&chassis&&!chassis.formFactors.includes(formatFactor(board.formFactor)))issues.push('Плата '+board.formFactor+' не помещается в корпус.');
  if(psu&&chassis&&!chassis.psuFormFactors.includes(formatFactor(psu.formFactor)))issues.push('Формат питания '+psu.formFactor+' не подходит к корпусу.');
  if(cpu&&cooler&&(!cooler.sockets.includes(cpu.socket)||cooler.tdp<cpu.tdp))issues.push('Кулер не подходит по сокету или TDP процессора.');
  if(cooler&&chassis&&(cooler.heightMm>chassis.maxCoolerMm||(cooler.radiatorMm??0)>chassis.radiatorMm))issues.push('Кулер или радиатор не влезает в корпус.');
  if(chassis&&cards.some(p=>!fitGpuLength(p,chassis))){
    const part=cards.find(p=>!fitGpuLength(p,chassis));
    issues.push('Видеокарта '+gpuLengthMm(part)+' мм, в корпусе доступно '+gpuClearanceMm(chassis)+' мм.');
  }
  if((chassis&&cards.length>chassis.gpus)||(board&&cards.length>board.gpuSlots)||(chassis&&sum(cards,'slots')+(addon?1:0)>chassis.slots))issues.push('Не хватает слотов для видеокарт и плат расширения.');
  if(psu&&sum(cards,'connectors')>psu.gpuConnectors)issues.push('Блоку питания не хватает разъёмов для видеокарт.');
  const bays=drives.filter(drive=>!['m2','m.2'].includes(drive.formFactor));
  if(chassis&&bays.length>chassis.driveBays)issues.push('В корпусе не хватает отсеков для накопителей.');
  const load=(cpu?.tdp??0)+sum(cards,'watts')+sum(memory,'watts')+sum(drives,'watts')+(board?.watts??0)+(cooler?.watts??0);
  if(psu&&load>psu.watts*.92)issues.push('Даже без остального оборудования не хватает мощности блока питания с запасом.');
  return issues;
}
function partIssue(view,part,beforeIssue){
  const config=configWithPart(view,part);
  const next=workshop.designWorkshopBuild(config);
  const conflicts=[...draftConflicts(config),...issueRows(next)];
  return conflicts.find(issue=>!beforeIssue.has(issue))??'';
}
export function workshopCompatibility(view,id){
  const part=parts()[id];
  if(!part)return 'Неизвестная деталь.';
  const beforeIssues=new Set([...draftConflicts(view.config),...issueRows(workshop.designWorkshopBuild(view.config))]);
  return partIssue(view,part,beforeIssues);
}
function cleanSearch(value){return String(value??'').trim().toLowerCase().replaceAll('ё','е');}
function catalogRows(g,view,stock){
  const query=cleanSearch(view.query);
  const tier=progression(g);
  const stamp=JSON.stringify([query,view.maxMm,view.category,view.filter,view.sort,view.config,view.pickTarget,tier,
    view.filter==='stock'||view.filter==='budget'?stock:null,view.filter==='budget'?Math.floor(g.cash):null]);
  const cached=resultCache.get(view);
  if(cached?.stamp===stamp)return cached.result;
  const candidates=Object.entries(parts()).map(([key,part])=>({...part,id:partId(part,key)}));
  const beforeIssues=new Set([...draftConflicts(view.config),...issueRows(workshop.designWorkshopBuild(view.config))]);
  const selected=candidates.filter(part=>{
    if(part.category==='gpu'&&Number(view.maxMm)>=80&&gpuLengthMm(part)>Number(view.maxMm))return false;
    if(query){
      const category=categories.find(cat=>cat.id===categoryOf(part));
      const haystack=cleanSearch([part.id,part.name,part.family,part.socket,part.form,part.formFactor,part.memoryType,part.memory,part.vram?part.vram+' ГБ VRAM':'',part.role,part.interface,part.generation,category?.name,category?.short].join(' '));
      if(!query.split(/\s+/).every(word=>haystack.includes(word)))return false;
    }else if(categoryOf(part)!==view.category)return false;
    const available=stockCount(stock,part.id);
    const unlocked=partLevel(part)<=tier;
    return view.filter==='stock'?available>0:view.filter==='budget'?available>0||unlocked&&part.price<=g.cash:
      view.filter==='available'||view.filter==='compatible'?unlocked||available>0:true;
  }).map(part=>({part,issue:partIssue(view,part,beforeIssues)})).filter(({issue})=>view.filter!=='compatible'||!issue);
  const watts=p=>p.tdp??p.watts??p.coolingWatts??p.idleW??(Number.isFinite(p.kw)?p.kw*1000:-Infinity);
  const height=p=>p.sizeU??p.u??Infinity;
  const perDollar=p=>{
    const useful=p.compute??(p.cores&&p.clockGhz?p.cores*p.clockGhz:undefined)??p.read??p.networkGbps??p.gb;
    return Number.isFinite(useful)&&p.price>0?useful/p.price:-Infinity;
  };
  selected.sort(({part:a},{part:b})=>{
    if(view.sort==='api-watt')return (b.category==='gpu')-(a.category==='gpu')||apiEfficiency(b)-apiEfficiency(a)||a.price-b.price||order.compare(a.name,b.name);
    if(view.sort==='name')return order.compare(a.name,b.name);
    if(view.sort==='level')return partLevel(b)-partLevel(a)||a.price-b.price||order.compare(a.name,b.name);
    if(view.sort==='power')return watts(b)-watts(a)||a.price-b.price||order.compare(a.name,b.name);
    if(view.sort==='vram')return (b.vram??-Infinity)-(a.vram??-Infinity)||a.price-b.price||order.compare(a.name,b.name);
    if(view.sort==='u')return height(a)-height(b)||a.price-b.price||order.compare(a.name,b.name);
    if(view.sort==='efficiency'){
      const catA=categories.findIndex(row=>row.id===categoryOf(a)),catB=categories.findIndex(row=>row.id===categoryOf(b));
      return catA-catB||perDollar(b)-perDollar(a)||a.price-b.price||order.compare(a.name,b.name);
    }
    return (view.sort==='high'?b.price-a.price:a.price-b.price)||order.compare(a.name,b.name);
  });
  resultCache.set(view,{stamp,result:selected});
  return selected;
}
function slotLabel(slot){
  return categories.find(cat=>cat.slot===slot)?.name??slot;
}
function getPreset(id){
  const p=presets()[id];
  return p?.config??p?.build??p??null;
}
function buildBy(g,id){
  return ownBuilds(g).find(build=>String(build.id)===String(id));
}
const request=(dispatch,args,extra={})=>({handled:true,dispatch,args,...extra});
const done={handled:true};
const skip={handled:false};
const notice=text=>({handled:true,notice:text});
export function workshopViewAction(g,view,action,key,location={}){
  switch(action){
    case 'wMode':
      if(!own(modes,key))return skip;
      view.mode=key;return done;
    case 'wCategory':
      if(!categories.some(category=>category.id===key))return skip;
      view.category=key;view.query='';view.page=0;
      if(view.pickTarget&&categories.find(cat=>cat.id===key)?.slot!==view.pickTarget.slot)view.pickTarget=null;
      return done;
    case 'wPage':
      view.page=Math.max(0,Number.parseInt(key,10)||0);return done;
    case 'wClearSearch':
      view.query='';view.page=0;view.filter='available';return done;
    case 'wCompare':
      if(!own(parts(),key))return skip;
      if(view.compare.includes(key))view.compare=view.compare.filter(id=>id!==key);
      else if(view.compare.length>=4)return notice('Можно сравнить до четырёх деталей. Сначала убери одну.');
      else view.compare=[...view.compare,key];
      return done;
    case 'wCompareClear':
      view.compare=[];return done;
    case 'wChooseSlot':{
      const [slot,index]=key.split(':');
      const category=categories.find(cat=>cat.slot===slot);
      if(!category)return skip;
      view.mode='catalog';view.category=category.id;view.page=0;view.query='';
      view.pickTarget={slot,index:index===''||index===undefined?null:Number(index)};
      return done;
    }
    case 'wUse':
      if(!own(parts(),key))return skip;
      view.config=configWithPart(view,{...parts()[key],id:key});view.presetId=null;
      if(view.pickTarget){view.mode='builder';view.pickTarget=null;}
      return done;
    case 'wRemoveSlot':{
      const [slot,i]=key.split(':');
      if(!categories.some(cat=>cat.slot===slot))return skip;
      if(Array.isArray(view.config[slot]))view.config[slot].splice(Number(i),1);
      else view.config[slot]=null;
      view.presetId=null;return done;
    }
    case 'wPreset':{
      const cfg=getPreset(key);
      if(!cfg)return skip;
      view.config=copyConfig(cfg);view.presetId=key;
      if(!view.editId)view.name=presets()[key]?.name??view.name;
      view.mode='builder';return done;
    }
    case 'wReset':
      view.config=emptyConfig();view.name='';view.presetId=null;view.editId=null;view.pickTarget=null;
      return done;
    case 'wEdit':{
      const build=buildBy(g,key);
      if(!build)return notice('Этот узел не найден.');
      view.config=copyConfig(build.config);view.name=build.name??'';view.editId=build.id;view.presetId=null;view.mode='builder';return done;
    }
    case 'wBuild':
    case 'wBuildBuy':{
      const buyMissing=action==='wBuildBuy';
      const fields={...(view.name.trim()?{name:view.name.trim()}:{}),config:copyConfig(view.config),buyMissing};
      return view.editId!==null?request('workshopSwap',{id:view.editId,...fields}):
        request('workshopBuild',{...fields,...(view.presetId?{presetId:view.presetId}:{})});
    }
    case 'wBuy':
      return own(parts(),key)?request('workshopBuyPart',{id:key,quantity:view.quantities[key]??1}):skip;
    case 'wSell':
      return own(parts(),key)?request('workshopSellPart',{id:key,quantity:1}):skip;
    case 'wDismantle':{
      const build=buildBy(g,key);
      return build?request('workshopDismantle',{id:build.id},{confirm:'Разобрать «'+build.name+'» на детали?'}):skip;
    }
    case 'wSelectBuild':
      view.selectedBuild=view.selectedBuild===key?null:key;return done;
    case 'wUninstall':{
      const build=buildBy(g,key);
      return build?request('workshopUninstall',{id:build.id}):skip;
    }
    case 'wInstall':{
      const build=buildBy(g,key);
      if(!build)return skip;
      return request('workshopInstall',{id:build.id,...(location.rack?{rack:location.rack,u:location.u}:{slot:location.slot})});
    }
    default:return skip;
  }
}

function tag(text,cls=''){return '<span class="work-tag'+(cls?' '+cls:'')+'">'+esc(text)+'</span>';}
function shortAttributes(part,limit=5){
  const items=[];
  function append(label,value){
    if(value===undefined||value===null||value==='')return;
    if(items.some(([other])=>other===label))return;
    items.push([label,Array.isArray(value)?value.join(', '):typeof value==='number'?n(value):typeof value==='boolean'?value?'да':'нет':String(value)]);
  }
  const tables={
    cpu:[['Сокет','socket'],['Ядра','cores'],['Потоки','threads'],['TDP, Вт','tdp|watts|powerW'],['Память','memoryType|memory']],
    board:[['Сокет','socket'],['Формат','form|formFactor'],['Память','memoryType|memory'],['Слоты RAM','ramSlots|memorySlots'],['PCIe','gpuSlots|pcieSlots'],['Накопители','driveSlots|storageSlots']],
    ram:[['Тип','memoryType|type|family'],['Объём, ГБ','gb|capacity|capacityGB'],['Частота, МГц','speed|mhz']],
    gpu:[['VRAM, ГБ','vram|vramGB'],['TDP, Вт','tdp|watts|powerW'],['Слоты','width|slots'],['Длина, мм','length|lengthMM|lengthMm'],['Производительность','compute'],['Майнинг','rate|hashrate']],
    drive:[['Интерфейс','interface|bus|family'],['Объём, ГБ','gb|capacity|capacityGB'],['Чтение, МБ/с','read|speed|io'],['Запись, МБ/с','write'],['Формат','formFactor']],
    psu:[['Мощность, Вт','watts|capacity|capacityW'],['КПД','efficiency'],['Формат','form|formFactor'],['Питание GPU','gpuConnectors|connectors']],
    cooling:[['Отвод тепла, Вт','tdp|capacityW|capacity|watts'],['Тип','type|family'],['Сокеты','sockets|socket'],['Шум','noise']],
    case:[['Формат','form|formFactor'],['Юниты','sizeU|u|rackU'],['Видеокарты','gpus|gpuSlots|slots'],['Отсеки','driveBays'],['Платы','formFactors|boards|forms']],
    link:[['Скорость, Гбит/с','networkGbps|storageGbps|speed|bandwidth|gbps'],['Интерфейс','connector|interface|family'],['Порты','ports'],['Мощность, Вт','idleW|watts|powerW']],
  };
  const labels=tables[categoryOf(part)]??[];
  for(const [label,keys] of labels){
    const value=keys.split('|').map(key=>part[key]).find(x=>x!==undefined);
    append(label,label==='КПД'&&typeof value==='number'?n(value*100)+'%':value);
  }
  append('Серия',part.family);
  return items.slice(0,limit);
}
function specRows(source){
  if(!source)return [];
  const limited=(key,unit)=>Number.isFinite(source[key])?n(source[key])+(unit?' '+unit:''):null;
  return [
    ['Под нагрузкой',limited('kw','кВт')],
    ['В простое',limited('idleKw','кВт')],
    ['VRAM на карту',limited('vram','ГБ')],
    ['VRAM всего',limited('gpuVramTotal','ГБ')],
    ['RAM',Number.isFinite(source.ramGb)?n(source.ramGb)+' ГБ'+(source.ecc?' ECC':''):null],
    ['Хранилище',limited('usableStorageGb','ГБ')],
    ['Сеть',limited('networkGbps','Гбит/с')],
    ['Чтение',limited('readMBps','МБ/с')],
    ['Запись',limited('writeMBps','МБ/с')],
    ['Производительность',limited('compute','')],
    ['Майнинг',limited('rate','')],
    ['Пик',limited('peakWatts','Вт')],
    ['Запас питания',limited('headroomW','Вт')],
    ['Тепловыделение',limited('heat','Вт')],
    ['Монтаж',source.u>0?n(source.u)+'U':source.hall===false?'Напольный':null],
  ].filter(([,value])=>value!==null);
}
function stats(fields){
  return fields.length?'<dl class="work-stats">'+fields.map(([title,value])=>
    '<div><dt>'+esc(title)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>':'';
}
function loadPlan(spec){
  if(!spec?.bottlenecks)return '';
  const units=[['Майнинг','mining','mineKw'],['Обучение','training','trainKw'],['API','api','apiKw'],['Хранилище','storage','storageKw']];
  return '<details class="work-presets"><summary>Режимы и ограничения</summary>'+
    stats(units.map(([label,mode,key])=>[label,n(spec[key])+' кВт · '+spec.bottlenecks[mode]]))+'</details>';
}
function comparison(view,stock){
  if(!view.compare.length)return '';
  const count=view.compare.length;
  const entries=view.compare.map(id=>parts()[id]).filter(Boolean);
  return '<section class="work-comparison" aria-label="Сравнение деталей"><div class="work-heading"><h3>Сравнение · '+count+'/4</h3>'+
    btn('Очистить','wCompareClear','','')+'</div>'+
    (count<2?'<p class="work-muted">Добавь ещё одну деталь для сравнения.</p>':'')+
    '<div class="work-compare-grid">'+entries.map(part=>'<article><div class="work-heading"><h4>'+esc(part.name)+'</h4>'+
      btn('Убрать','wCompare',part.id)+'</div>'+stats([['Цена',money(part.price)],['На складе',n(stockCount(stock,part.id))],...shortAttributes(part)])+'</article>').join('')+'</div></section>';
}
function card({part,issue},g,view,stock){
  const available=stockCount(stock,part.id);
  const picked=allInstalled(view.config).includes(part.id);
  const amount=view.quantities[part.id]??1;
  const locked=partLevel(part)>progression(g);
  return '<article class="work-part">'+partImage(part)+'<div class="work-heading"><h3>'+esc(part.name)+'</h3><span class="work-price">'+money(part.price)+'</span></div>'+
    stats(shortAttributes(part,4))+'<div class="work-part-tags">'+tag('Склад: '+available,available?'ok':'')+
    (picked?tag('В чертеже','mark'):'')+(locked?tag(unlockHint(part),'locked'):'')+'</div>'+
    (issue?'<p class="work-conflict">'+esc(issue)+'</p>':'')+'<div class="work-actions">'+
    btn(view.pickTarget?'Поставить в слот':'В чертёж','wUse',part.id,{cls:'work-primary',title:issue})+
    btn(view.compare.includes(part.id)?'Убрать из сравнения':'Сравнить','wCompare',part.id,{pressed:view.compare.includes(part.id)})+
    '</div><div class="work-buy"><label><span>Количество</span><input type="number" min="1" max="99" inputmode="numeric"'+attr('data-workshop-input','qty:'+part.id)+attr('value',amount)+
    '></label>'+btn('Купить '+money(part.price*amount),'wBuy',part.id,{disabled:locked||part.price*amount>g.cash||available+amount>99,title:locked?unlockHint(part):''})+'</div></article>';
}
function catalog(g,view,stock){
  const result=catalogRows(g,view,stock);
  const pages=Math.max(1,Math.ceil(result.length/pageSize));
  const current=Math.min(pages-1,Math.max(0,view.page??0));
  const cards=result.slice(current*pageSize,(current+1)*pageSize);
  return '<div class="work-filter"><label class="work-field"><span>Поиск по всему каталогу</span><input type="search" data-workshop-input="query" placeholder="Например, DDR5 или GPU"'+
    attr('value',view.query)+' maxlength="100"></label>'+
    '<label class="work-field"><span>Длина GPU, максимум мм</span><input type="number" min="80" max="600" inputmode="numeric" placeholder="Например, 220" data-workshop-input="maxMm"'+
    attr('value',view.maxMm??'')+'></label>'+
    '<div class="work-filter-pair">'+select('Показать','filter',filterLabels,view.filter)+
    select('Сортировка','sort',sortLabels,view.sort)+'</div></div>'+
    '<div class="work-categories" aria-label="Категории деталей">'+categories.map(({id,name})=>
      btn(name,'wCategory',id,{pressed:!view.query&&view.category===id})).join('')+'</div>'+
    (view.pickTarget?'<p class="work-muted">Подбор детали: '+esc(slotLabel(view.pickTarget.slot))+'. '+btn('К чертежу','wMode','builder')+'</p>':'')+
    comparison(view,stock)+'<div class="work-heading work-results"><h3>'+esc(view.query?'Результаты поиска':categories.find(c=>c.id===view.category)?.name??'Детали')+
    '</h3><span class="work-muted">'+n(result.length)+' поз.</span></div>'+
    (cards.length?'<div class="work-cards">'+cards.map(row=>card(row,g,view,stock)).join('')+'</div>':
    '<div class="work-empty"><strong>Не нашлось деталей</strong><p>Попробуй другой запрос или сбрось фильтры.</p>'+btn('Сбросить','wClearSearch')+'</div>')+
    (pages>1?'<div class="work-pages" aria-label="Страницы каталога">'+btn('Назад','wPage',current-1,{disabled:current<=0})+
      '<output>Страница '+(current+1)+' из '+pages+'</output>'+btn('Дальше','wPage',current+1,{disabled:current>=pages-1})+'</div>':'');
}
function requiredSlot(slot,id,i=null){
  const idx=Number.isInteger(i)?':'+i:'';
  const unit=Number.isInteger(i)?(i+1):'';
  return '<li><div><span class="work-slot-name">'+esc(slotLabel(slot))+(unit?' '+unit:'')+'</span><strong>'+
    esc(id?nameOf(id):slot==='link'?'Необязательно':'Не выбрано')+'</strong></div><div class="work-actions">'+
    btn(id?'Заменить':'Выбрать','wChooseSlot',slot+idx)+(id?btn('Убрать','wRemoveSlot',slot+idx):'')+'</div></li>';
}
function listSlot(config,slot){
  const lines=Array.isArray(config[slot])?config[slot]:[];
  return lines.map((id,i)=>requiredSlot(slot,id,i)).join('')+
    '<li><div><span class="work-slot-name">'+esc(slotLabel(slot))+'</span><strong>'+n(lines.length)+' добавлено</strong></div>'+
    btn('Добавить','wChooseSlot',slot+':'+lines.length)+'</li>';
}
function quoteShortage(quote,config,stock){
  if(quote?.missing&&typeof quote.missing==='object'&&!Array.isArray(quote.missing)){
    return Object.entries(quote.missing).filter(([,count])=>Number(count)>0);
  }
  if(Array.isArray(quote?.missing)&&quote.missing.every(entry=>entry?.id&&Number.isFinite(entry.quantity??entry.qty))){
    return quote.missing.map(entry=>[entry.id,entry.quantity??entry.qty]);
  }
  return Object.entries(countMap(allInstalled(config))).map(([id,count])=>[id,Math.max(0,count-stockCount(stock,id))]).filter(([,count])=>count);
}
function builder(g,view,stock){
  const config=view.config;
  const design=workshop.designWorkshopBuild(config);
  const quote=workshop.workshopQuote(g,config,view.presetId??undefined,view.editId===null?undefined:buildBy(g,view.editId)?.config);
  const missing=quoteShortage(quote?.error?null:quote,config,stock);
  const issueList=Array.from(new Set([...draftConflicts(config),...issueRows(design)]));
  const catalogCost=allInstalled(config).reduce((sum,id)=>sum+(parts()[id]?.price??0),0);
  const missingCost=missing.reduce((sum,[id,count])=>sum+(parts()[id]?.price??0)*count,0);
  const currentCost=!quote?.error&&Number.isFinite(quote?.cost)?quote.cost:missingCost;
  const buildIssue=issueText(design?.error);
  const lockedParts=missing.filter(([id])=>partLevel(parts()[id])>progression(g));
  const options=Object.entries(presets());
  return '<div class="work-heading"><h3>'+esc(view.editId===null?'Новый чертёж':'Замена деталей')+'</h3>'+btn('Очистить','wReset')+'</div>'+
    '<label class="work-field"><span>Имя узла</span><input type="text" data-workshop-input="name" maxlength="52" placeholder="Например, Узел рендера 01"'+attr('value',view.name)+'></label>'+
    (options.length?'<details class="work-presets"><summary>Загрузить пресет</summary><div class="work-preset-grid">'+options.map(([id,preset])=>
      '<article>'+btn(preset?.name??id,'wPreset',id,{pressed:view.presetId===id})+
      (preset?.description?'<small>'+esc(preset.description)+'</small>':'')+'</article>').join('')+'</div></details>':'')+
    '<ul class="work-slots" aria-label="Слоты сборки">'+
    categories.map(({slot})=>Array.isArray(config[slot])?listSlot(config,slot):requiredSlot(slot,config[slot])).join('')+'</ul>'+
    select('Массив накопителей','raid',[['none','Без RAID','Накопители работают без резервирования.'],['mirror','Зеркало (RAID 1)','Запись дублируется. Доступная ёмкость меньше.'],['stripe','Чередование (RAID 0)','Выше скорость, но отказ одного диска ломает массив.']],config.raid)+
    '<section class="work-summary"><h3>Проверка чертежа</h3>'+
    (issueList.length?'<ul class="work-issues">'+issueList.map(issue=>'<li>'+esc(issue)+'</li>').join('')+'</ul>':'<p class="work-valid">Компоненты совместимы.</p>')+
    stats([['Цена всех деталей',money(catalogCost)],['Докупить',money(currentCost)],...specRows(design?.spec)])+loadPlan(design?.spec)+
    (missing.length?'<p class="work-muted">Не хватает: '+missing.map(([id,qty])=>esc(nameOf(id))+' × '+n(qty)).join(', ')+'.</p>':'')+
    (lockedParts.length?'<p class="work-conflict">Закрытые детали: '+lockedParts.map(([id])=>esc(nameOf(id))+' · '+esc(unlockHint(parts()[id]))).join(', ')+'.</p>':'')+
    '<div class="work-actions">'+btn(view.editId===null?'Собрать из склада':'Заменить из склада','wBuild','',{cls:'work-primary',disabled:Boolean(buildIssue)||missing.length>0})+
    (missing.length?btn('Докупить и '+(view.editId===null?'собрать':'заменить')+' · '+money(currentCost),'wBuildBuy','',
      {disabled:Boolean(buildIssue)||lockedParts.length>0||currentCost>g.cash}):'')+'</div></section>';
}
function warehouse(g,view,stock,location){
  const ready=ownBuilds(g);
  const owned=Object.entries(stock).map(([id,count])=>[id,stockCount(stock,id)]).filter(([id,count])=>count>0&&own(parts(),id));
  owned.sort(([a],[b])=>order.compare(nameOf(a),nameOf(b)));
  return '<section class="work-builds"><div class="work-heading"><h3>Готовые узлы</h3><span class="work-muted">'+ready.length+'</span></div>'+
    (ready.length?ready.map(build=>{
      const id=String(build.id);
      const expanded=view.selectedBuild===id;
      const used=build.rigId!==null&&build.rigId!==undefined;
      const spec=workshop.designWorkshopBuild(build.config).spec;
      const hall=Boolean(location.rack)||Array.isArray(g.systems?.[g.room]?.units);
      const isRackForm=(spec?.u??0)>0;
      const locationText=hall&&location.rack?'в стойку '+location.rack+(Number.isInteger(location.sourceSlot)?' (место '+(location.sourceSlot+1)+')':'')+(Number.isInteger(location.u)?', U'+(location.u+1):''):
        !hall&&Number.isInteger(location.slot)?'на место '+(location.slot+1):'';
      const rig=g.rigs?.find(row=>row.id===build.rigId);
      const installError=hall!==isRackForm?(hall?'Для стойки нужно рэковое шасси.':'Шасси для стойки устанавливается в машинном зале.'):
        !locationText?'Сначала выбери точку установки.':'';
      const serviceHere=!rig||rig.room===g.room;
      const canChange=!used||serviceHere&&(!rig||rig.mode==='idle');
      return '<article class="work-part"><div class="work-heading"><h4>'+esc(build.name??id)+'</h4>'+
        tag(used?'Установлен':'На складе',used?'ok':'')+'</div>'+
        stats(specRows(spec).slice(0,expanded?16:4))+(expanded?'<p class="work-muted">'+allInstalled(build.config).map(id=>esc(nameOf(id))).join(', ')+'</p>'+loadPlan(spec):'')+
        (!used&&installError?'<p class="work-muted">'+esc(installError)+'</p>':'')+
        (used&&!canChange?'<p class="work-muted">'+(serviceHere?'Останови нагрузку, чтобы обслужить узел.':'Переключись на площадку этого узла.')+'</p>':'')+
        '<div class="work-actions">'+btn(expanded?'Скрыть детали':'Детали','wSelectBuild',id,{pressed:expanded})+
        btn('Заменить детали','wEdit',id,{disabled:!canChange})+
        (!used?btn(locationText?'Установить '+locationText:'Установить','wInstall',id,{disabled:Boolean(installError),title:installError}):'')+
        (used?btn('Снять','wUninstall',id,{disabled:!canChange}):btn('Разобрать','wDismantle',id))+'</div></article>';
    }).join(''):'<p class="work-muted">Собери первый узел из деталей, чтобы установить его.</p>')+'</section>'+
    '<section class="work-owned"><div class="work-heading"><h3>Детали на складе</h3><span class="work-muted">'+owned.length+' поз.</span></div>'+
    (owned.length?'<ul>'+owned.map(([id,count])=>'<li><div><strong>'+esc(nameOf(id))+'</strong><span> × '+n(count)+'</span></div>'+
      btn('Продать одну','wSell',id)+'</li>').join('')+'</ul>':'<p class="work-muted">Купленные детали появятся здесь.</p>')+'</section>';
}
export function workshopPanel(g,view,location={}){
  const stock=stockFor(g);
  return '<section class="workshop" aria-label="Мастерская"><header class="work-heading"><div><h2>Мастерская</h2><p class="work-muted">Детали, сборки и склад</p></div>'+
    '<span class="work-balance">'+money(g.cash)+'</span></header>'+
    '<nav class="work-modes" aria-label="Раздел мастерской">'+Object.entries(modes).map(([id,label])=>
      btn(label,'wMode',id,{pressed:view.mode===id})).join('')+'</nav>'+
    (view.mode==='builder'?builder(g,view,stock):view.mode==='stock'?warehouse(g,view,stock,location):catalog(g,view,stock))+'</section>';
}
