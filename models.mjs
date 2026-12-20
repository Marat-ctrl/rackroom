import {keyAction,serveKeys,validKeys} from './model-keys.mjs';
export const models = {
  text: {name:'Классификатор текста',compute:31,vram:8,price:.54,demand:66,difficulty:.24},
  vision: {name:'Детектор изображений',compute:84,vram:16,price:.72,demand:120,difficulty:.43},
  dialog: {name:'Диалоговая модель',compute:175,vram:48,price:1.10,demand:155,difficulty:.64}
};
export const datasets = {
  standard: {name:'Базовый',price:85,work:1,coverage:.72,cleanliness:.83,revision:'S-1'},
  clean: {name:'Проверенный',price:180,work:1.18,coverage:.93,cleanliness:.96,revision:'C-2'}
};
const depths=[1,1.25,1.5];
const portfolioLimit=24;
const phases=['training','ready','live','cancelled'];
const finite=(x,min=0,max=1e12)=>Number.isFinite(x)&&x>=min&&x<=max;
const billingModes=['api','subscription','both'];
const validName=name=>typeof name==='string'&&name.length<=56&&!/[\x00-\x1f\x7f]/.test(name);
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export function defaultModelPricing(key){
  return {mode:'api',apiPrice:models[key].price,subscriptionPrice:Math.round(models[key].price*40*.65*100)/100,quota:40};
}
function pricingProblem({mode,apiPrice,subscriptionPrice,quota}){
  if(!billingModes.includes(mode))return 'Выбери тариф: API, подписка или оба.';
  if(!finite(apiPrice,.01,4))return 'Цена запроса API должна быть от 0,01 до 4 $.';
  if(!finite(subscriptionPrice,.5,100))return 'Цена подписки за 24 часа должна быть от 0,50 до 100 $.';
  if(!Number.isInteger(quota)||!finite(quota,6,240))return 'Квота подписки: от 6 до 240 запросов за 24 часа.';
  return null;
}
function setPricing(project,args){
  const problem=pricingProblem(args);
  if(problem)return problem;
  const {mode,apiPrice,subscriptionPrice,quota}=args;
  const prior=project.billing??{apiEarned:project.earned,subscriptionEarned:0,subscriptionRequests:0,subscribers:0,availability:null};
  project.billing={...prior,mode,apiPrice:Math.round(apiPrice*100)/100,subscriptionPrice:Math.round(subscriptionPrice*100)/100,quota};
  if(mode==='api'){
    project.billing.subscribers=0;
    project.billing.availability=null;
  }
  if(mode==='subscription'&&project.queue>0){
    project.dropped+=project.queue;
    project.queue=0;
  }
  return null;
}


function heldOutScore(spec,set,exposure){
  // The held-out simulation has a fixed easy/ordinary/rare mix, separate from training.
  const trained=.55+.35*Math.min(1.25,Math.log1p(exposure)/Math.log(2));
  const groups=[
    ['Типовые',240,.14,1],
    ['Сложные',160,.34,.92],
    ['Редкие',80,.54,set.coverage]
  ];
  let hit=0;
  let sample=0;
  let seed=932117;
  const breakdown=groups.map(([label,count,base,coverage])=>{
    let correct=0;
    for(let i=0;i<count;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const threshold=seed/4294967296;
      const chance=Math.max(.08,Math.min(.99,trained*set.cleanliness*coverage+(set.coverage-.72)*.32+
        .21-base*spec.difficulty-((i%8)*.011)));
      if(threshold<chance)correct++;
    }
    hit+=correct;sample+=count;
    return {label,correct,count};
  });
  return {correct:hit,total:sample,score:Math.round(hit/sample*100),breakdown};
}

function projectRecord(id,key,quality,room,ids,training,version){
  const spec=models[key],set=datasets[quality];
  return {id,key,quality,room,ids,training,version,phase:'training',
    work:0,target:spec.compute*set.work*training,score:0,requests:0,dropped:0,earned:0,
    validation:null,queue:0,latency:0,costPerRequest:0,trainingCost:set.price,
    servingCost:0,history:[],datasetVersion:set.revision,coverage:set.coverage,net:1};
}

export function migrateModels(g){
  if(!Array.isArray(g.models)){
    g.models=[];
    if(g.model){
      const old=g.model;
      const record=projectRecord(1,old.key,old.quality,old.room,[...old.ids],1,1);
      const validation=old.phase==='training'?null:{correct:Math.round(old.score*4.8),total:480,score:old.score,breakdown:[],legacy:true};
      g.models.push({...record,...old,validation});
    }
  }
  g.nextModelId??=g.models.reduce((next,m)=>Math.max(next,m.id+1),1);
  delete g.model;
  return g;
}

function allowed(hook,fallback){
  if(hook===false)return fallback;
  if(typeof hook==='string'&&hook)return hook;
  return null;
}

function suitableGPUs(hooks,ids,requiredVram){
  if(!Array.isArray(ids)||ids.length===0||new Set(ids).size!==ids.length)return null;
  const selected=hooks.selectGPU(ids,requiredVram);
  if(!Array.isArray(selected)||selected.length!==ids.length||selected.some(r=>!r||!ids.includes(r.id)||!['idle','mine'].includes(r.mode)))return null;
  if(new Set(selected.map(r=>r.id)).size!==ids.length)return null;
  return selected;
}

function chosenModel(g,modelId,validPhases){
  if(modelId!=null)return g.models.find(m=>m.id===Number(modelId)&&validPhases.includes(m.phase));
  return g.models.findLast(m=>validPhases.includes(m.phase));
}

export function dispatchModel(g,action,args,hooks){
  if(!g.stage)return 'Модели доступны в дата-центре.';
  if(action==='issueKey'||action==='revokeKey'){
    const m=chosenModel(g,args.modelId,['live','ready']);
    return keyAction(m,g.hour,args.client,action,models[m?.key]?.price);
  }
  if(action==='modelPricing'){
    const project=chosenModel(g,args.modelId,['ready','live']);
    if(!project)return 'Тариф можно назначить только обученной модели.';
    return setPricing(project,args);
  }
  if(action==='train'){
    const {key,quality,ids,training=1}=args;
    if(!Object.hasOwn(models,key)||!Object.hasOwn(datasets,quality)||!depths.includes(training))return 'Выбери проект, датасет и объём обучения.';
    if(g.models.length>=portfolioLimit)return 'Каталог заполнен. Удали остановленную модель.';
    if(args.name!==undefined&&typeof args.name!=='string')return 'Укажи название модели.';
    const name=args.name?.trim()??'';
    if(!validName(name))return 'Название модели должно быть короче 57 символов, без управляющих символов.';
    const spec=models[key],set=datasets[quality];
    const selected=suitableGPUs(hooks,ids,spec.vram);
    if(!selected)return 'Выбери свободные GPU: каждому нужно не менее '+spec.vram+' ГБ VRAM.';
    if(g.cash<set.price)return 'Не хватает денег на датасет.';
    const problem=allowed(hooks.checkPower(selected),'На вводе не хватает мощности.');
    if(problem)return problem;
    const family=name.toLowerCase();
    const version=g.models.reduce((current,m)=>m.key===key&&(m.name??'').toLowerCase()===family?Math.max(current,m.version+1):current,1);
    const project=projectRecord(g.nextModelId++,key,quality,g.room,selected.map(r=>r.id),training,version);
    if(name)project.name=name;
    hooks.cash(-set.price,'Датасет: '+set.name);
    for(const r of selected)r.mode='train';
    g.models.push(project);
    return null;
  }
  if(action==='deploy'){
    const project=chosenModel(g,args.modelId,['ready']);
    if(!project)return 'Модель ещё не готова.';
    const spec=models[project.key],selected=suitableGPUs(hooks,args.ids,spec.vram);
    if(!selected)return 'Выбери свободные GPU для инференса с '+spec.vram+' ГБ VRAM.';
    const problem=allowed(hooks.checkPower(selected),'На вводе не хватает мощности.')||
      allowed(hooks.checkNetwork(selected),'Не хватает места на сетевом шкафу.');
    if(problem)return problem;
    for(const r of selected)r.mode='serve';
    project.phase='live';
    project.room=g.room;
    project.ids=selected.map(r=>r.id);
    hooks.log('Инференс: '+(project.name??spec.name),0);
    return null;
  }
  if(action==='stopModel'){
    const project=chosenModel(g,args.modelId,['live','training']);
    if(!project)return 'Нет запущенной задачи.';
    hooks.idle(project.ids);
    project.ids=[];
    if(project.phase==='live'){
      project.phase='ready';
      project.dropped+=project.queue;
      project.queue=0;
      project.latency=0;
    }else{
      project.phase='cancelled';
    }
    if(project.billing)project.billing.availability=null;
    hooks.log('Задача остановлена: '+(project.name??models[project.key].name),0);
    return null;
  }
  if(action==='forgetModel'){
    const project=chosenModel(g,args.modelId,['ready','cancelled']);
    if(!project)return 'Сначала останови модель.';
    g.models=g.models.filter(m=>m!==project);
    return null;
  }
  return 'Неизвестное действие с моделью.';
}

function recordRevenue(project,hour,served,rejected,revenue,cost){
  const bucket=Math.floor(hour);
  let row=project.history.at(-1);
  if(!row||row.hour!==bucket){
    row={hour:bucket,served:0,rejected:0,revenue:0,cost:0};
    project.history.push(row);
    if(project.history.length>36)project.history.shift();
  }
  row.served+=served;row.rejected+=rejected;row.revenue+=revenue;row.cost+=cost;
}

function priceResponse(ratio){
  return clamp(2/(1+ratio*ratio),.08,1.5);
}
function sellInference(m,spec,demand,capacity,step,hour){
  const billing=m.billing;
  let servedSubscription=0,subscriptionPayment=0,missedSubscription=0;
  const available=capacity*step;
  if(billing&&billing.mode!=='api'){
    const costPerSlot=billing.subscriptionPrice/billing.quota;
    const subscriberDemand=demand*(billing.mode==='both'?.52:1)*priceResponse(costPerSlot/(spec.price*.65));
    const requestedBefore= Math.floor(billing.subscribers)*billing.quota*step/24;
    const serviceRatio=requestedBefore>0?Math.min(1,available/requestedBefore):Number(capacity>0);
    const target=Math.min(500,subscriberDemand*24/billing.quota)*serviceRatio;
    const adjustment=1-Math.exp(-step/(target<billing.subscribers?4:6));
    billing.subscribers+=(target-billing.subscribers)*adjustment;
    const requested=Math.floor(billing.subscribers)*billing.quota*step/24;
    servedSubscription=Math.min(available,requested);
    missedSubscription=requested-servedSubscription;
    billing.availability=requested>0?servedSubscription/requested:null;
    subscriptionPayment=servedSubscription/billing.quota*billing.subscriptionPrice;
    billing.subscriptionRequests+=servedSubscription;
    billing.subscriptionEarned+=subscriptionPayment;
  }
  const apiDemand=!billing?demand:billing.mode==='subscription'?0:
    demand*(billing.mode==='both'?.48:1)*priceResponse(billing.apiPrice/spec.price);
  const keys=serveKeys(m,hour,step,available-servedSubscription);
  const apiAvailable=Math.max(0,available-servedSubscription-keys.served);
  const apiTotal=m.queue+apiDemand*step;
  const servedAPI=Math.min(apiTotal,apiAvailable);
  const missedAPI=Math.max(0,apiTotal-servedAPI-apiDemand*2);
  m.queue=Math.max(0,apiTotal-servedAPI-missedAPI);
  const apiPayment=keys.payment+servedAPI*(billing?.apiPrice??spec.price);
  if(billing)billing.apiEarned+=apiPayment;
  return {served:keys.served+servedAPI+servedSubscription,rejected:missedAPI+missedSubscription,apiPayment,subscriptionPayment,
    latency:capacity>0?.6+60*m.queue/(apiAvailable>0?apiAvailable/step:capacity):null};
}

export function stepModels(g,step,efficiency,gear,cash,log,config={}){
  const {tariff=0,canServe=()=>true}=typeof config==='number'?{tariff:config}:config;
  let income=0;
  const active=g.models.filter(m=>m.phase==='training'||m.phase==='live');
  if(!active.length)return 0;
  const byId=new Map(g.rigs.map(r=>[r.id,r]));
  for(const m of active){
    let compute=0,kw=0;
    for(const id of m.ids){
      const r=byId.get(id);
      const equipment=gear[r.kind], available=efficiency.get(id)||0;
      compute+=equipment.compute*available*(m.phase==='training'?(equipment.trainFactor??1):(equipment.apiFactor??1));
      if(available>0)kw+=m.phase==='training'?(equipment.trainKw??equipment.kw):(equipment.apiKw??equipment.kw);
    }
    const charge=kw*step*tariff;
    const spec=models[m.key],set=datasets[m.quality];
    if(m.phase==='training'){
      m.trainingCost+=charge;
      m.work=Math.min(m.target,m.work+compute*step);
      if(m.work>=m.target-1e-8){
        m.work=m.target;
        m.validation=heldOutScore(spec,set,m.work/(spec.compute*set.work));
        m.score=m.validation.score;
        m.phase='ready';
        for(const id of m.ids)byId.get(id).mode='idle';
        m.ids=[];
        log('Оценка модели: '+spec.name,0);
      }
    }else{
      const demand=spec.demand*(m.score/86)*(.83+.30*Math.sin(g.hour/9)**2);
      const capacity=canServe(m)?compute*32:0;
      const {served,rejected,apiPayment,subscriptionPayment,latency}=sellInference(m,spec,demand,capacity,step,g.hour);
      const payment=apiPayment+subscriptionPayment;
      m.requests+=served;
      m.dropped+=rejected;
      m.latency=latency;
      m.servingCost+=charge;
      m.costPerRequest=m.requests>0?m.servingCost/m.requests:0;
      m.earned+=payment;
      recordRevenue(m,g.hour,served,rejected,payment,charge);
      if(apiPayment>0)cash(apiPayment,'Запросы к модели',Math.floor(g.hour));
      if(subscriptionPayment>0)cash(subscriptionPayment,'Подписки на модель',Math.floor(g.hour));
      if(payment>0){
        income+=payment;
        g.marks.served=true;
      }
    }
  }
  return income;
}

export function projectModel(spec,set,compute,kw,tariff,horizon=24,training=1,overheadKw=0){
  if(!spec||!set||!finite(compute,.001)||!finite(kw)||!finite(tariff)||!finite(horizon,.01)||!depths.includes(training))return null;
  const trainingHours=spec.compute*set.work*training/compute;
  const expectedDemand=spec.demand*(heldOutScore(spec,set,training).score/86)*.98;
  const energyHourly=(kw+Math.max(0,overheadKw))*tariff;
  const incomeAt=scale=>Math.min(expectedDemand*scale,compute*32)*spec.price;
  const apiNetHourly=incomeAt(1)-energyHourly;
  const costBeforeRevenue=set.price+trainingHours*energyHourly;
  const cover=(gain)=>gain>0?trainingHours+costBeforeRevenue/gain:null;
  return {trainingHours,expectedDemand,costBeforeRevenue,apiNetHourly,
    paybackLow:cover(incomeAt(1.15)-energyHourly),paybackHigh:cover(incomeAt(.72)-energyHourly),
    horizon,net:-set.price-Math.min(horizon,trainingHours)*energyHourly+Math.max(0,horizon-trainingHours)*apiNetHourly};
}

export function validateModels(g,links,number=finite){
  if(!Array.isArray(g.models)||g.models.length>portfolioLimit||!Number.isSafeInteger(g.nextModelId)||g.nextModelId<1)return false;
  const ids=new Set();
  for(const m of g.models){
    if(!m||!Number.isSafeInteger(m.id)||m.id<1||m.id>=g.nextModelId||ids.has(m.id)||
      !Object.hasOwn(models,m.key)||!Object.hasOwn(datasets,m.quality)||!phases.includes(m.phase)||
      (m.name!==undefined&&(!validName(m.name)||!m.name||m.name!==m.name.trim()))||
      !Number.isInteger(m.room)||m.room<0||m.room>=g.rooms||!number(m.target,1,1000)||!number(m.work,0,m.target)||
      !number(m.score,0,100)||!Number.isSafeInteger(m.version)||m.version<1||!depths.includes(m.training)||
      !number(m.queue)||!number(m.requests)||!number(m.dropped)||!number(m.earned)||!number(m.trainingCost)||!number(m.servingCost)||!number(m.costPerRequest)||
      !number(m.coverage,0,1)||typeof m.datasetVersion!=='string'||m.datasetVersion.length>30||m.net!==1||
      !(m.latency===null||number(m.latency))||!Array.isArray(m.ids)||new Set(m.ids).size!==m.ids.length||
      !Array.isArray(m.history)||m.history.length>36||m.history.some(h=>!h||!['hour','served','rejected','revenue','cost'].every(k=>number(h[k]))))return false;
    if(!validKeys(m,g.hour,models[m.key].price))return false;
    if(m.billing!==undefined){
      const b=m.billing;
      if(!['ready','live'].includes(m.phase)||!b||typeof b!=='object'||Array.isArray(b)||pricingProblem(b)||
        !number(b.subscribers,0,500)||(b.mode==='api'&&b.subscribers!==0)||
        (b.availability!==null&&(!number(b.availability,0,1)||m.phase!=='live'||b.mode==='api'))||
        !number(b.subscriptionRequests,0,m.requests+1e-8)||!number(b.subscriptionEarned)||!number(b.apiEarned)||
        Math.abs(b.subscriptionEarned+b.apiEarned-m.earned)>1e-6*Math.max(1,m.earned)||
        b.mode==='subscription'&&m.queue!==0)return false;
    }
    const live=m.phase==='live',training=m.phase==='training';
    if(live||training){
      if(!m.ids.length)return false;
      links(m.ids,m.room,live?'serve':'train',models[m.key].vram);
    }else if(m.ids.length)return false;
    const v=m.validation;
    if(m.phase==='ready'||live){
      if(!v||!Number.isInteger(v.total)||v.total!==480||!Number.isInteger(v.correct)||!number(v.correct,0,v.total)||
        !Number.isInteger(v.score)||v.score!==m.score||!Array.isArray(v.breakdown)||v.breakdown.length>3||
        v.breakdown.some(group=>!group||typeof group.label!=='string'||group.label.length>30||
          !Number.isInteger(group.count)||!number(group.count,1,v.total)||!Number.isInteger(group.correct)||!number(group.correct,0,group.count)))return false;
    }else if(v!==null)return false;
    ids.add(m.id);
  }
  return true;
}
