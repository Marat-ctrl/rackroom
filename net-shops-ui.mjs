import {filterHardware,gpuLengthMm} from './catalog-fit.mjs';
import {usedGpuPrice,deliveryHours} from './used-gpu.mjs';
import {partImage,siteImage,categoryImage} from './art-image.mjs';
import {partsById,partsList} from './parts-catalog.mjs';
import {shopCart,shopCategories,shopHistory,shopOrderStatus,shopQuote,stores} from './net-shops.mjs';

const size=10;
const priceFmt=new Intl.NumberFormat('ru-RU',{style:'currency',currency:'USD',minimumFractionDigits:2});
const numberFmt=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=cents=>priceFmt.format(cents/100);
const num=v=>numberFmt.format(v);
const when=hour=>'День '+(Math.floor(hour/24)+1)+', '+String(Math.floor(hour)%24).padStart(2,'0')+':'+String(Math.floor(hour*60)%60).padStart(2,'0');
const attr=(key,value)=>value==null?'':' '+key+'="'+esc(value)+'"';
const opt=(value,name,selected)=>'<option value="'+esc(value)+'"'+(selected?' selected':'')+'>'+esc(name)+'</option>';
const action=(name,label,opts={})=>'<button type="button"'+attr('data-net-action',name)+attr('data-id',opts.id)+attr('data-store',opts.store)+attr('data-qty',opts.qty)+attr('data-page',opts.page)+
  (opts.primary?' class="net-primary"':'')+(opts.pressed!==undefined?attr('aria-pressed',String(opts.pressed)):'')+(opts.disabled?' disabled':'')+'>'+esc(label)+'</button>';
const heading=(name,caption,details)=>'<header class="net-service-head"><div class="net-muted">'+esc(caption)+'</div><h2>'+esc(name)+'</h2><p>'+esc(details)+'</p></header>';
const pill=text=>'<span class="net-pill">'+esc(text)+'</span>';
const text=(name,value)=>value?name+': '+value:'';
function info(p){
  switch(p.category){
    case 'gpu':return [gpuLengthMm(p)+' мм',text('VRAM',num(p.vram)+' ГБ'),text('Мощность',num(p.watts??p.kw*1000)+' Вт')];
    case 'cpu':return [String(p.socket),num(p.cores)+' ядер',num(p.tdp)+' Вт'];
    case 'ram':return [p.memoryType??p.memory,p.ecc?'ECC':'Без ECC',num(p.gb)+' ГБ'];
    case 'drive':return [p.interface??p.formFactor,num(p.capacity)+' ГБ',num(p.read)+' МБ/с'];
    case 'board':return [p.socket,p.memoryType??p.memory,p.formFactor??p.form];
    case 'psu':return [num(p.watts)+' Вт',p.formFactor??p.form,p.redundant?'Два ввода':null];
    case 'cooling':return [num(p.coolingWatts??p.tdp??p.capacityW)+' Вт',p.type];
    case 'link':return [p.role==='storage'?'HBA':'Сеть',num(p.storageGbps??p.networkGbps)+' Гбит/с'];
    case 'case':return [p.sizeU||p.u?num(p.sizeU??p.u)+'U':p.formFactor??p.form??p.formFactors?.join(', '),p.driveBays!==undefined?p.driveBays+' отсеков':null];
    default:return [];
  }
}
function filter(page,view,hasCheck){
  return '<form class="net-form net-shop-filter" data-net-action="shopFilter"><input type="hidden" name="store" value="'+esc(page)+'"><label>Поиск детали<input name="query" type="search" maxlength="70" value="'+esc(view.query??'')+'" placeholder="Название, DDR5, NVMe…"></label>'+
    '<label>Раздел<select name="category">'+opt('','Весь каталог',!view.category)+shopCategories.map(([id,n])=>opt(id,n,view.category===id)).join('')+'</select></label>'+
    '<label>Длина GPU, до мм<input name="maxMm" type="number" min="80" max="600" placeholder="220" value="'+esc(view.maxMm??'')+'"></label>'+
    '<label>Сортировка<select name="sort">'+opt('','По каталогу',!view.sort)+opt('api-watt','GPU: вычисления на ватт',view.sort==='api-watt')+'</select></label>'+
    (hasCheck?'<label class="net-check"><input name="compatible" type="checkbox" value="1"'+(view.compatible?' checked':'')+'>Под мою сборку</label>':'')+
    '<button type="submit">Найти</button></form>';
}
const tokenize=str=>String(str??'').toLowerCase().replaceAll('ё','е').trim();
const categoryNames=new Map(shopCategories);
const searchIndex=new Map(partsList.map(p=>[p.id,tokenize([p.id,p.category,p.name,p.family,...info(p),categoryNames.get(p.category)].join(' '))]));
const matches=(p,search)=>search.every(term=>searchIndex.get(p.id).includes(term));
function listing(g,part,store,view,issue){
  const offer=shopQuote(g,part.id,store);
  const selected=(view.compare??[]).includes(part.id);
  const watching=g.net.shops.watch.some(w=>w.partId===part.id&&w.store===store);
  const condition=offer.condition===null?'Новая':'Б/у · ресурс '+Math.round((1-offer.condition)*100)+'%';
  const delivery=when(offer.arrival)+(offer.later===null?'':' и '+when(offer.later));
  const price=money(offer.unitCents*offer.min);
  return '<article class="net-card net-part">'+partImage(part)+'<div class="net-part-desc"><h3>'+esc(part.name)+'</h3>'+
    '<dl class="net-part-facts"><div><dt>Состояние</dt><dd>'+esc(condition)+'</dd></div>'+
    '<div><dt>Всего'+(offer.min>1?' за '+offer.min+' шт.':'')+'</dt><dd class="net-money">'+price+'</dd></div>'+
    '<div><dt>Доставка</dt><dd>'+esc(delivery)+'</dd></div></dl>'+
    '<div class="net-muted">'+esc(info(part).filter(Boolean).join(' · '))+'</div>'+
    (offer.condition!==null&&part.category==='drive'?'<small class="net-muted">Наработка '+num(Math.round(offer.condition*part.endurance))+' ТБ записи</small>':'')+
    (issue?'<p class="net-status">'+esc(issue)+'</p>':'')+'</div><div class="net-part-buy">'+
    (offer.min>1?'<span class="net-muted">'+money(offer.unitCents)+' / шт.</span>':'')+
    '<div class="net-actions">'+action('shopAdd',offer.open?'В корзину'+(offer.min>1?' · '+offer.min+' шт.':''):'Пока недоступно',{id:part.id,store,primary:true,disabled:!offer.open})+
    action('wikiPart','Паспорт',{id:part.id})+action('upgradePart','Что изменится у меня?',{id:part.id,store})+action('shopCompare','Сравнить',{id:part.id,store,pressed:selected})+action('shopWatch',watching?'Не следить':'Следить',{id:part.id,store,pressed:watching})+'</div></div></article>';
}
function comparison(g,store,view){
  const ids=(view.compare??[]).filter(id=>partsById[id]).slice(0,4);
  if(!ids.length)return '';
  return '<section class="net-card"><h3>Сравнение деталей</h3><div class="net-scroll"><table class="net-table"><thead><tr><th>Модель</th><th>Характеристики</th>'+
    Object.values(stores).map(s=>'<th>'+esc(s.title)+'</th>').join('')+'<th></th></tr></thead><tbody>'+ids.map(id=>'<tr><th>'+esc(partsById[id].name)+'</th><td>'+esc(info(partsById[id]).filter(Boolean).join(' · '))+'</td>'+
      Object.keys(stores).map(key=>{const q=shopQuote(g,id,key);return '<td>'+money(q.unitCents)+(q.min>1?' · от '+q.min+' шт.':'')+(q.open?'':' · закрыто')+'</td>';}).join('')+
      '<td>'+action('shopCompare','Убрать',{id,store,pressed:true})+'</td></tr>').join('')+'</tbody></table></div></section>';
}
function accountOptions(view){
  const available=Array.isArray(view.accounts)&&view.accounts.length?view.accounts:[{id:'wallet',name:'Касса'}];
  return available.map(a=>{
    const id=typeof a==='string'?a:(Array.isArray(a)?a[0]:a.id);
    const label=typeof a==='string'?a:(Array.isArray(a)?a[1]:a.name??a.label??a.id);
    return opt(id,label+(Number.isFinite(a.balanceCents)?' · '+money(a.balanceCents):''),id===view.account);
  }).join('');
}
function cart(g,view){
  const {entries,totalCents}=shopCart(g);
  return '<section class="net-card net-cart"><h3>Корзина'+(entries.length?' · '+entries.length:'')+'</h3>'+
    (entries.length?'<div class="net-cart-lines">'+entries.map(l=>'<div class="net-row net-cart-line"><div><strong>'+esc(l.offer.part.name)+'</strong><small class="net-muted">'+esc(stores[l.store].title)+' · '+money(l.offer.unitCents)+' / шт. · '+when(l.offer.arrival)+
      (l.offer.later!==null?' и '+when(l.offer.later):'')+'</small>'+(view.compatibility?.(l.partId)?'<small class="net-status">'+esc(view.compatibility(l.partId))+'</small>':'')+'</div><form class="net-form" data-net-action="shopQty">'+
      '<input type="hidden" name="store" value="'+esc(l.store)+'"><input type="hidden" name="id" value="'+esc(l.partId)+'"><label><span class="net-muted">Штук</span><input aria-label="Количество: '+esc(l.offer.part.name)+'" type="number" min="'+l.offer.min+'" max="'+l.offer.max+'" name="qty" value="'+l.qty+'"></label><button type="submit">Изменить</button>'+
      action('shopQty','Убрать',{id:l.partId,store:l.store,qty:0})+'</form></div>').join('')+'</div>'+
      '<form class="net-form net-checkout" data-net-action="shopCheckout"><input type="hidden" name="key" value="'+g.net.shops.revision+'"><input type="hidden" name="total" value="'+totalCents+'">'+
      '<label>Оплатить со счёта<select name="account">'+accountOptions(view)+'</select></label><div><small class="net-muted">К оплате</small><br><strong>'+money(totalCents)+'</strong></div><button type="submit" class="net-primary">Оформить заказ</button></form>':
      '<p class="net-muted">Добавь детали из магазина. Они попадут на склад после доставки.</p>')+'</section>';
}
function watches(g){
  return '<section class="net-card"><h3>Отслеживаемые цены</h3>'+(g.net.shops.watch.length?'<div class="net-scroll"><table class="net-table"><thead><tr><th>Деталь</th><th>При подписке</th><th>Сейчас</th><th>Последние дни</th><th></th></tr></thead><tbody>'+
    g.net.shops.watch.map(w=>'<tr><th>'+esc(partsById[w.partId].name)+'<br><small>'+esc(stores[w.store].title)+'</small></th><td>'+money(w.startCents)+'</td><td>'+money(shopQuote(g,w.partId,w.store).unitCents)+'</td><td>'+
      shopHistory(g,w.partId,w.store).map(f=>'Д'+f.day+' '+money(f.cents)).join(' · ')+'</td><td>'+action('shopWatch','Не следить',{id:w.partId,store:w.store,pressed:true})+'</td></tr>').join('')+
    '</tbody></table></div>':'<p class="net-muted">Нажми «Следить» на детали, чтобы видеть изменение цены здесь.</p>')+'</section>';
}
function deliveries(g){
  const orders=g.net.shops.orders.slice(-36).reverse();
  const cards=(items,empty)=>items.length?'<div class="net-order-rows">'+items.map(o=>{
    const s=shopOrderStatus(o,g.hour);
    const received=s.delivered-o.returned;
    const delivery=s.due===null?'':s.due>g.hour?'Ожидается: '+when(s.due):'Ждёт места на складе';
    return '<article class="net-order"><div><h4>'+esc(partsById[o.partId].name)+'</h4><small class="net-muted">'+
      esc(stores[o.store].title)+' · №'+o.id+'</small></div><div><strong>'+esc(s.description)+'</strong><small>'+
      (received?'Доставлено на склад: '+received+' шт. · ':'')+(s.remaining?'В пути: '+s.remaining+' шт. · ':'')+
      (o.cancelled?'Отменено: '+o.cancelled+' шт. · ':'')+(o.returned?'Возвращено: '+o.returned+' шт. · ':'')+
      (delivery||when(o.created))+'</small></div><strong class="net-money">'+money((o.qty-o.cancelled-o.returned)*o.unitCents)+'</strong>'+
      '<div class="net-actions">'+(s.remaining?action('shopCancel','Отменить остаток',{id:o.id}):'')+
      (s.availableReturn&&s.returnUntil>=g.hour?action('shopReturn','Вернуть 1 шт.',{id:o.id})+'<small>до: '+when(s.returnUntil)+'</small>':'')+'</div></article>';
  }).join('')+'</div>':'<p class="net-muted">'+empty+'</p>';
  const inTransit=orders.filter(o=>shopOrderStatus(o,g.hour).remaining);
  const completed=orders.filter(o=>!shopOrderStatus(o,g.hour).remaining);
  const home=g.usedGpu, homeOrder=home?'<section class="net-card"><h3>Видеокарта для домашнего ПК</h3><p>'+
    (home.phase==='ordered'?'На домашний стол: '+when(home.due):['delivered','open'].includes(home.phase)?
      'На столе, можно забрать. Открой «Железо» в домашней комнате.':home.phase==='returned'?'Возвращена':
      home.phase==='cancelled'?'Заказ отменён':'Установлена в домашний ПК')+'</p>'+
    (g.systems[g.room]?.site==='bedroom'&&['delivered','open'].includes(home.phase)?
      action('netOpenUsedGpu','К коробке',{primary:true}):'')+'</section>':'';
  return homeOrder+'<section class="net-card"><h3>В пути</h3>'+cards(inTransit,'Нет заказов в пути.')+'</section>'+
    '<section class="net-card"><h3>Доставленные и закрытые</h3><p class="net-muted">Обычные заказы попадают на склад автоматически.</p>'+
    cards(completed,'Пока нет доставленных или закрытых заказов.')+'</section>';
}
export function recentOrders(g){
  return (g.net?.shops?.orders??[]).slice(-3).reverse().map(order=>{
    const status=shopOrderStatus(order,g.hour);
    return {title:partsById[order.partId]?.name??'Деталь',id:order.id,store:stores[order.store]?.title,
      status:status.description,delivery:status.due===null?'':when(status.due)};
  });
}
export function shopPage(g,page,view={}){
  if(!g.net?.shops)return '<p class="net-muted">История покупок недоступна.</p>';
  if(page==='delivery')return heading('Заказы','Покупки','Что уже доставлено и что ещё едет.')+
    (g.net.shops.cart.length?cart(g,view)+deliveries(g):deliveries(g)+cart(g,view))+watches(g);
  const meta=stores[page];
  if(!meta)return '';
  const query=tokenize(view.query).split(/\s+/).filter(Boolean);
  const check=typeof view.compatibility==='function'?view.compatibility:null;
  const shortlist=filterHardware(partsList.filter(p=>(!view.category||view.category===p.category)&&matches(p,query)),view);
  const candidates=view.compatible&&check?shortlist.filter(p=>!check(p.id)):shortlist;
  const pages=Math.max(1,Math.ceil(candidates.length/size)), current=Math.min(pages-1,Math.max(0,Math.floor(view.page)||0));
  const cards=candidates.slice(current*size,(current+1)*size).map(p=>listing(g,p,page,view,check?.(p.id)));
  const summary=shopCart(g), inCart=summary.entries.reduce((n,l)=>n+l.qty,0);
  const shelf={
    retail:['Новые детали','Доставка поштучно', 'Подходит для первой сборки и срочной замены.'],
    used:['Б/у детали','Проверяй ресурс','Сравни остаточный ресурс и срок возврата перед заказом.'],
    wholesale:['Оптовые партии','Раздельная доставка','Проверь минимальную партию и сроки обеих поставок.'],
  }[page];
  const storeBand='<div class="net-store-band">'+siteImage(page)+'<div><strong>'+shelf[0]+' · '+shelf[1]+
    '</strong><p>'+shelf[2]+'</p></div></div>';
  const shortcuts='<nav class="net-categories-art" aria-label="Быстрые разделы каталога">'+
    [['gpu','Видеокарты'],['cpu','Процессоры'],['ram','Память'],['drive','Диски']].map(([key,title])=>
      '<button type="button" data-net-action="shopCategory" data-id="'+key+'" data-store="'+page+'" aria-pressed="'+
      String(view.category===key)+'">'+categoryImage(key)+'<b>'+title+'</b></button>').join('')+'</nav>';
  const homeOffer=page==='used'&&g.systems[g.room]?.site==='bedroom'&&!g.usedGpu&&!g.rigs.some(r=>r.room===g.room&&r.slot===0)
    ?'<div class="net-row net-store-band"><div><strong>Видеокарта 8 ГБ для домашнего ПК</strong><p>Доставка к столу за '+deliveryHours+
      ' ч. Можно проверить под нагрузкой и вернуть.</p></div><button type="button" class="primary" data-net-action="usedGpuOrder">Заказать за '+usedGpuPrice+' $</button></div>':'';
  const cartShortcut='<button type="button" data-net-page="delivery">'+
    (inCart?'Корзина · '+inCart+' шт. · '+money(summary.totalCents):'Заказы и корзина')+'</button>';
  return heading(meta.title,meta.caption,meta.details+' Возврат: '+meta.warranty+' игровых ч. после доставки, если деталь на складе в исходном состоянии.')+storeBand+homeOffer+shortcuts+filter(page,view,Boolean(check))+comparison(g,page,view)+
    '<div class="net-shop-results"><div class="net-row"><p class="net-muted">'+candidates.length+' из '+partsList.length+' позиций · '+(current+1)+' / '+pages+'</p><div class="net-actions">'+cartShortcut+
    action('shopPage','Назад',{store:page,page:current-1,disabled:current<=0})+action('shopPage','Дальше',{store:page,page:current+1,disabled:current>=pages-1})+
    '</div></div>'+(cards.length?'<p class="net-inline-note">На карточке показана эта модель. Открой паспорт, чтобы сверить размеры и интерфейсы.</p><div class="net-shop-products">'+cards.join('')+'</div>':'<p class="net-muted">По этому запросу ничего нет.</p>')+'</div>';
}
