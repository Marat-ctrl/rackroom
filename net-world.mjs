import {tables,validRound,payoutFor} from './casino-games.mjs';
import {partsById,partsList} from './parts-catalog.mjs';
import {shopOrderStatus,shopQuote} from './net-shops.mjs';

const limits=Object.freeze({deposit:2000,stake:500,play:2000,balance:5000});
const pages=new Set(['retail','used','wholesale','delivery','bank','inbox','news','sell','client']);
const worldActions=new Set(['worldCasinoDeposit','worldCasinoWithdraw','worldCasinoPlay']);
const cashText=n=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:2})+' $';
const count=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const short=(s,max)=>typeof s==='string'&&s.length>0&&s.length<=max;
const amountInCents=x=>{
  if(!/^[0-9]{1,6}(?:[.,][0-9]{1,2})?$/.test(String(x)))return 0;
  return Math.round(Number(String(x).replace(',','.'))*100);
};

export function createWorld(){
  return {inbox:[],observedHour:null,seen:[],casino:{hidden:false,balance:0,revision:0,day:0,deposited:0,staked:0,net:0,rounds:[]}};
}

export function normalizeWorld(input){
  if(input===undefined)return createWorld();
  const bad=()=>{throw new Error('Недопустимый формат сохранения игровых сайтов.');};
  if(!input||typeof input!=='object')return bad();
  const {inbox,observedHour,seen,casino}=input;
  if(!Array.isArray(inbox)||inbox.length>32||!Array.isArray(seen)||seen.length>100||
    !seen.every(id=>short(id,96))||new Set(seen).size!==seen.length||
    (observedHour!==null&&!count(observedHour,1e12))||
    !casino||typeof casino.hidden!=='boolean'||!count(casino.balance,limits.balance)||!count(casino.revision,1e12)||
    !count(casino.day,1e12)||!count(casino.deposited,limits.deposit)||!count(casino.staked,limits.play)||
    !Number.isSafeInteger(casino.net)||Math.abs(casino.net)>1e12||
    !Array.isArray(casino.rounds)||casino.rounds.length>12)return bad();
  const messageIds=new Set();
  for(const row of inbox){
    if(!row||!short(row.id,96)||messageIds.has(row.id)||typeof row.read!=='boolean'||
      !short(row.title,100)||!short(row.body,300)||!short(row.cta,65)||!pages.has(row.page)||
      !Number.isFinite(row.hour)||row.hour<0||row.hour>1e12)return bad();
    messageIds.add(row.id);
  }
  for(const row of casino.rounds){
    if(!row||!count(row.id,casino.revision)||!count(row.stake,limits.stake)||row.stake<100||
      !validRound(row))return bad();
  }
  return {
    inbox:inbox.map(({id,title,body,read,cta,page,hour})=>({id,title,body,read,cta,page,hour})),
    observedHour,seen:[...seen],
    casino:{hidden:casino.hidden,balance:casino.balance,revision:casino.revision,day:casino.day,deposited:casino.deposited,staked:casino.staked,
      net:casino.net,rounds:casino.rounds.map(({id,guess,result,stake,payout,game})=>({id,guess,result,stake,payout,...(game?{game}:{})}))},
  };
}

function casinoDay(hour,c){
  const day=Math.floor(hour/24);
  return day===c.day?{day,deposited:c.deposited,staked:c.staked}:{day,deposited:0,staked:0};
}

export const worldLiquid=g=>(g.net?.world?.casino.balance??0)/100;
export const worldHasPending=()=>false;

export function casinoStatus(g){
  const c=g.net?.world?.casino??createWorld().casino;
  const {deposited,staked}=casinoDay(g.hour,c);
  return {...c,key:'casino-'+c.revision,depositLeft:Math.min(limits.balance-c.balance,limits.deposit-deposited)/100,
    stakeLeft:Math.min(c.balance,limits.stake,limits.play-staked,Math.ceil((limits.balance-c.balance+1)/.98)-1)/100};
}

export function worldAction(g,action,args={},hooks={}){
  const world=g.net.world,c=world.casino;
  if(action==='worldRead'){
    const message=world.inbox.find(row=>row.id===args.id);
    if(!message)return 'Письмо не найдено.';
    message.read=true;
    return null;
  }
  if(action==='worldCasinoHidden'){
    if(args.hidden!==true&&args.hidden!==false&&args.hidden!=='true'&&args.hidden!=='false')return 'Выбери, показывать ли сайт.';
    c.hidden=args.hidden===true||args.hidden==='true';
    return null;
  }
  if(!worldActions.has(action))return 'Действие не найдено.';
  if(args.key!=='casino-'+c.revision)return 'Эта операция уже выполнена. Проверь баланс.';
  if(c.hidden&&action!=='worldCasinoWithdraw')return 'Сайт скрыт.';
  const amount=amountInCents(args.amount),clock=casinoDay(g.hour,c);
  if(!amount)return 'Укажи сумму с точностью до цента.';
  if(action==='worldCasinoDeposit'){
    if(amount+clock.deposited>limits.deposit||c.balance+amount>limits.balance)return 'Лимит пополнения: 20 $ в игровой день и не более 50 $ на счету.';
    if(!hooks.spendAvailable?.(amount/100,'В игровой зал',args.key))return 'Не хватает свободных средств. Кредит и резерв использовать нельзя.';
    c.balance+=amount;
    clock.deposited+=amount;
  }else if(action==='worldCasinoWithdraw'){
    if(amount>c.balance)return 'На счёте игрового зала меньше этой суммы.';
    if(!hooks.returnAvailable?.(amount/100,'Из игрового зала',args.key))return 'Не удалось вернуть сумму на расчётный счёт.';
    c.balance-=amount;
  }else{
    const id=args.game??'color';
    if(typeof id!=='string'||!Object.hasOwn(tables,id))return 'Выбери игру.';
    const game=tables[id];
    if(typeof args.guess!=='string'||!Object.hasOwn(game.options,args.guess))return 'Выбери исход.';
    if(amount<100||amount>limits.stake||amount>c.balance)return 'Размер ставки: от 1 до 5 $, в пределах остатка.';
    if(clock.staked+amount>limits.play)return 'Лимит ставок на игровой день исчерпан.';
    const win=Math.max(...game.results.map(r=>payoutFor(game,r,args.guess,amount)));
    if(c.balance-amount+win>limits.balance)return 'Сначала верни часть остатка на расчётный счёт.';
    const result=game.results[Math.floor((hooks.draw??Math.random)()*game.results.length)];
    const payout=payoutFor(game,result,args.guess,amount);
    c.balance+=payout-amount;
    c.net+=payout-amount;
    hooks.outcome?.((payout-amount)/100,'Игровой зал: раунд',args.key);
    clock.staked+=amount;
    c.rounds.unshift({id:c.revision,game:id,guess:args.guess,result,stake:amount,payout});
    if(c.rounds.length>12)c.rounds.length=12;
  }
  Object.assign(c,clock);
  c.revision++;
  return null;
}

function post(world,{id,title,body,page,cta,hour}){
  if(world.seen.includes(id))return;
  world.seen.unshift(id);
  if(world.seen.length>100)world.seen.length=100;
  world.inbox.unshift({id,title,body,page,cta,hour,read:false});
  if(world.inbox.length>32)world.inbox.length=32;
}

export function postWorldMail(g,message){
  const world=g.net?.world;
  if(!world||!message||!pages.has(message.page)||!short(message.id,96))return;
  post(world,{id:message.id,title:String(message.title).slice(0,100),body:String(message.body).slice(0,300),
    page:message.page,cta:String(message.cta).slice(0,65),hour:message.hour??g.hour});
}

const example=partsList.find(part=>part.category==='gpu'&&(part.level??0)===0);
function tradingExamples(g){
  return Object.fromEntries(['retail','used','wholesale'].map(store=>{
    const row=shopQuote(g,example.id,store);
    return [store,{price:row.unitCents/100,hours:(row.later??row.arrival)-g.hour,min:row.min,open:row.open,condition:row.condition}];
  }));
}

export function worldStories(g){
  const {retail,used,wholesale}=tradingExamples(g);
  return [
    {title:'Запуск сегодня',body:example.name+': '+cashText(retail.price)+' поштучно, '+retail.hours+' ч. Если железо простаивает, сравни переплату '+cashText(retail.price-used.price)+' с выручкой за '+(used.hours-retail.hours)+' ч ожидания.',page:'retail',cta:'Открыть розницу'},
    {title:'Есть время проверить б/у',body:'Та же '+example.name+': '+cashText(used.price)+', '+used.hours+' ч, износ '+Math.round(used.condition*100)+'%. Проверь состояние и срок возврата, прежде чем отдавать железо под SLA.',page:'used',cta:'Сравнить б/у'},
    {title:'Партия до открытия зала',body:'Партия '+example.name+': '+cashText(wholesale.price*wholesale.min)+' за '+wholesale.min+' шт., последняя часть через '+wholesale.hours+' ч. Две новые в рознице обойдутся в '+cashText(retail.price*wholesale.min)+'.'+(wholesale.open?'':' Опт откроется после переезда в гараж.'),page:'wholesale',cta:'Открыть опт'},
  ];
}

function shopMail(g,world){
  const shops=g.net.shops;
  for(const order of shops?.orders??[]){
    const part=partsById[order.partId], status=shopOrderStatus(order,g.hour);
    if(!part)continue;
    for(const [index,batch] of order.batches.entries()){
      if(batch.delivered===batch.qty)post(world,{id:'delivered:'+order.id+':'+index,
        title:'Детали на складе',body:part.name+': доставлено '+batch.delivered+' шт. из партии '+(index+1)+'. Проверь остальные позиции в заказе.',
        page:'delivery',cta:'Посмотреть заказ',hour:g.hour});
    }
    if(status.remaining&&status.due<=g.hour)post(world,{id:'delayed:'+order.id+':'+status.due,
      title:'Нет места для поставки',body:part.name+' ожидает приёмки. Освободи место на складе, чтобы курьер передал остаток заказа.',
      page:'delivery',cta:'Проверить поставку',hour:g.hour});
  }
}

function priceMail(g,world,day){
  for(const watch of g.net.shops?.watch??[]){
    const offer=shopQuote(g,watch.partId,watch.store);
    if(!offer||offer.unitCents>=watch.startCents)continue;
    post(world,{id:'price:'+watch.store+':'+watch.partId+':'+day,
      title:'Цена снизилась',body:offer.part.name+' стоит '+cashText(offer.unitCents/100)+' вместо '+cashText(watch.startCents/100)+' на момент подписки.',
      page:watch.store,cta:'Открыть магазин',hour:g.hour});
  }
}

export function stepWorld(g){
  const world=g.net.world, hour=Math.floor(g.hour);
  if(hour!==world.observedHour){
    world.observedHour=hour;
    const day=Math.floor(hour/24);
    priceMail(g,world,day);
    const electricity=g.ledger?.find(row=>row.label==='Электричество'&&row.sum<0&&row.hour>=day*24);
    if(electricity&&g.cash<80)post(world,{id:'power:'+day,title:'Электричество',body:'Расход за последний час: '+cashText(-electricity.sum)+'. Проверь остаток, резерв и счёт для оплаты энергии.',page:'bank',cta:'Настроить оплату',hour:g.hour});
    for(const row of g.ledger??[]){
      if(row.hour<hour-1||!row.label?.startsWith('Аренда:')||row.sum<=0)continue;
      post(world,{id:'rent:'+row.hour+':'+row.label.slice(0,60),title:'Клиент рассчитался',body:'Поступило '+cashText(row.sum)+'. Если стойка освободилась, проверь, не пора ли продать лишнее железо.',page:'sell',cta:'Открыть объявление',hour:row.hour});
    }
  }
  shopMail(g,world);
}
