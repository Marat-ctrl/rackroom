import {webAccounts} from './net-state.mjs';
import {projectModel} from './models.mjs';
import {clientReputation} from './campaign.mjs';

const cycleHours=24;
const clientPools={
  gpu:['Студия кадров','Лаборатория речи','Архив газет','Съёмочная группа'],
  colo:['Сеть магазинов','Хранилище чертежей','Картографическое бюро','Хостинг игр'],
  room:['Региональный хостинг','Видеоархив','Оператор резервных копий','Облачная студия']
};
const labels={gpu:'Аренда GPU',colo:'Колокация',room:'Аренда зала'};
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
export function knownClientId(offer){
  if(!Object.hasOwn(clientPools,offer?.key))return undefined;
  const index=clientPools[offer.key].indexOf(offer.client);
  return index<0?undefined:offer.key+':'+index;
}
export function offers(g){
  if(!g.stage)return [];
  const cycle=Math.floor(g.hour/cycleHours), seed=cycle*7+g.room*11;
  const variants=[
    {key:'gpu',hours:24+seed%3*6,pay:350+seed%5*16,sla:.95,vram:8,net:1,gpus:1,maxQuantity:3},
    {key:'colo',hours:30+seed%3*6,pay:455+seed%4*30,sla:.97,slots:1,u:8,kw:.8,net:1,maxQuantity:3},
    {key:'room',hours:48+seed%3*12,pay:1550+seed%5*115,sla:.98,kw:3.2+seed%4*.25,net:3,exclusive:true,maxQuantity:1}
  ];
  return variants.map((v,index)=>{
    const clients=clientPools[v.key], indexInPool=(seed+index)%clients.length, clientId=v.key+':'+indexInPool;
    const {trust,bonusPct}=clientReputation(g,clientId), baseBudget=Math.round(v.pay*(1.12+(seed+index)%4*.03));
    const rate=1+bonusPct/100;
    return {...v,id:cycle+':'+g.room+':'+v.key,key:v.key,name:labels[v.key],quantity:1,room:g.room,
      client:clients[indexInPool],clientId,trust,bonusPct,reputationBonus:bonusPct,
      basePay:v.pay,baseBudget,pay:Math.round(v.pay*rate),budget:Math.round(baseBudget*rate),
      expires:(cycle+1)*cycleHours};
  });
}
function scaleOffer(base,quantity,pay,sla){
  return {...base,quantity,pay,sla,
    ...(base.gpus?{gpus:base.gpus*quantity}:{}),
    ...(base.slots?{slots:base.slots*quantity}:{}),
    ...(base.u?{u:base.u*quantity}:{}),
    ...(base.kw?{kw:base.kw*quantity}:{}),
    ...(base.net?{net:base.net*quantity}:{}),
    budget:base.budget*quantity,basePay:base.basePay*quantity,baseBudget:base.baseBudget*quantity};
}
export function negotiate(g,id,terms={}){
  const base=offers(g).find(o=>o.id===id);
  if(!base)return {status:'rejected',reason:'Предложение истекло или относится к другому залу.'};
  const quantity=terms.quantity??1, sla=terms.sla??base.sla, pay=terms.pay??base.pay*quantity;
  if(!Number.isInteger(quantity)||quantity<1||quantity>base.maxQuantity)return {status:'rejected',reason:'Клиенту нужен объём от 1 до '+base.maxQuantity+'.'};
  if(!Number.isFinite(sla)||sla<.90||sla>1||!Number.isFinite(pay)||pay<1||pay>100000)return {status:'rejected',reason:'Проверь цену и SLA: доступность от 90% до 100%.'};
  const ideal=base.pay*quantity, cap=Math.round(base.budget*quantity*(1+(sla-base.sla)*3));
  if(sla<base.sla-.04-1e-8||pay>Math.max(cap*1.3,ideal*1.48))return {status:'rejected',reason:'Запрос не укладывается в бюджет или требования клиента.'};
  if(sla<base.sla-1e-8||pay>cap){
    const fixedSla=Math.max(sla,base.sla);
    const fixedPay=Math.min(Math.round(pay),cap);
    return {status:'counter',offer:scaleOffer(base,quantity,fixedPay,fixedSla),
      reason:sla<base.sla-1e-8?'Клиент согласен при исходном минимуме доступности.':'Клиент предлагает цену в пределах своего бюджета.'};
  }
  return {status:'accepted',offer:scaleOffer(base,quantity,Math.round(pay),sla),reason:'Условия подходят клиенту.'};
}
export function contractPenalty(offer,down){
  const loss=clamp(down/offer.hours,0,1);
  return 1-loss+1e-9<offer.sla ? offer.pay*Math.min(.92,.20+loss*.77) : 0;
}
const estimate=(hours,revenue,cost,extras)=>({available:true,hours,revenue,cost,net:revenue-cost,...extras});
const unavailable=reason=>({available:false,reason,net:null});
export function quoteOptions(g,gear,prices,offer,modelSpec,datasetSpec,horizon=24){
  if(!gear||!prices)return {horizon,mining:unavailable('Выбери оборудование.'),rental:unavailable('Выбери оборудование.'),model:unavailable('Выбери оборудование.')};
  const energy=gear.kw*prices.tariff*1.26, wear=gear.price/2800;
  const costPerHour=energy+wear;
  const isAsic=!gear.vram;
  const miningGross=gear.rate/prices.difficulty*(isAsic?.0000176:prices.altToBtc)*prices.btc;
  const mining=estimate(horizon,miningGross*horizon,costPerHour*horizon,
    {cashIn:0,release:0,qualifier:'Текущий курс, добыча ещё не продана',costPerHour,blocked:'1 устройство'});
  let rental=unavailable('Нет подходящего предложения на один GPU.');
  if(offer?.key==='gpu'&&offer.gpus===1&&gear.vram>=offer.vram){
    const hours=Math.min(horizon,offer.hours);
    const cost=costPerHour*hours;
    rental=estimate(horizon,offer.pay*hours/offer.hours,cost,{client:offer.client,release:offer.hours,cashIn:offer.hours<=horizon?offer.pay:0,
      allowedDown:offer.hours*(1-offer.sla),penaltyOneHour:contractPenalty(offer,1),worstPenalty:contractPenalty(offer,offer.hours),
      blocked:'1 GPU · сеть '+offer.net,qualifier:'Доход начисляется пропорционально; выплата в конце договора'});
  }
  let model=unavailable('Нет проекта или не хватает видеопамяти.');
  if(modelSpec&&datasetSpec&&gear.vram>=modelSpec.vram&&gear.compute>0){
    const overview=projectModel(modelSpec,datasetSpec,gear.compute,gear.kw,prices.tariff,horizon,1,gear.kw*.26);
    if(overview){
      const trainHours=overview.trainingHours,runHours=Math.max(0,horizon-trainHours);
      const requestRate=Math.min(gear.compute*32,overview.expectedDemand);
      const revenue=requestRate*modelSpec.price*runHours;
      model=estimate(horizon,revenue,revenue-overview.net+wear*horizon,
        {release:trainHours,breakEven:[overview.paybackLow,overview.paybackHigh],startup:overview.costBeforeRevenue,demand:overview.expectedDemand,requestRate,trainHours,
        blocked:'1 GPU; после обучения GPU понадобится для API',
        qualifier:'При текущем тарифе и оценочном спросе'});
    }
  }
  return {horizon,mining,rental,model};
}
export function asicStats(g,gear,prices,factor=1){
  const uptime=clamp(factor,0,1), nominalHashrate=gear.hashrate??gear.rate*6.4, hashrate=nominalHashrate*uptime;
  return {hashrate,nominalHashrate,watts:gear.kw*1000,
    efficiency:(gear.kw*1000)/nominalHashrate,difficulty:prices.difficulty,
    btcPerHour:gear.rate*.0000176*uptime/prices.difficulty,
    paidSharesPerHour:Math.round(hashrate*24/prices.difficulty),poolFee:0};
}
export const financeLabels={
  mining:'Продажа монет',rental:'Аренда',api:'Запросы к моделям',electricity:'Электричество',
  premises:'Аренда помещения',maintenance:'Обслуживание',penalty:'Штрафы SLA',capital:'Строительство и железо',
  data:'Датасеты',resale:'Продажа оборудования',loan:'Кредит',other:'Прочее'
};
export function record(g,category,amount){
  if(!Number.isFinite(amount)||amount===0)return;
  category=({model:'api',research:'data',assetSale:'resale'})[category]??category;
  if(!Object.hasOwn(financeLabels,category))category='other';
  g.finance??={};
  g.finance[category]??={income:0,expense:0};
  g.finance[category][amount>0?'income':'expense']+=Math.abs(amount);
}
export function finance(g){
  let income=0,expense=0;
  const rows=Object.entries(financeLabels).map(([key,label])=>{
    const row=g.finance?.[key]??{income:0,expense:0};
    income+=row.income;expense+=row.expense;
    return {key,label,...row,net:row.income-row.expense};
  });
  const revenue=g.totals?.revenue??income, costs=g.totals?.costs??expense;
  const roundTiny=n=>Math.abs(n)<.00001?0:n;
  const beforeIncome=roundTiny(revenue-income),beforeExpense=roundTiny(costs-expense);
  const operations=new Set(['mining','rental','api','electricity','premises','maintenance','penalty','data']);
  const operatingNet=rows.reduce((total,row)=>total+(operations.has(row.key)?row.net:0),0);
  const liquid=webAccounts(g), accruedUtility=g.net?.carry??0;
  return {rows,revenue,costs,net:revenue-costs,operatingNet,legacyIncome:beforeIncome,legacyExpense:beforeExpense,
    legacyNet:beforeIncome-beforeExpense,liquid,accruedUtility,cashDrift:roundTiny(g.cash+liquid-accruedUtility-((g.openingCash??455)+revenue-costs))};
}
