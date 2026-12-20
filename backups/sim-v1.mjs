export const rigs = {
  'gpu-used': {name:'GPU Б/У', price:170, kw:.64, rate:11, compute:1, vram:8, u:4},
  'gpu-efficient': {name:'GPU 16 ГБ', price:285, kw:.40, rate:13, compute:1.75, vram:16, u:4},
  'gpu-server': {name:'Сервер GPU 48 ГБ', price:680, kw:.82, rate:18, compute:4.2, vram:48, u:8, hall:true},
  asic: {name:'ASIC', price:420, kw:1.15, rate:20, compute:0, vram:0, u:4, hall:true}
};
export const contracts = {
  gpu:{name:'Аренда GPU',hours:24,pay:350,sla:.95,vram:8,net:1},
  colo:{name:'Колокация · 3 места',hours:30,pay:590,sla:.97,slots:3,kw:2,net:2},
  room:{name:'Аренда зала',hours:48,pay:1550,sla:.98,slots:12,kw:5,net:3}
};
export const models = {
  text:{name:'Классификатор текста',compute:31,vram:8,price:.54,demand:66},
  vision:{name:'Детектор изображений',compute:84,vram:16,price:.72,demand:120},
  dialog:{name:'Диалоговая модель',compute:175,vram:48,price:1.10,demand:155}
};
export const datasets = {
  standard:{name:'Базовый',price:85,score:61,work:1},
  clean:{name:'Проверенный',price:180,score:80,work:1.18}
};
export const hallPrice=675, roomPrice=1250;
const modes=['idle','mine','rent','train','serve'];
const freshRoom=()=>({power:true,feed:0,cool:0,ups:0,net:0,backup:4});
export function newGame(){
  return {cash:455,alt:0,btc:0,hour:0,stage:0,rooms:1,room:0,systems:[freshRoom()],rigs:[],nextId:1,
    contracts:[],model:null,ledger:[],marks:{bought:false,mined:false,sold:false,rented:false,served:false},
    last:{income:0,power:0,upkeep:0}, totals:{revenue:0,costs:0}};
}

const finite=(n,min=0,max=1e12)=>Number.isFinite(n)&&n>=min&&n<=max;
export function market(g){
  return {
    btc:69000*(1+.155*Math.sin(g.hour/27)+.087*Math.sin(g.hour/8)),
    difficulty:1+.16*Math.sin(g.hour/17)+Math.min(.4,g.hour/880),
    altToBtc:.0000176*(1+.13*Math.cos(g.hour/13)),
    tariff:.64+.22*(1+Math.sin((g.hour-4)*Math.PI/12))/2
  };
}
export function upgradePrice(g,key){
  const base={feed:350,cool:g.stage?360:82,ups:290,net:240}[key];
  return base*(1+g.systems[g.room][key]);
}
export function slotCount(g){return g.stage?12:6;}
export function roomLoad(g,room=g.room){
  const sys=g.systems[room], onsite=g.rigs.filter(x=>x.room===room);
  const clients=g.contracts.filter(c=>c.room===room);
  const base=g.stage?{feed:8,cool:4.2,net:5}:{feed:2.55,cool:1,net:1};
  const feed=base.feed+sys.feed*3.2, cool=base.cool+sys.cool*2.35, net=base.net+sys.net*4;
  const reservedSlots=clients.reduce((n,c)=>n+(contracts[c.key].slots||0),0);
  const reservedKw=clients.reduce((n,c)=>n+(contracts[c.key].kw||0),0);
  const reservedNet=clients.reduce((n,c)=>n+contracts[c.key].net,0)+(g.model?.phase==='live'&&g.model.room===room?1:0);
  const kw=onsite.reduce((n,x)=>n+(x.mode==='idle'?.023:rigs[x.kind].kw),0)+reservedKw;
  const occupied=new Set(onsite.map(x=>x.slot));
  const held=[];
  for(let i=0;i<slotCount(g)&&held.length<reservedSlots;i++) if(!occupied.has(i)) held.push(i);
  return {kw,feed,cool,net,reservedSlots,reservedKw,reservedNet,held,used:onsite.length,up:sys.power};
}

function log(g,label,sum,bucket=null){
  const row=bucket===null?null:g.ledger.find(r=>r.label===label&&r.hour===bucket);
  if(row)row.sum+=sum;
  else g.ledger.unshift({label,sum,hour:bucket??g.hour});
  if(g.ledger.length>85)g.ledger.length=85;
}
function cash(g,sum,label,bucket=null){
  g.cash+=sum;
  if(sum>0)g.totals.revenue+=sum;
  else g.totals.costs-=sum;
  if(label)log(g,label,sum,bucket);
}
function idle(g,ids){
  for(const rig of g.rigs) if(ids.includes(rig.id)) rig.mode='idle';
}
function selectGPU(g,ids,minVram=1){
  if(!Array.isArray(ids)||ids.length===0||new Set(ids).size!==ids.length)return null;
  const found=ids.map(id=>g.rigs.find(r=>r.id===id));
  return found.every(r=>r&&r.room===g.room&&rigs[r.kind].vram>=minVram&&!r.tripped&&['idle','mine'].includes(r.mode))?found:null;
}
export function dispatch(g, action, a={}) {
  const sys=g.systems[g.room];
  const rig=g.rigs.find(x=>x.id===a.id&&x.room===g.room);
  switch(action){
    case 'buy': {
      const offer=rigs[a.kind], load=roomLoad(g);
      if(!Object.hasOwn(rigs,a.kind)||!offer||offer.hall&&!g.stage)return 'Это оборудование доступно в машинном зале.';
      if(!Number.isInteger(a.slot)||a.slot<0||a.slot>=slotCount(g)||load.held.includes(a.slot)||g.rigs.some(x=>x.room===g.room&&x.slot===a.slot))return 'Выбери свободное место.';
      if(g.cash<offer.price)return 'Не хватает денег.';
      cash(g,-offer.price,offer.name);
      g.rigs.push({id:g.nextId++,kind:a.kind,slot:a.slot,room:g.room,mode:'idle',temp:23,tripped:false});
      g.marks.bought=true; return null;
    }
    case 'mode': {
      if(!rig)return 'Выбери оборудование.';
      if(!['idle','mine'].includes(a.mode)||!['idle','mine'].includes(rig.mode))return 'Оборудование уже выделено задаче.';
      if(a.mode==='mine'&&!sys.power)return 'Включи питание.';
      if(a.mode==='mine'&&rig.tripped)return 'Устройство остывает.';
      const candidate=roomLoad(g).kw+(a.mode==='mine'&&rig.mode!=='mine'?rigs[rig.kind].kw-.023:0);
      if(a.mode==='mine'&&candidate>roomLoad(g).feed)return 'На вводе не хватает мощности.';
      rig.mode=a.mode; return null;
    }
    case 'sellRig': {
      if(!rig||!['idle','mine'].includes(rig.mode))return 'Сначала освободи устройство от задачи.';
      cash(g,Math.round(rigs[rig.kind].price*.60),'Продажа оборудования');
      g.rigs=g.rigs.filter(x=>x.id!==rig.id); return null;
    }
    case 'swap':
      if(g.alt<.01)return 'Пока нечего обменивать.';
      g.btc+=g.alt*market(g).altToBtc; log(g,'Обмен RCK на BTC',0); g.alt=0; return null;
    case 'sellCoins':
      if(g.btc<1e-8)return 'Нет BTC для продажи.';
      cash(g,g.btc*market(g).btc,'Продажа BTC'); g.btc=0; g.marks.sold=true; return null;
    case 'hall':
      if(g.stage||g.cash<hallPrice)return 'Нужны '+hallPrice+' $ и доступ из гаража.';
      cash(g,-hallPrice,'Открытие машинного зала'); g.stage=1; return null;
    case 'expand':
      if(!g.stage||g.rooms>=4||g.cash<roomPrice)return 'Нужно '+roomPrice+' $. Максимум четыре зала.';
      cash(g,-roomPrice,'Дополнительный зал'); g.room=g.rooms++; g.systems.push(freshRoom()); return null;
    case 'room':
      if(!Number.isInteger(a.room)||a.room<0||a.room>=g.rooms)return 'Такого зала нет.';
      g.room=a.room; return null;
    case 'power':
      sys.power=Boolean(a.on); log(g,sys.power?'Питание включено':'Питание отключено',0); return null;
    case 'upgrade': {
      if(!['feed','cool','ups','net'].includes(a.key)||(a.key!=='cool'&&!g.stage)||sys[a.key]>=3)return 'Этот уровень недоступен.';
      const price=upgradePrice(g,a.key);
      if(g.cash<price)return 'Не хватает денег на улучшение.';
      sys[a.key]++; if(a.key==='ups')sys.backup+=4;
      cash(g,-price,{feed:'Электроввод',cool:'Охлаждение',ups:'ИБП',net:'Сеть'}[a.key]); return null;
    }
    case 'contract': {
      const offer=contracts[a.key], load=roomLoad(g);
      if(!g.stage||!Object.hasOwn(contracts,a.key))return 'Контракты доступны в дата-центре.';
      if(g.contracts.some(c=>c.key===a.key&&c.room===g.room))return 'Этот контракт уже действует в текущем зале.';
      if(!sys.power||load.reservedNet+offer.net>load.net)return 'Нужны питание и свободная пропускная способность.';
      const selected=a.key==='gpu'?selectGPU(g,a.ids||[],offer.vram):[];
      if(!selected||(a.key==='gpu'&&selected.length!==1))return 'Выбери один свободный GPU, минимум 8 ГБ.';
      const nextKw=load.kw+(offer.kw||0)+selected.reduce((sum,r)=>sum+(r.mode==='idle'?rigs[r.kind].kw-.023:0),0);
      if(load.used+load.reservedSlots+(offer.slots||0)>slotCount(g)||nextKw>load.feed||nextKw>load.cool)return 'В зале не хватает места, питания или охлаждения для SLA.';
      for(const r of selected)r.mode='rent';
      g.contracts.push({key:a.key,room:g.room,ids:selected.map(r=>r.id),elapsed:0,down:0});
      log(g,'Подписан договор: '+offer.name,0); g.marks.rented=true; return null;
    }
    case 'train': {
      if(!g.stage||g.model?.phase==='training'||g.model?.phase==='live')return 'Сначала останови текущую задачу.';
      if(!Object.hasOwn(models,a.key)||!Object.hasOwn(datasets,a.quality))return 'Выбери проект и датасет.';
      const spec=models[a.key], set=datasets[a.quality], selected=selectGPU(g,a.ids||[],spec.vram);
      if(!selected)return 'Выбери свободные GPU: каждому нужно не менее '+spec.vram+' ГБ VRAM.';
      if(g.cash<set.price)return 'Не хватает денег на датасет.';
      if(!sys.power||roomLoad(g).kw+selected.reduce((n,r)=>n+(r.mode==='idle'?rigs[r.kind].kw-.023:0),0)>roomLoad(g).feed)return 'Проверь питание.';
      cash(g,-set.price,'Датасет: '+set.name);
      for(const r of selected)r.mode='train';
      g.model={key:a.key,quality:a.quality,room:g.room,ids:selected.map(r=>r.id),phase:'training',
        work:0,target:spec.compute*set.work,score:0,requests:0,dropped:0,earned:0}; return null;
    }
    case 'deploy': {
      if(g.model?.phase!=='ready')return 'Модель ещё не готова.';
      const spec=models[g.model.key], selected=selectGPU(g,a.ids||[],spec.vram);
      if(!selected)return 'Выбери подходящие GPU для инференса.';
      if(!sys.power||roomLoad(g).reservedNet>=roomLoad(g).net)return 'Проверь питание и сеть.';
      if(roomLoad(g).kw+selected.reduce((n,r)=>n+(r.mode==='idle'?rigs[r.kind].kw-.023:0),0)>roomLoad(g).feed)return 'На вводе не хватает мощности.';
      for(const r of selected)r.mode='serve';
      g.model.phase='live'; g.model.room=g.room; g.model.ids=selected.map(r=>r.id); return null;
    }
    case 'stopModel':
      if(!['live','training'].includes(g.model?.phase))return 'Нет запущенной задачи.';
      idle(g,g.model.ids);
      if(g.model.phase==='live'){g.model.phase='ready';g.model.ids=[];} else g.model=null;
      return null;
    default:return 'Неизвестное действие.';
  }
}

function tick(g,step){
  const prices=market(g), efficiency=new Map();
  let totalPower=0, upkeep=0, apiIncome=0;
  const roomStatus=g.systems.map((sys,idx)=>{
    const load=roomLoad(g,idx);
    const gridOut=g.stage&&Math.floor(g.hour/24)%4===3&&(Math.floor(g.hour)%24===18||Math.floor(g.hour)%24===19);
    const online=sys.power&&(!gridOut||sys.ups>0&&sys.backup>0)&&load.kw<=load.feed+.00001;
    if(gridOut&&sys.power&&sys.ups>0)sys.backup=Math.max(0,sys.backup-step);
    if(!gridOut)sys.backup=Math.min(4+sys.ups*4,sys.backup+step);
    const roomTemp=22+Math.max(0,load.kw-load.cool)*68;
    for(const rig of g.rigs) {
      if(rig.room!==idx)continue;
      const gear=rigs[rig.kind], active=rig.mode!=='idle';
      const target=!online?18:!active?24:rig.tripped?Math.min(64,roomTemp):roomTemp+gear.kw*44;
      rig.temp+=(target-rig.temp)*(1-Math.exp(-step*.70));
      if(rig.temp>=96)rig.tripped=true;
      if(rig.temp<=63)rig.tripped=false;
      const factor=!online||rig.tripped?0:Math.min(1,Math.max(.4,1-(rig.temp-74)*.031));
      efficiency.set(rig.id,factor);
      if(rig.mode==='mine'){
        if(rig.kind==='asic')g.btc+=gear.rate*.0000176*factor*step/prices.difficulty;
        else g.alt+=gear.rate*factor*step/prices.difficulty;
        if(factor>0)g.marks.mined=true;
      }
    }
    upkeep+=g.stage?1.8:.22;
    if(online){
      const realLoad=load.reservedKw+g.rigs.filter(r=>r.room===idx).reduce((sum,r)=>sum+(r.mode==='idle'||r.tripped?.023:rigs[r.kind].kw),0);
      totalPower+=realLoad+.095+Math.min(load.cool,realLoad)*.26+sys.cool*.04+sys.ups*.045;
    }
    return {online,load,roomTemp};
  });
  const activeContracts=[];
  for(const c of g.contracts) {
    const spec=contracts[c.key], {online,load,roomTemp}=roomStatus[c.room];
    const good=online&&roomTemp<56&&load.reservedNet<=load.net&&c.ids.every(id=>(efficiency.get(id)||0)>.74);
    const contractStep=Math.min(step,spec.hours-c.elapsed);
    c.elapsed+=contractStep; if(!good)c.down+=contractStep;
    if(c.elapsed+1e-9<spec.hours)activeContracts.push(c);
    else {
      cash(g,spec.pay,'Аренда: '+spec.name);
      if(1-c.down/spec.hours+1e-9<spec.sla){
        const penalty=spec.pay*Math.min(.92,.20+c.down/spec.hours*.77);
        cash(g,-penalty,'Штраф SLA: '+spec.name);
      }
      idle(g,c.ids);
    }
  }
  g.contracts=activeContracts;
  const m=g.model;
  if(m&&['training','live'].includes(m.phase)){
    const compute=m.ids.reduce((n,id)=>{
      const r=g.rigs.find(r=>r.id===id);
      return n+rigs[r.kind].compute*(efficiency.get(id)||0);
    },0);
    const spec=models[m.key];
    if(m.phase==='training'){
      m.work=Math.min(m.target,m.work+compute*step);
      if(m.work>=m.target-1e-8){
        m.work=m.target; m.score=datasets[m.quality].score;
        m.phase='ready'; idle(g,m.ids); m.ids=[]; log(g,'Модель прошла оценку',0);
      }
    } else {
      const demand=spec.demand*(m.score/84)*(.87+.22*Math.sin(g.hour/9)**2);
      const served=Math.min(demand,compute*32)*step;
      m.requests+=served; m.dropped+=demand*step-served; m.earned+=served*spec.price;
      if(served>0){const payment=served*spec.price; cash(g,payment,'Запросы к модели',Math.floor(g.hour));apiIncome+=payment;g.marks.served=true;}
    }
  }
  const electricity=totalPower*prices.tariff*step, rent=upkeep*step;
  cash(g,-electricity,'Электричество',Math.floor(g.hour));
  cash(g,-rent,'Помещение и обслуживание',Math.floor(g.hour));
  g.last={income:apiIncome/step, power:totalPower,upkeep:upkeep+totalPower*prices.tariff};
}
export function advance(g,hours){
  if(!finite(hours,0,500))return;
  for(let left=hours;left>1e-8;){
    const step=Math.min(.25,left); g.hour+=step; tick(g,step); left-=step;
  }
}
export function encode(g){return JSON.stringify({version:1,game:g});}
export function decode(json){
  if(typeof json!=='string'||json.length>180000)throw Error('Файл слишком большой.');
  const payload=JSON.parse(json), g=payload?.game;
  const fail=()=>{throw Error('Сохранение Rackroom повреждено или не поддерживается.');};
  if(payload?.version!==1||!g||!finite(g.cash,-1e9)||!finite(g.alt)||!finite(g.btc)||!finite(g.hour)||
    ![0,1].includes(g.stage)||!Number.isInteger(g.rooms)||g.rooms<1||g.rooms>4||!g.stage&&g.rooms!==1||
    !Number.isInteger(g.room)||g.room<0||g.room>=g.rooms||!Array.isArray(g.systems)||g.systems.length!==g.rooms||
    !g.systems.every(s=>s&&typeof s.power==='boolean'&&['feed','cool','ups','net'].every(k=>Number.isInteger(s[k])&&s[k]>=0&&s[k]<=3)&&finite(s.backup,0,16))||
    !Array.isArray(g.rigs)||g.rigs.length>48||!Array.isArray(g.contracts)||g.contracts.length>12||
    !Array.isArray(g.ledger)||g.ledger.length>85||!Number.isSafeInteger(g.nextId)||g.nextId<1||
    !g.marks||!Object.keys(newGame().marks).every(k=>typeof g.marks[k]==='boolean')||
    !g.last||!['income','power','upkeep'].every(k=>finite(g.last[k]))||
    !g.totals||!finite(g.totals.revenue)||!finite(g.totals.costs))fail();
  const ids=new Map(), slots=new Set(), locked=new Set(), signed=new Set();
  for(const r of g.rigs) {
    if(!r||!Number.isSafeInteger(r.id)||r.id<=0||r.id>=g.nextId||ids.has(r.id)||!Object.hasOwn(rigs,r.kind)||
      !Number.isInteger(r.room)||r.room<0||r.room>=g.rooms||!Number.isInteger(r.slot)||r.slot<0||r.slot>=slotCount(g)||
      !modes.includes(r.mode)||!finite(r.temp,-20,300)||typeof r.tripped!=='boolean')fail();
    const key=r.room+':'+r.slot;
    if(slots.has(key))fail(); slots.add(key); ids.set(r.id,r);
  }
  const links=(list,room,mode)=>{
    if(!Array.isArray(list))fail();
    for(const id of list) {
      const r=ids.get(id);
      if(!r||locked.has(id)||r.room!==room||r.mode!==mode||!rigs[r.kind].vram)fail();
      locked.add(id);
    }
  };
  for(const c of g.contracts){
    if(!c||!Object.hasOwn(contracts,c.key)||!Number.isInteger(c.room)||c.room<0||c.room>=g.rooms||
      !finite(c.elapsed,0,contracts[c.key].hours)||!finite(c.down,0,c.elapsed+1e-6)||
      !Array.isArray(c.ids)||c.ids.length!==(c.key==='gpu'?1:0)||signed.has(c.key+':'+c.room))fail();
    signed.add(c.key+':'+c.room); links(c.ids,c.room,'rent');
  }
  if(g.model!==null){
    const m=g.model;
    if(!m||!Object.hasOwn(models,m.key)||!Object.hasOwn(datasets,m.quality)||!['training','ready','live'].includes(m.phase)||
      !Number.isInteger(m.room)||m.room<0||m.room>=g.rooms||!finite(m.target,1,1000)||!finite(m.work,0,m.target)||
      !finite(m.score,0,100)||!finite(m.requests)||!finite(m.dropped)||!finite(m.earned)||!Array.isArray(m.ids)||
      (m.phase==='ready'?m.ids.length!==0:m.ids.length===0))fail();
    links(m.ids,m.room,m.phase==='training'?'train':'serve');
  }
  if(g.rigs.some(r=>['rent','train','serve'].includes(r.mode)&&!locked.has(r.id))||
    g.ledger.some(row=>!row||typeof row.label!=='string'||row.label.length>120||!finite(row.sum,-1e12)||!finite(row.hour))||
    g.systems.some((_,room)=>{const l=roomLoad(g,room);return l.used+l.reservedSlots>slotCount(g);}))fail();
  return g;
}
