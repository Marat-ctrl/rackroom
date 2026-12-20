import {dayContractTerms,dayContractSchedule,dayContractBusy} from './day-contract.mjs';

const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const n=(x,d=0)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(x);
const cash=x=>n(x,2)+' $';
const hours=x=>n(x,2)+' ч';
const stat=(key,value)=>'<div class="statline"><span>'+escape(key)+'</span><strong>'+escape(value)+'</strong></div>';
const button=(action,label,primary=false)=>'<button data-action="'+action+'"'+(primary?' class="primary"':'')+'>'+label+'</button>';
const time=at=>'День '+(1+Math.floor(at/24))+' · '+String(Math.floor(at)%24).padStart(2,'0')+':'+String(Math.floor((at%1)*60+1e-8)).padStart(2,'0');
const timetableLine=(name,start,end)=>stat(name,'+'+start+' — +'+end+' ч');
function schedule(start,terms){
  const blocks=dayContractSchedule({started:start});
  return '<section class="focus-block"><h3>График заказа</h3>'+
    timetableLine('Дневная нагрузка',0,blocks.dayHours)+timetableLine('Пик клиента',terms.peakStart,terms.peakEnd)+
    stat('Дневные запросы',terms.regular+' обычных / '+terms.peak+' пиковых в час')+
    timetableLine('Известный сетевой сбой',blocks.faultAt-start,blocks.faultAt-start+blocks.faultHours)+
    stat('Начало сбоя по игровым часам',time(blocks.faultAt))+
    timetableLine('GPU освобождаются для твоего обучения',blocks.dayHours,blocks.totalHours)+'</section>';
}
function choose(g,{gear=()=>null,eligible=r=>r.mode==='idle',plan='flexible',selected=[]}){
  const options=Object.entries(dayContractTerms).map(([id,t])=>
    '<article class="row"><div><b>'+t.name+'</b><small>'+n(t.sla*100)+'% запросов · '+cash(t.pay)+' · штраф до '+
    cash(t.maxPenalty)+'</small></div></article>').join('');
  const gpu=g.rigs.filter(r=>r.room===g.room).map(r=>[r,gear(r)]).filter(([,spec])=>spec?.vram>=8&&spec.compute>0);
  const rigList=gpu.map(([r,spec])=>{
    const free=eligible(r)&&r.mode==='idle';
    return '<label><input type="checkbox" data-day-rig="'+r.id+'"'+(selected.includes(r.id)?' checked':'')+(free?'':' disabled')+
      '><span>'+escape(spec.name)+' · '+n(spec.vram)+' ГБ · GPU №'+r.id+(free?'':' · занята')+'</span></label>';
  }).join('');
  const t=dayContractTerms[plan]??dayContractTerms.flexible;
  return '<div class="table">'+options+'</div>'+
    '<p>«Прямой эфир» не переносит запросы. Для пика нужны быстрые GPU и устойчивый канал. Со «Запланированными ответами» можно забрать меньшую выплату, растянуть пик и обработать очередь после сбоя до конца дневного окна.</p>'+
    '<label class="select-label" for="day-contract-plan">Режим доставки</label><select id="day-contract-plan">'+
    Object.entries(dayContractTerms).map(([id,terms])=>'<option value="'+id+'"'+(terms===t?' selected':'')+'>'+terms.name+'</option>').join('')+'</select>'+
    '<h3>GPU в текущем зале</h3><p>Нужна хотя бы одна свободная видеокарта с 8 ГБ и рабочими питанием, охлаждением и сетью.</p>'+
    (rigList?'<div class="checklist">'+rigList+'</div>':'<p class="notice">В этом зале нет подходящих GPU.</p>')+
    '<div class="actions">'+button('dayContractSign','Принять заказ',true)+'</div>'+schedule(g.hour,t);
}
function report(g,c){
  const terms=dayContractTerms[c.plan];
  const running=c.phase==='running', age=g.hour-c.started;
  const title={running:age<16?'Запросы клиента':'Ночное окно',won:'SLA выполнен',failed:'SLA не выполнен',cancelled:'Досрочно завершён'}[c.phase];
  const percentage=c.requested?100*c.served/c.requested:0;
  return '<section class="dispatch-report" id="day-contract-report"><h3>'+title+'</h3>'+
    '<p>'+terms.name+' · старт '+time(c.started)+' · замер за '+hours(Math.max(0,Math.min(24,age)))+'</p>'+
    stat('Запросы в работе / получено',n(c.served)+' / '+n(c.requested))+
    stat('Фактически обработано',c.requested?n(percentage,2)+'%':'Ещё нет запросов')+
    stat('Не обслужено / в очереди',n(c.dropped)+' / '+n(c.queue))+
    stat('Пик очереди',n(c.maxQueue))+
    stat('Полный простой днём',hours(c.down))+
    stat('Питание GPU по заказу',n(c.energy,2)+' кВт·ч')+
    stat('Отнесённые расходы на электроэнергию',cash(c.energyCost))+
    (running?stat('GPU клиента',age>=16?'Свободны для своих задач':c.ids.map(id=>dayContractBusy(g,id)?'№'+id:'').filter(Boolean).join(', ')):
      stat('Оплата клиента',cash(c.payout))+stat('Штраф',cash(c.penalty))+
      stat('Результат заказа за вычетом учтённой энергии',cash(c.payout-c.penalty-c.energyCost)))+
    (running&&age>=16?'<p class="notice ok">День закончен. GPU больше не закреплены за заказом: можешь запустить своё обучение в «Моделях».</p>'+
      '<div class="actions"><button data-action="switch" data-key="models" class="primary">К своему обучению</button></div>':'')+
    (running?'<div class="actions">'+button('dayContractCancel','Досрочно завершить')+'</div>':'')+'</section>'+schedule(c.started,terms);
}
export function dayContractPanel(g,options={}){
  return '<div class="actions"><button data-action="switch" data-key="rent">К аренде</button></div>'+
    '<section class="section-head"><div><h2>Сутки API</h2><p>Клиент: Бюро городских событий</p></div><span class="tag">24 часа</span></section>'+
    (g.dayContract?report(g,g.dayContract):'')+
    (g.dayContract?.phase==='running'?'':choose(g,options));
}
