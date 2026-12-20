import {garageClientView} from './garage-client.mjs';
import {partsById} from './parts-catalog.mjs';
import {partImage} from './art-image.mjs';

const number=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const money=n=>number.format(n)+' $';
const absolute=hour=>{
  const minute=Math.floor(hour*60+1e-8);
  return 'день '+(1+Math.floor(minute/1440))+', '+String(Math.floor(minute/60)%24).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
};
const row=(heading,details,side='')=>'<div class="row"><div><b>'+heading+'</b><small>'+details+'</small></div>'+side+'</div>';
const control=(action,title,{key,id,primary=false}={})=>'<button type="button" data-action="'+action+'"'+
  (key?' data-key="'+key+'"':'')+(id?' data-id="'+id+'"':'')+(primary?' class="primary"':'')+'>'+title+'</button>';
const value=(n,unit=' ч')=>number.format(Math.max(0,n))+unit;
function stores(v){
  const cards=[['retail','Новый из розницы'],['used','Б/у с барахолки']].map(([key,title])=>{
    const option=v.options[key], margin=v.referenceDeadline-option.finish;
    return row(title,money(option.price)+' · доставка '+value(option.arrival-v.now)+' · '+(option.wear?'износ '+Math.round(option.wear*100)+'%':'без износа')+
      '<br>Оценка с новой покупкой: '+(margin>=0?'запас '+value(margin):'опоздание '+value(-margin))+
      (option.wear>=.45?' · повторная сверка архива':''),control('clientShop','В магазин',{key,id:v.target}));
  }).join('');
  return '<div class="focus-block"><h3>Нужен '+partsById[v.target].name+'</h3>'+partImage(partsById[v.target])+'<p>Студия даёт переносной ридер; диск покупаешь или выделяешь со своего склада. Срок идёт после принятия заказа, не после доставки.</p><div class="table">'+cards+'</div></div>';
}
const terms=v=>'<p>Срок после принятия: <strong>'+value(v.offer.deadlineHours)+'</strong>. Выплата '+money(v.offer.reward)+
  ' за сдачу в срок. Обычный перевод через '+value(v.offer.termsHours)+(v.offer.clearanceHours>v.offer.termsHours?', при сверке до '+value(v.offer.clearanceHours):'')+
  ' после сдачи. Ридер в работе потребляет '+number.format(v.readerKW)+' кВт.</p>'+
  (v.offer.advance?'<p>При принятии придёт '+money(v.offer.advance)+' аванса. Если отменишь или опоздаешь, эту сумму придётся вернуть.</p>':'');
export function garageClientPanel(g){
  const v=garageClientView(g), o=v.order;
  if(v.locked)return '<h2>Заказ студии</h2><p>Появится в основной игре после открытия гаража.</p>';
  const header='<div class="section-head"><div><h2>'+v.offer.name+'</h2><p>'+v.offer.title+' · '+v.offer.sizeGB+
    ' ГБ</p></div><span class="site-mark">Репутация '+v.state.reputation+' / 5</span></div>';
  if(!o)return header+terms(v)+stores(v)+'<div class="actions">'+control('clientAccept','Принять заказ',{primary:true})+'</div>';
  const deadline='<p>Сдать до <strong>'+absolute(o.deadline)+'</strong>'+(o.deadline>=v.now?' · осталось '+value(o.deadline-v.now):'')+'.</p>';
  const cancel=control('clientCancel',o.advance?'Отменить и вернуть '+money(o.advance):'Отменить заказ');
  if(o.stage==='awaiting'){
    const stock=v.stock, buttons=[];
    if(stock.new)buttons.push(control('clientReserve','Запустить с новым',{key:'new',primary:true}));
    if(stock.used)buttons.push(control('clientReserve','Запустить с б/у · '+Math.round(stock.wear*100)+'%',{key:'used'}));
    return header+deadline+'<p>На складе: '+stock.new+' новых, '+stock.used+' б/у. '+(!stock.new&&!stock.used?'Сначала дождись фактической поставки.':'Диск нельзя установить в другую сборку, пока заказ выполняется.')+'</p>'+
      '<div class="actions">'+buttons.join('')+cancel+'</div>'+stores(v);
  }
  if(o.stage==='processing'){
    const total=v.offer.workHours+o.wear*4+(o.wear>=.45?1.25:0);
    const progress=Math.max(0,Math.min(100,Math.floor((1-o.remaining/total)*100+1e-8)));
    const online=g.systems[v.room]?.power;
    return header+deadline+'<h3>'+(online?'Обработка архива':'Гараж без питания')+'</h3>'+
      '<progress aria-label="Обработано" value="'+progress+'" max="100"></progress><p>'+progress+'% · осталось '+value(o.remaining)+
      ' при работе ридера'+(o.wear>=.45?' · учтена повторная сверка из-за износа':'')+'.</p><div class="actions">'+cancel+'</div>';
  }
  if(o.stage==='invoice'){
    return header+'<h3>'+(v.overdue?'Оплату задержали':'Архив принят')+'</h3><p>К получению '+money(v.offer.reward-o.advance)+
      '. '+(v.overdue?'Сверка закончится до '+absolute(o.due)+'. Проверь резерв на электричество.':'Срок оплаты: '+absolute(o.expected)+'. До зачисления этих денег нет в кассе.')+
      '</p>'+(o.held?'<p>Освободи одно место для диска на складе, чтобы снять его с ридера.</p>':'')+
      '<div class="actions">'+control('internet','Счета и резерв',{key:'bank'})+'</div>';
  }
  const done=o.stage==='paid';
  return header+'<h3>'+(done?'Оплата получена':o.stage==='missed'?'Срок пропущен':'Заказ отменён')+'</h3><p>'+
    (done?'Получено за заказ '+money(v.offer.reward)+'. Студия предложила повторный заказ с большей оплатой.':'Выплаты нет. '+(o.reversed?'Аванс возвращён. ':'')+'Можно взять новый заказ после возврата накопителя.')+
    (o.held?' Освободи одно место для диска на складе.':'')+'</p>'+
    (o.held?'':(v.state.reputation?'<p>«Второй сезон» · 226 ГБ · 18 ч со старта · 148 $. Выплата через 4 ч после сдачи, без аванса.</p>':'')+
      '<div class="actions">'+control(v.state.reputation?'clientRepeat':'clientAccept',v.state.reputation?'Принять следующий заказ':'Взять новый заказ',{primary:true})+'</div>');
}
