import {powerReasonText} from './power-ui.mjs';
const labels={
  project:'Проекты клиентов',enterprise:'Проекты клиентов',rental:'Аренда GPU и стоек',
  rent:'Аренда GPU и стоек',api:'Свой API',serve:'Свой API',training:'Локальное обучение',
  train:'Локальное обучение',mining:'Майнинг',mine:'Майнинг',
};
const reasons={'grid-off':'Нет ввода и резерва','power':'Лимит питания','cooling':'Не хватает охлаждения','network':'Не хватает сети','cap':'Ручной лимит','stabilizing':'Плавный возврат',maintenance:'Обслуживание или отказ детали','thermal-trip':'Защита от перегрева'};
const eventNames={grid:'Отключение питания',cool:'Ослабление охлаждения',net:'Ограничение сети'};
const eventDetails={
  grid:'Контур живёт на остатке ИБП, пока не вернётся ввод.',
  cool:'Отвод тепла временно ниже нормы. Оборудование может сбросить скорость.',
  net:'Пропускная способность временно падает. Обучение локально не требует сети.',
};
const fmt=(n,d=1)=>Number.isFinite(n)?new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(n):'—';
const money=n=>fmt(n,2)+' $';
const hours=n=>fmt(Math.max(0,n))+' ч';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const action=(text,cmd,key='',disabled=false,extra='')=>'<button data-action="'+cmd+'"'+
  (key?' data-key="'+esc(key)+'"':'')+(disabled?' disabled':'')+extra+'>'+text+'</button>';
const pair=(n,d,unit)=>fmt(n)+' / '+fmt(d)+' '+unit;
const zoneName=zone=>'Контур '+String.fromCharCode(65+(zone??0));
const category=id=>labels[id]??id;
function metric(name,value){
  return '<div><dt>'+esc(name)+'</dt><dd>'+esc(value)+'</dd></div>';
}
function zoneCard(row){
  const wanted=row.requested??{};
  const max=row.capacity??{};
  const actual=row.used??row.actual??{};
  const online=row.online??((row.feed??max.power??0)>0);
  return '<section class="dispatch-zone"><h3>'+zoneName(row.zone)+' <small>'+(online?'Питание есть':'Нет питания')+'</small></h3>'+
    '<dl>'+metric('Электроввод',pair(row.allocatedSupplyKw??actual.power??actual.kw??row.usedKw??row.kw,max.power??max.kw??row.feed,'кВт'))+
    metric('Сеть',pair(actual.net??row.allocatedNet??row.usedNet??row.reservedNet,max.net??row.netAvailable??row.net,'ед.'))+
    metric('Нагрузка / отвод тепла',pair(actual.heat??actual.power??row.allocatedKw??row.usedKw??row.kw,max.cooling??max.cool??row.cooling??row.cool,'кВт'))+
    metric('Резерв ИБП',pair(row.reserve??row.backup??row.upsLeft,row.ups??max.ups,'ч'))+'</dl>'+
    (row.exhaustsReserve?'<p class="notice">По прогнозу ИБП исчерпается до конца отключения.</p>':
      Number.isFinite(row.reserveAtEnd)?'<p>Остаток к концу отключения: '+hours(row.reserveAtEnd)+'.</p>':'')+
    (Number.isFinite(wanted.power)&&wanted.power>(actual.power??0)+.001?'<p>Запрошено '+fmt(wanted.power,2)+' кВт: часть задач ограничена.</p>':'')+'</section>';
}
function incidentCard(event,now,forecast,electrical){
  if(!event)return '<p class="dispatch-empty">Для этого помещения нет плановых сбоев.</p>';
  const type=event.type??event.kind;
  const active=event.active??event.start<=now;
  const branch=type==='grid'&&electrical?.circuits?.A.failed;
  const risk=forecast?.risk??forecast?.atRisk??(Array.isArray(forecast)?forecast.flatMap(row=>row.workloads??[]).filter(job=>job.state==='paused'):[]);
  const items=Array.isArray(risk)?risk:[];
  return '<section class="dispatch-incident'+(active?' live':'')+'"><div class="section-head"><div><h3>'+esc(branch?'Отказ контура A':eventNames[type]??type)+'</h3>'+
    '<p>'+(active?'Сейчас · до окончания '+hours(event.start+(event.length??event.duration??0)-now):
      'Через '+hours(event.start-now)+' · ожидаемая длительность '+hours(event.length??event.duration??0))+'</p></div>'+
    '<span class="tag '+(active?'warn':'')+'">'+(active?'Идёт':'Прогноз')+'</span></div>'+
    '<p>'+esc(branch?'Контур B остаётся под напряжением. Серверы с двумя вводами переключаются, если на B хватает мощности.':type==='grid'&&electrical?'При общем сбое задачи остаются на ИБП, затем на генераторе, если он установлен и заправлен.':eventDetails[type]??'')+'</p>'+
    (items.length?'<p>Под риском: '+items.map(item=>esc(typeof item==='string'?category(item):item.label??item.name??category(item.category??item.key))).join(', ')+'.</p>':'')+
    (!active?'<p class="dispatch-subtle">Прогноз исходит из текущей конфигурации и приоритетов. Новые задачи изменят результат.</p>':'')+'</section>';
}
function policies(mode,order,caps){
  return '<h3>Кому оставить ресурсы</h3><div class="actions dispatch-policy">'+
    [['off','Без управления'],['manual','Свой порядок'],['critical','Держать критичное']].map(([key,title])=>
      action(title,'dispatchMode',key,false,' aria-pressed="'+(mode===key)+'"')).join('')+'</div>'+
    '<ol class="dispatch-order">'+order.map((id,i)=>'<li><span class="dispatch-rank">'+(i+1)+'</span><b>'+esc(category(id))+'</b>'+
      action('↑','dispatchUp',id,i===0||mode!=='manual',' aria-label="Поднять: '+esc(category(id))+'"')+
      action('↓','dispatchDown',id,i===order.length-1||mode!=='manual',' aria-label="Опустить: '+esc(category(id))+'"')+
      '<label><span>Лимит</span><select data-dispatch-cap="'+esc(id)+'" aria-label="Лимит '+esc(category(id))+'"'+(mode==='off'?' disabled':'')+'>'+
      [...new Set([0,25,50,75,100,caps[id]??100])].sort((a,b)=>a-b).map(n=>'<option value="'+n+'"'+(n===(caps[id]??100)?' selected':'')+'>'+n+'%</option>').join('')+'</select></label></li>').join('')+
    '</ol><p class="dispatch-subtle">Чем выше задача, тем раньше она получит ресурс. Лимит округляется по устройствам, а не режет одну карту на части.</p>';
}
function reportCard(report,hour){
  const type=report.type??report.kind;
  const downtime=report.jobDowntime??report.downtime??report.tasks??{};
  const settlements=report.settlements??[];
  const linkedPenalty=settlements.filter(x=>x.hour>=report.end).reduce((sum,x)=>sum+x.penalty,0);
  const active=Number.isFinite(report.end)&&hour<report.end;
  const groups=Array.isArray(downtime)?downtime.map(d=>[d.category??d.key,d.hours??d.down]):
    Object.entries(downtime);
  const event=eventNames[type]??type??'Инцидент';
  return '<section class="dispatch-report"><h3>'+esc(event)+(active?' · промежуточный отчёт':'')+'</h3>'+
    '<dl>'+metric('Энергия',fmt(report.energyKWh??report.energyKwh??report.kwh,2)+' кВт·ч')+
    metric('Электричество',money(report.energyCost??report.electricity))+
    metric('Штрафы в период сбоя',money(report.penalties??report.penalty))+
    (linkedPenalty>0?metric('Штрафы при последующем расчёте',money(linkedPenalty)):'')+
    (report.cashIn!=null?metric('Поступления по задачам в период',money(report.cashIn)):'')+
    (report.estimatedLost!=null?metric('Потерянная выручка, оценка',money(report.estimatedLost)):'')+'</dl>'+
    (groups.some(([,n])=>Number(n)>0)?'<p>Простой: '+groups.filter(([,n])=>Number(n)>0).map(([id,n])=>esc(category(id))+' '+hours(n)).join(' · ')+'.</p>':
      '<p>Зарегистрированного простоя задач нет.</p>')+
    '<p class="dispatch-subtle">Выплаты и штрафы по договору могут быть проведены позже; в отчёте отражаются операции за указанный период.</p></section>';
}
const zonesOf=value=>Array.isArray(value)?value:value?.zones??[];
export function dispatchPanel({state,rooms,selected,hour}){
  if(!rooms.length)return '<h2>Диспетчерская</h2><p>Открой машинный зал, чтобы управлять контурами и аварийными приоритетами.</p>';
  if(!state)return '<h2>Диспетчерская</h2><p>Выбери машинный зал.</p>';
  const current=zonesOf(state.now??state.zones);
  const forecast=zonesOf(state.forecast);
  const mode=state.mode??state.policy?.mode??'off';
  const order=state.order??state.policy?.order??['project','rental','api','training','mining'];
  const caps=state.caps??state.policy?.caps??{};
  const reports=state.reports??[];
  const jobs=state.assignments??current.flatMap(row=>row.workloads??[]);
  const list=jobs.length?'<h3>Задачи сейчас</h3><div class="table dispatch-workloads">'+jobs.map(job=>'<div class="row"><div><b>'+
    esc(job.label??category(job.category))+'</b><small>'+esc(category(job.category))+
    ' · '+fmt(job.kw,2)+' кВт · сеть '+fmt(job.net)+'</small></div><span class="tag '+(job.state==='paused'?'warn':'ok')+'">'+
    esc(job.state==='paused'?(job.electricalIssue?powerReasonText(job.electricalIssue):reasons[job.reason]??job.reason??'Пауза'):'Работает')+'</span></div>').join('')+'</div>':'';

  return '<div class="section-head"><div><h2>Диспетчерская</h2><p>Порядок задач применяется отдельно в каждом зале.</p></div></div>'+
    '<label class="select-label" for="dispatch-room">Машинный зал</label><select id="dispatch-room">'+rooms.map(room=>'<option value="'+room.index+'"'+
      (room.index===selected?' selected':'')+'>'+esc(room.name)+'</option>').join('')+'</select>'+
    (state.electrical?'<p class="notice">Питание A/B · '+fmt(state.electrical.totalKw,2)+' / '+fmt(state.electrical.sharedCap,2)+' кВт · ИБП '+fmt(state.electrical.upsKWh,2)+' кВт·ч</p>':'')+
    '<div class="dispatch-zones">'+current.map(zoneCard).join('')+'</div>'+
    incidentCard(state.incident??state.event,hour,state.forecast,state.electricalForecast)+
    (forecast.length?'<details><summary>Прогноз по контурам</summary><div class="dispatch-zones">'+forecast.map(zoneCard).join('')+'</div></details>':'')+
    policies(mode,order,caps)+list+
    '<h3>Последние инциденты</h3>'+(reports.length?reports.slice(0,4).map(report=>reportCard(report,hour)).join(''):'<p>Здесь появятся итоги завершившихся сбоев.</p>');
}
