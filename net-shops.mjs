import {partsById,partCategories} from './parts-catalog.mjs';

export const stores=Object.freeze({
  retail:{title:'Контакт',caption:'Розничный магазин',details:'Новое железо поштучно. Курьер привезёт за 2 игровых часа.',min:1,max:10,warranty:24,delay:2},
  used:{title:'Второй слот',caption:'Барахолка',details:'Б/у детали с указанным износом. Привезём за 5 игровых часов.',min:1,max:1,warranty:8,delay:5},
  wholesale:{title:'Магистраль',caption:'Поставщик дата-центров',details:'Предзаказ от двух одинаковых деталей. Доставка двумя партиями.',min:2,max:20,warranty:48,delay:14}
});
const titles=Object.freeze({gpu:'Видеокарты',cpu:'Процессоры',ram:'Оперативная память',drive:'Накопители',board:'Материнские платы',psu:'Блоки питания',cooling:'Охлаждение',link:'Сетевые карты и HBA',case:'Корпуса и рамы'});
export const shopCategories=Object.freeze(partCategories.map(id=>[id,titles[id]]));
export const shopActions=['shopAdd','shopQty','shopCheckout','shopCancel','shopReturn','shopWatch'];
const maxLines=24,maxOrders=80,maxWatch=20;
const storeOf=id=>Object.hasOwn(stores,id)?stores[id]:null;
const int=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const hour=n=>Number.isFinite(n)&&n>=0&&n<=1e9;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const wear=v=>v===null||Number.isFinite(v)&&v>=0&&v<1;
const cents=v=>int(v,1,1e8);
const account=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9_-]{0,40}$/i.test(v);
const pick=(arr,id)=>arr.find(x=>x.id===id);
const scope=g=>g.stage?2:!Array.isArray(g.systems)?2:g.systems[0]?.site!=='bedroom'||g.systems[1]?.site==='garage'?1:0;

export function createShops(){
  return {version:1,nextId:1,revision:0,cart:[],orders:[],watch:[]};
}
function itemSeed(id){let n=0;for(const c of id)n=(n*31+c.charCodeAt(0))>>>0;return n;}
function dailyPrice(part,store,day){
  const n=itemSeed(part.id);
  const twist=((n%47+day*5)%7-3)*.008;
  return Math.round(part.price*100*(store==='retail'?1.04+twist:store==='wholesale'?.84+twist:.61+twist));
}
export function shopQuote(g,id,store,level=scope(g)){
  const part=partsById[id], meta=storeOf(store);
  if(!part||!meta)return null;
  const h=g.hour??0, day=Math.floor(h/24);
  const condition=store==='used'?Math.round((.14+(itemSeed(id)%45)*.01)*100)/100:null;
  return {part,store,condition,unitCents:dailyPrice(part,store,day),arrival:h+meta.delay,
    later:store==='wholesale'?h+meta.delay+10:null,warranty:meta.warranty,min:meta.min,max:meta.max,
    open:(part.level??0)<=level&&(store!=='wholesale'||level>=1)};
}
export function shopHistory(g,id,store){
  if(!partsById[id]||!storeOf(store))return [];
  const day=Math.floor(g.hour/24);
  return Array.from({length:Math.min(day+1,7)},(_,i)=>{
    const at=Math.max(0,day-6)+i;
    return {day:at+1,cents:dailyPrice(partsById[id],store,at)};
  });
}
export function shopCart(g){
  const entries=(g.net?.shops?.cart??[]).map(line=>({...line,offer:shopQuote(g,line.partId,line.store)})).filter(l=>l.offer);
  return {entries,totalCents:entries.reduce((n,l)=>n+l.qty*l.offer.unitCents,0)};
}
const safeQty=(l,min=0)=>int(l.qty,Math.max(storeOf(l.store)?.min??1,min),storeOf(l.store)?.max??0);
const validPart=v=>typeof v==='string'&&Object.hasOwn(partsById,v);
const lineKey=l=>l.store+':'+l.partId;
function unique(values){return new Set(values).size===values.length;}
export function normalizeShops(input){
  if(input===undefined)return createShops();
  if(!object(input)||input.version!==1||!int(input.revision,0,1e8)||!int(input.nextId,1,1e8)||
      !Array.isArray(input.cart)||input.cart.length>maxLines||!Array.isArray(input.orders)||input.orders.length>maxOrders||
      !Array.isArray(input.watch)||input.watch.length>maxWatch)return null;
  const cart=input.cart.map(l=>object(l)&&storeOf(l.store)&&validPart(l.partId)&&safeQty(l)?{store:l.store,partId:l.partId,qty:l.qty}:null);
  const watch=input.watch.map(l=>object(l)&&storeOf(l.store)&&validPart(l.partId)&&cents(l.startCents)&&hour(l.startHour)?
    {store:l.store,partId:l.partId,startCents:l.startCents,startHour:l.startHour}:null);
  const orders=input.orders.map(o=>{
    if(!object(o)||!int(o.id,1,input.nextId-1)||!storeOf(o.store)||!validPart(o.partId)||!safeQty(o)||
        !cents(o.unitCents)||!account(o.account)||!wear(o.condition)||(o.store==='used')!==(o.condition!==null)||
        !hour(o.created)||!Array.isArray(o.batches)||o.batches.length!==(o.store==='wholesale'?2:1)||!int(o.returned,0,o.qty)||
        !int(o.cancelled,0,o.qty))return null;
    const batches=o.batches.map(b=>object(b)&&int(b.qty,1,o.qty)&&int(b.delivered,0,b.qty)&&hour(b.due)&&b.due>=o.created?
      {qty:b.qty,due:b.due,delivered:b.delivered}:null);
    if(batches.includes(null)||batches.reduce((n,b)=>n+b.qty,0)!==o.qty)return null;
    const delivered=batches.reduce((n,b)=>n+b.delivered,0);
    if(o.returned>delivered||o.cancelled>o.qty-delivered)return null;
    return {id:o.id,partId:o.partId,store:o.store,qty:o.qty,unitCents:o.unitCents,account:o.account,condition:o.condition,
      created:o.created,batches,returned:o.returned,cancelled:o.cancelled};
  });
  if(cart.includes(null)||watch.includes(null)||orders.includes(null)||!unique(cart.map(lineKey))||
      !unique(watch.map(lineKey))||!unique(orders.map(o=>o.id)))return null;
  return {version:1,nextId:input.nextId,revision:input.revision,cart,orders,watch};
}
export function shopOrderStatus(order,h){
  const delivered=order.batches.reduce((n,b)=>n+b.delivered,0), remaining=order.qty-delivered-order.cancelled;
  const due=order.batches.find(b=>b.delivered<b.qty)?.due??null;
  const finalDelivery=order.batches.filter(b=>b.delivered>0).at(-1)?.due??null;
  return {delivered,remaining,availableReturn:Math.max(0,delivered-order.returned),due:remaining?due:null,returnUntil:
    finalDelivery===null?null:finalDelivery+stores[order.store].warranty,description:remaining?(due<=h?'Ожидает свободного места на складе':delivered?'Часть доставлена':'В пути'):
      delivered===order.returned?(order.returned?'Возвращён':'Отменён'):order.cancelled?'Остаток отменён':'Доставлен'};
}
function changeCart(g,args,replace,level){
  const shops=g.net.shops, {id,store}=args, offer=shopQuote(g,id,store,level);
  if(!offer)return 'Такой детали нет.';
  const i=shops.cart.findIndex(l=>l.partId===id&&l.store===store);
  const old=i===-1?0:shops.cart[i].qty;
  const qty=args.qty===undefined?offer.min:Number(args.qty);
  if(replace&&qty===0&&i!==-1){
    shops.cart.splice(i,1);shops.revision++;return null;
  }
  if(!offer.open)return 'Этот товар откроется после расширения площадки.';
  const total=replace?qty:old+qty;
  if(!int(qty,1,offer.max)||!int(total,offer.min,offer.max))return 'Допустимое количество: '+offer.min+'–'+offer.max+' шт.';
  if(i===-1&&shops.cart.length===maxLines)return 'Корзина заполнена. Оформи заказ или убери ненужные позиции.';
  const next={partId:id,store,qty:total};
  if(i===-1)shops.cart.push(next);else shops.cart[i]=next;
  shops.revision++;
  return null;
}
function checkout(g,args,hooks){
  const shops=g.net.shops, cart=shopCart(g);
  if(!cart.entries.length)return 'Корзина пуста.';
  if(Number(args.key)!==shops.revision)return 'Корзина изменилась. Сверь позиции перед заказом.';
  if(args.total!==undefined&&Number(args.total)!==cart.totalCents)return 'Цена изменилась. Сверь новую сумму перед заказом.';
  if(cart.entries.some(l=>!shopQuote(g,l.partId,l.store,hooks.level).open))return 'Одно из предложений больше недоступно.';
  const paidFrom=args.account||'wallet';
  if(!account(paidFrom))return 'Не удалось выбрать счёт.';
  const finished=shops.orders.filter(o=>{const s=shopOrderStatus(o,g.hour);return !s.remaining&&(!s.availableReturn||s.returnUntil<g.hour);});
  const prune=Math.max(0,shops.orders.length+cart.entries.length-maxOrders);
  if(prune>finished.length)return 'Слишком много открытых заказов.';
  const first=shops.nextId;
  if(!hooks.pay(cart.totalCents/100,'Заказ на комплектующие',paidFrom,'orders:'+first))return 'На выбранном счёте не хватает средств.';
  const expired=new Set(finished.slice(0,prune).map(o=>o.id));
  shops.orders=shops.orders.filter(o=>!expired.has(o.id));
  for(const {partId,store,qty,offer} of cart.entries){
    const firstQty=offer.later===null?qty:Math.ceil(qty/2);
    const batches=[{qty:firstQty,due:offer.arrival,delivered:0}];
    if(offer.later!==null)batches.push({qty:qty-firstQty,due:offer.later,delivered:0});
    shops.orders.push({id:shops.nextId++,partId,store,qty,unitCents:offer.unitCents,condition:offer.condition,
      account:paidFrom,created:g.hour,batches,cancelled:0,returned:0});
  }
  shops.cart=[];shops.revision++;
  return null;
}
export function shopAction(g,action,args,hooks){
  const shops=g.net?.shops;
  if(!shops)return 'Интернет ещё не настроен.';
  if(action==='shopAdd')return changeCart(g,args,false,hooks.level);
  if(action==='shopQty')return changeCart(g,args,true,hooks.level);
  if(action==='shopCheckout')return checkout(g,args,hooks);
  if(action==='shopWatch'){
    const {id,store}=args, offer=shopQuote(g,id,store);
    if(!offer)return 'Такой детали нет.';
    const index=shops.watch.findIndex(l=>l.partId===id&&l.store===store);
    if(index>=0){shops.watch.splice(index,1);return null;}
    if(shops.watch.length===maxWatch)return 'Список наблюдения заполнен.';
    shops.watch.push({partId:id,store,startCents:offer.unitCents,startHour:g.hour});return null;
  }
  if(!['shopCancel','shopReturn'].includes(action))return 'Неизвестное действие магазина.';
  const o=pick(shops.orders,Number(args.id));
  if(!o)return 'Заказ не найден.';
  const status=shopOrderStatus(o,g.hour), label=stores[o.store].title+': '+partsById[o.partId].name;
  if(action==='shopCancel'){
    if(!status.remaining)return 'Нет недоставленных деталей.';
    if(!hooks.refund(status.remaining*o.unitCents/100,'Отмена: '+label,o.account,'cancel:'+o.id))return 'Не удалось вернуть оплату.';
    o.cancelled+=status.remaining;return null;
  }
  if(!status.availableReturn||status.returnUntil<g.hour)return 'Срок возврата закончился или деталь уже возвращена.';
  if(!hooks.remove(o.partId,o.condition))return 'Сначала верни эту деталь на склад; состояние должно совпадать с полученным.';
  if(!hooks.refund(o.unitCents/100,'Возврат: '+label,o.account,'return:'+o.id+':'+o.returned)){
    hooks.receive(o.partId,o.condition);return 'Не удалось вернуть оплату.';
  }
  o.returned++;return null;
}
export function stepShops(g,hooks){
  for(const o of (g.net?.shops?.orders??[])){
    let remaining=shopOrderStatus(o,g.hour).remaining;
    if(!remaining)continue;
    for(const b of o.batches){
      if(b.due>g.hour)break;
      while(remaining>0&&b.delivered<b.qty){
        if(!hooks.receive(o.partId,o.condition))break;
        b.delivered++;remaining--;
        hooks.delivered?.(o.partId,o.id,b.delivered===b.qty,remaining);
      }
    }
  }
}
