import {shopQuote} from './net-shops.mjs';
import {removeWorkshopStock,receiveWorkshopStock,workshopStock} from './workshop.mjs';

export const garageArchiveDisk='drive-shale-01';
const EPS=1e-8, maxTime=1e9, readerKW=.18;
const offers=Object.freeze({
  first:Object.freeze({tag:'first',title:'Собрать архив к утру',name:'Студия «Зерно»',sizeGB:168,deadlineHours:16,workHours:6,reward:92,advance:22,termsHours:4,clearanceHours:8}),
  repeat:Object.freeze({tag:'repeat',title:'Второй сезон',name:'Студия «Зерно»',sizeGB:226,deadlineHours:18,workHours:8,reward:148,advance:0,termsHours:4,clearanceHours:4})
});
const final=new Set(['paid','missed','cancelled']);
const states=new Set(['awaiting','processing','invoice',...final]);
const garageRoom=g=>g.systems?.findIndex(room=>room&&!Array.isArray(room.units)&&room.site!=='bedroom')??-1;
const blank=()=>({version:1,nextId:1,reputation:0,fulfilled:0,missed:0,current:null});
const num=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;
const hours=(offer,wear)=>offer.workHours+wear*4+(wear>=.45?1.25:0);
const amount=(a,b)=>Math.max(0,Math.min(a,b));
const clock=g=>g.hour??0;

function stockStatus(g){
  const pool=g.workshop?.usedDrives?.[garageArchiveDisk]??[];
  return {new:Math.max(0,(workshopStock(g)[garageArchiveDisk]??0)-pool.length),
    used:pool.length,wear:pool.length?Math.min(...pool):null};
}
function warehouse(g,order){
  if(order?.held&&receiveWorkshopStock(g,garageArchiveDisk,order.returnWear))order.held=false;
}
const post=(hooks,order,key,title,body,hour)=>hooks.mail?.({
  id:'studio-'+order.id+'-'+key,title,body,cta:key==='late'?'Открыть выписку':'Открыть заказ',page:key==='late'?'bank':'client',hour
});
function prepare(g,state,repeat,hooks){
  const offer=repeat?offers.repeat:offers.first;
  const accepted=clock(g);
  const advance=hooks.credit?offer.advance:0;
  state.current={id:state.nextId++,tag:offer.tag,stage:'awaiting',accepted,deadline:accepted+offer.deadlineHours,advance,reversed:false,
    wear:null,returnWear:null,held:false,start:null,remaining:null,finished:null,expected:null,due:null,lateMail:false};
  if(advance)hooks.credit(advance,'Оплата: аванс студии «Зерно»');
}
function refundAdvance(order,hooks){
  if(order.advance&&!order.reversed&&hooks.credit){
    order.reversed=true;
    hooks.credit(-order.advance,'Оплата: возврат аванса студии «Зерно»');
  }
}
export function garageClientDraw(g,room){
  const current=g.garageClient?.current;
  return current?.stage==='processing'&&room===garageRoom(g)&&g.systems[room]?.power?readerKW:0;
}
export function garageClientView(g){
  const room=garageRoom(g), locked=room<0||Boolean(g.scenario||g.challenge);
  const state=g.garageClient??blank(), order=state.current, now=clock(g), stock=stockStatus(g);
  const offer=order?offers[order.tag]:state.reputation>0?offers.repeat:offers.first;
  const quote=store=>{
    const row=shopQuote(g,garageArchiveDisk,store);
    const wear=row.condition??0;
    return {price:row.unitCents/100,wear,arrival:row.arrival,finish:row.arrival+hours(offer,wear)};
  };
  return {target:garageArchiveDisk,room,locked,now,state,order,offer,stock,options:{retail:quote('retail'),used:quote('used')},
    referenceDeadline:order?.deadline??now+offer.deadlineHours,readerKW,
    overdue:order?.stage==='invoice'&&now>=order.expected-EPS&&now<order.due-EPS};
}
export function garageClientAction(g,action,args={},hooks={}){
  const room=garageRoom(g);
  if(room<0||g.scenario||g.challenge)return 'Заказ студии доступен после открытия гаража в основной игре.';
  const state=g.garageClient??=blank(), order=state.current, now=clock(g);
  if(action==='clientAccept'||action==='clientRepeat'){
    if(order&&!final.has(order.stage))return 'Сначала закончи действующий заказ.';
    if(order?.held)return 'Сначала освободи место на складе для использованного диска.';
    if(action==='clientRepeat'&&state.reputation<1)return 'Студия предложит повторный заказ после первой успешной сдачи.';
    prepare(g,state,state.reputation>0,hooks);return null;
  }
  if(action==='clientReserve'){
    if(order?.stage!=='awaiting')return 'Сейчас нет заказа, ожидающего диск.';
    if(now>=order.deadline-EPS)return 'Срок заказа закончился.';
    if(!['new','used'].includes(args.key))return 'Выбери новый или б/у накопитель.';
    const stock=stockStatus(g), wear=args.key==='used'?stock.wear:0;
    if(!stock[args.key]||!removeWorkshopStock(g,garageArchiveDisk,wear))return 'Такого диска ещё нет на складе. Проверь поставку.';
    order.wear=wear;order.returnWear=wear;order.held=true;order.start=now;
    order.remaining=hours(offers[order.tag],wear);order.stage='processing';
    return null;
  }
  if(action==='clientCancel'){
    if(!order||!['awaiting','processing'].includes(order.stage))return 'Этот заказ уже нельзя отменить.';
    order.stage='cancelled';state.missed++;state.reputation=Math.max(0,state.reputation-1);refundAdvance(order,hooks);warehouse(g,order);
    return null;
  }
  return 'Неизвестное действие заказа.';
}
export function stepGarageClient(g,dt,hooks={}){
  if(!num(dt,0,500)||dt===0||g.scenario||g.challenge)return;
  const state=g.garageClient, order=state?.current, room=garageRoom(g), now=clock(g);
  if(!order||room<0)return;
  const offer=offers[order.tag];
  if(order.stage==='processing'){
    const from=Math.max(now-dt,order.start), till=Math.min(now,order.deadline), span=Math.max(0,till-from);
    if(span&&g.systems[room]?.power&&(hooks.powered?.(room)??true)){
      const work=amount(span,order.remaining);
      order.remaining-=work;
      order.returnWear=Math.min(1,order.returnWear+work*.0015);
      if(order.remaining<=EPS){
        order.remaining=0;order.stage='invoice';order.finished=from+work;
        order.expected=order.finished+offer.termsHours;order.due=order.finished+offer.clearanceHours;
        warehouse(g,order);
        post(hooks,order,'finished','Архив принят','Студия приняла архив. В срок оплаты деньги ещё не в кассе.',order.finished);
      }
    }
  }
  if(['awaiting','processing'].includes(order.stage)&&now>=order.deadline-EPS){
    order.stage='missed';state.missed++;state.reputation=Math.max(0,state.reputation-1);
  }
  if(order.stage==='missed'||order.stage==='cancelled')refundAdvance(order,hooks);
  if(order.stage==='invoice'){
    if(order.due>order.expected+EPS&&now>=order.expected-EPS&&!order.lateMail){
      order.lateMail=true;
      post(hooks,order,'late','Студия задерживает перевод','Платёж задержался на сверке. До конца указанного окна деньги не поступят; проверь резерв на свет.',order.expected);
    }
    if(now>=order.due-EPS&&hooks.credit){
      order.stage='paid';state.fulfilled++;state.reputation=Math.min(5,state.reputation+1);
      hooks.credit(offer.reward-order.advance,'Аренда: '+offer.name+', '+offer.title);
      post(hooks,order,'paid','Студия оплатила заказ','Выплата '+(offer.reward-order.advance)+' $ зачислена. Студия готова дать следующий заказ.',order.due);
    }
  }
  if(final.has(order.stage)||order.stage==='invoice')warehouse(g,order);
}
export function validateGarageClient(g){
  const s=g.garageClient;
  if(s===undefined)return true;
  if(!s||s.version!==1||!Number.isSafeInteger(s.nextId)||!num(s.nextId,1,1e8)||
     !Number.isSafeInteger(s.reputation)||!num(s.reputation,0,5)||!Number.isSafeInteger(s.fulfilled)||!num(s.fulfilled,0,s.nextId-1)||
     !Number.isSafeInteger(s.missed)||!num(s.missed,0,s.nextId-1)||s.fulfilled+s.missed>=s.nextId||s.reputation>s.fulfilled)return false;
  const o=s.current;
  if(o===null)return s.nextId===1;
  if(!o||!Object.hasOwn(offers,o.tag)||!states.has(o.stage)||o.id!==s.nextId-1||!Number.isSafeInteger(o.id)||o.id<1||
    !num(o.accepted,0,Math.min(maxTime,clock(g)+EPS))||o.deadline!==o.accepted+offers[o.tag].deadlineHours||
    typeof o.held!=='boolean'||typeof o.lateMail!=='boolean'||
    ![0,offers[o.tag].advance].includes(o.advance)||typeof o.reversed!=='boolean'||
    o.reversed&&(!o.advance||!['cancelled','missed'].includes(o.stage)))return false;
  const withDisk=o.wear!==null, finished=o.finished!==null;
  if(withDisk){
    if(!num(o.wear,0,1)||!num(o.returnWear,o.wear,1)||!num(o.start,o.accepted,o.deadline)||
       !num(o.remaining,0,hours(offers[o.tag],o.wear)+EPS))return false;
  }else if(o.returnWear!==null||o.start!==null||o.remaining!==null||o.held)return false;
  if(finished){
    if(!withDisk||o.remaining!==0||!num(o.finished,o.start,o.deadline+EPS)||o.expected!==o.finished+offers[o.tag].termsHours||
       o.due!==o.finished+offers[o.tag].clearanceHours)return false;
  }else if(o.expected!==null||o.due!==null||o.lateMail)return false;
  if(o.stage==='awaiting'&&(withDisk||finished)||o.stage==='processing'&&(!withDisk||!o.held||finished)||
    ['invoice','paid'].includes(o.stage)!==finished)return false;
  if(o.stage==='paid'&&(clock(g)+EPS<o.due||s.fulfilled<1))return false;
  return true;
}
