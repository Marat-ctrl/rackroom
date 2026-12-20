import {offers,negotiate,contractPenalty,finance} from './commerce.mjs';

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const n=(x,d=0)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(x);
const money=x=>n(Math.round(x))+' $';
const exactMoney=x=>n(Math.round(x*100)/100,2)+' $';
const hrs=x=>n(x,1)+' ч';
const percent=x=>n(x*100,1)+'%';
const line=(title,value)=>'<div class="statline"><span>'+title+'</span><strong>'+value+'</strong></div>';
const row=(title,body,control)=>'<div class="row"><div><b>'+title+'</b><small>'+body+'</small></div>'+control+'</div>';
const button=(title,action,key='',disabled=false,primary=false)=>'<button data-action="'+action+'"'+
  (key?' data-key="'+esc(key)+'"':'')+(disabled?' disabled':'')+(primary?' class="primary"':'')+'>'+title+'</button>';
const notice=(body,className='')=>'<div class="notice '+className+'">'+body+'</div>';
const field=(label,id,value,min,max,step=1)=>'<label>'+label+' <input id="'+id+'" type="number" value="'+esc(value)+
  '" min="'+min+'" max="'+max+'" step="'+step+'"></label>';
const deskLabel={gpu:'GPU',colo:'Блоки по 8U',room:'Зал'};

function contractRow(c,fallback,canEnd){
  const offer=c.offer??fallback[c.key];
  const remaining=Math.max(0,offer.hours-c.elapsed);
  const buffer=Math.max(0,offer.hours*(1-offer.sla)-c.down);
  const id=c.id??c.offer?.id;
  const breached=1-c.down/offer.hours+1e-9<offer.sla;
  const renewal= c.renewal?'Продление запланировано на прежних условиях.':
    breached?'Продление недоступно: SLA нарушен.':
    remaining>Math.max(8,offer.hours/3)?'Продление откроется к концу срока.':'Можно продлить на '+hrs(offer.hours)+' за '+money(offer.pay)+'.';
  const actions=id?'<div class="actions contract-actions">'+
    button(c.renewal?'Не продлевать':'Продлить',c.renewal?'cancelRenewal':'renewLease',id,
      !c.renewal&&(breached||remaining>Math.max(8,offer.hours/3)))+
    (canEnd?button('Условия выхода','endLease',id):'')+'</div>':'';
  return row(esc(offer.client??offer.name),'Ещё '+hrs(remaining)+' · резерв простоя '+hrs(buffer)+
    ' · выплата '+money(offer.pay)+' · штраф сейчас '+money(contractPenalty(offer,c.down))+'<br>'+renewal,actions);
}

export function rentalPanel(g,{freeGPUs,rigs,contracts,offerId,terms={},feedback,ids=[],canEnd=false}){
  if(!g.stage)return '<h2>Аренда</h2><p>Открой машинный зал, чтобы сдавать GPU, места в стойках или целый зал.</p>'+
    button('К инженерии','switch','system');
  const current=g.contracts.filter(c=>c.room===g.room&&!c.enterpriseId&&!c.specialId&&!c.workshopId);
  const available=offers(g), selected=available.find(o=>o.id===offerId)??available[0];
  const displayed=terms&&terms.id===selected.id?terms:{pay:selected.pay,quantity:selected.quantity,sla:selected.sla};
  const proposed=(feedback?.id??feedback?.offer?.id)===selected.id?feedback:null;
  const gpu=selected.key==='gpu'?freeGPUs(selected.vram):[];
  return '<h2>Рынок аренды</h2><p>Клиенты пересматривают заявки раз в игровые сутки. Деньги поступают в конце договора.</p>'+
    (current.length?'<h3>Действуют</h3><div class="table">'+current.map(c=>contractRow(c,contracts,canEnd)).join('')+'</div>':'')+
    '<h3>Предложения</h3><div class="table">'+available.map(o=>row(esc(o.client),esc(o.name)+' · '+hrs(o.hours)+' · '+money(o.pay)+
    ' · SLA '+percent(o.sla)+(o.bonusPct?' · повторный клиент +'+n(o.bonusPct)+'%':''),button(o.id===selected.id?'Выбрано':'Выбрать','selectOffer',o.id,o.id===selected.id))).join('')+'</div>'+
    '<h3>Условия · '+esc(selected.client)+'</h3><p>Действует ещё '+hrs(selected.expires-g.hour)+' · исходный бюджет до '+money(selected.budget)+
    (selected.u?' · '+selected.u+'U на блок':selected.vram?' · от '+selected.vram+' ГБ на GPU':' · нужен свободный зал')+'</p>'+
    (selected.bonusPct?'<p class="notice ok">Клиент вернулся: базовая цена '+money(selected.basePay)+' → '+money(selected.pay)+
       ', бюджет '+money(selected.baseBudget)+' → '+money(selected.budget)+'. Уже подписанные договоры не пересчитываются.</p>':'')+
    '<div class="checklist">'+field(deskLabel[selected.key],'lease-quantity',displayed.quantity,1,selected.maxQuantity)+
    field('Цена за договор, $','lease-pay',displayed.pay,1,100000)+
    field('SLA, %','lease-sla',Math.round(displayed.sla*1000)/10,90,100,.1)+'</div>'+
    (selected.key==='gpu'?'<h3>Назначить GPU</h3><div class="checklist">'+
      (gpu.length?gpu.map(r=>'<label><input type="checkbox" data-lease-gpu="'+r.id+'"'+(ids.includes(r.id)?' checked':'')+'>'+
      esc(rigs[r.kind].name)+' · место '+String(r.slot+1).padStart(2,'0')+'</label>').join(''):'<p>Нет свободных GPU с нужной памятью.</p>')+
      '</div>':'')+
    (proposed?notice(esc(proposed.reason)+(proposed.status==='counter'?' Встречная цена '+money(proposed.offer.pay)+
    ', '+proposed.offer.quantity+' ед., SLA '+percent(proposed.offer.sla)+'.':''),proposed.status==='accepted'?'ok':''):'')+
    '<div class="actions">'+button('Предложить условия','quoteOffer',selected.id)+
    (proposed?.status==='counter'?button('Принять встречное','signCounter',selected.id,false,true):'')+
    button('Подписать','signOffer',selected.id,selected.key==='gpu'&&gpu.length===0,true)+'</div>';
}
export function readNegotiation(root=document){
  return {quantity:Number(root.querySelector('#lease-quantity')?.value),pay:Number(root.querySelector('#lease-pay')?.value),
    sla:Number(root.querySelector('#lease-sla')?.value)/100};
}
export function readLeaseGPUs(root=document){
  return Array.from(root.querySelectorAll('input[data-lease-gpu]:checked'),x=>Number(x.dataset.leaseGpu));
}
export function readCounter(g,id,terms){
  const answer=negotiate(g,id,terms);
  return answer.status==='counter'?{pay:answer.offer.pay,quantity:answer.offer.quantity,sla:answer.offer.sla}:null;
}
export function quotePanel(q){
  const groups=[['Майнинг',q.mining],['Аренда GPU',q.rental],['Своя модель',q.model]];
  return '<section><h3>Сравнение на '+hrs(q.horizon)+'</h3><div class="table">'+groups.map(([label,entry])=>{
    if(!entry.available)return row(label,esc(entry.reason),'');
    let body=(entry.client?esc(entry.client)+' · ':'')+'Выручка '+money(entry.revenue)+' · расходы '+money(entry.cost)+' · '+esc(entry.qualifier);
    if(entry.allowedDown!==undefined)body+=' · допустимый простой '+hrs(entry.allowedDown)+
      ' · потеря при 1 ч простоя '+money(entry.penaltyOneHour)+' · средства в кассе '+money(entry.cashIn)+
      ' · GPU занят '+hrs(entry.release);
    if(entry.trainHours!==undefined){
      const [early,late]=entry.breakEven;
      body+=' · до запуска '+money(entry.startup)+' и '+hrs(entry.trainHours)+' · спрос ≈ '+n(entry.demand)+' запр./ч'+
      (early===null?' · окупаемость не прогнозируется':late===null?' · от '+hrs(early)+', при низком спросе не окупается':
       ' · окупаемость '+hrs(early)+'–'+hrs(late));
    }
    return row(label,body,'<strong class="'+(entry.net>=0?'money-in':'money-out')+'">'+money(entry.net)+'</strong>');
  }).join('')+'</div></section>';
}
export function reportPanel(g){
  const report=finance(g);
  return '<h2>Финансы</h2><p>Движение денег с начала игры. Переводы между своими счетами не считаются выручкой. Непроданные монеты не входят.</p>'+
    line('Выручка и поступления',exactMoney(report.revenue))+line('Оплаченные расходы',exactMoney(report.costs))+
    line('Операционный результат',exactMoney(report.operatingNet))+line('Денежный результат',exactMoney(report.net))+line('Касса',exactMoney(g.cash))+
    line('На счетах и в игровом зале',exactMoney(report.liquid))+line('Отклонение сверки',exactMoney(report.cashDrift))+
    '<div class="table">'+report.rows.filter(r=>r.income||r.expense).map(r=>row(esc(r.label),
      '+'+exactMoney(r.income)+' · −'+exactMoney(r.expense),'<strong>'+exactMoney(r.net)+'</strong>')).join('')+
    (report.legacyIncome||report.legacyExpense?row('История до обновления','+'+exactMoney(report.legacyIncome)+' · −'+
    exactMoney(report.legacyExpense),'<strong>'+exactMoney(report.legacyNet)+'</strong>'):'')+'</div>';
}
export function asicPanel(stats){
  return line('Хешрейт',n(stats.hashrate,1)+' TH/s · ном. '+n(stats.nominalHashrate,1))+
    line('Потребление',n(stats.watts)+' Вт')+line('Эффективность',n(stats.efficiency,1)+' Дж/TH')+
    line('Игровая сложность',n(stats.difficulty,3))+line('Условный пул',n(stats.paidSharesPerHour)+' долей/ч')+
    line('Добыча',n(stats.btcPerHour,7)+' BTC/ч');
}
