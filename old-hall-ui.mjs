import {oldHallStatus} from './old-hall.mjs';

const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const n=x=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(x);
const cash=x=>n(x)+' $';
const hours=x=>n(x)+' ч';
const issueText={
  'grid-off':'пропало сетевое питание','power':'нагрузка упёрлась во ввод',
  'cooling':'не хватает охлаждения','network':'не хватает пропускной способности',
  'cap':'ограничение диспетчера','stabilizing':'диспетчер ждёт стабилизации','thermal-trip':'сработала тепловая защита'
};
const outcomes={
  won:'Клиент рассчитался. Договор выполнен без штрафа SLA.',
  sla:'Простой превысил допуск SLA. Клиент удержал штраф.',
  deadline:'Закончился срок сценария, а выплаты по исходному договору нет.',
  withdrawn:'Исходный договор закончился без выплаты.'
};
const stat=(key,value)=>'<div class="statline"><span>'+key+'</span><strong>'+value+'</strong></div>';
const call=(text,action,style='',key='')=>'<button data-action="'+action+'"'+
  (key?' data-key="'+key+'"':'')+(style?' class="'+style+'"':'')+'>'+text+'</button>';
const time=hour=>'день '+(Math.floor(hour/24)+1)+', '+String(Math.floor(hour)%24).padStart(2,'0')+':00';
const scheduleLabels={off:'Не запланировано',queued:'Поставлено в расписание',running:'Майнинг приостановлен',
  complete:'Выполнено, прежний лимит восстановлен',cancelled:'Окно снято, прежний лимит действует'};
const eventNames={cool:'Перегрузка охлаждения',grid:'Сбой питания',net:'Ограничение сети'};
function maintenance(s){
  const q=s.schedule;
  if(!q)return '';
  const stop=['queued','running'].includes(q.phase);
  const control=s.canSchedule?'<div class="actions">'+call(stop?'Снять окно':'Запланировать паузу майнинга',
    'oldHallSchedule',stop?'':'primary',stop?'off':'on')+'</div>':'';
  return '<h3>Окно обслуживания</h3><p>'+time(q.from)+' → '+time(q.until)+
    '. Майнинг будет стоять, затем вернётся прежний лимит. Аренда остаётся под SLA.</p>'+
    stat('Расписание',scheduleLabels[q.phase])+control;
}
function reports(s){
  if(!s.reportRefs?.length)return '';
  return '<h3>Записанные инциденты</h3><div class="table">'+s.reportRefs.map(r=>
    '<div class="row"><div><b>'+escape(eventNames[r.type]??'Инцидент')+'</b><small>'+time(r.start)+' · '+
    hours(r.hours)+' учтено · энергия '+cash(r.energyCost)+'</small></div></div>').join('')+
    '</div><div class="actions">'+call('Открыть отчёты диспетчера','switch','','dispatch')+'</div>';
}

export function oldHallPanel(stateOrGame){
  const s=Array.isArray(stateOrGame?.systems)?oldHallStatus(stateOrGame):stateOrGame;
  if(!s)return '<h2>Старый зал</h2><p>Тебе передали старую серверную: слабый ввод, арендованный сервер и две стойки с ASIC. Задача: довести договор до выплаты без штрафа, не покупая GPU.</p>'+
    '<p>Сценарий хранится отдельно. Свободная игра и кампания останутся на месте.</p>'+
    '<div class="actions">'+call('Открыть «Старый зал»','oldHallEnter','primary')+'</div>';
  const done=s.status!=='active', label=done?(s.status==='won'?outcomes.won:outcomes[s.reason]):null;
  const intro=done?'<div class="notice '+(s.status==='won'?'ok':'')+'">'+escape(label)+'</div>':
    '<p>Защити сервер клиента от простоя. Следи за вводом, охлаждением и очередью задач.</p>';
  const limits=s.restrictions.map(r=>'<p>'+escape(r)+'</p>').join('');
  return '<h2>Старый зал</h2>'+intro+
    '<h3>Договор · '+escape(s.client)+'</h3>'+
    '<progress aria-label="Срок клиентского договора" class="bar" max="1" value="'+s.progress+'"></progress>'+
    stat('Договор исполнен',n(s.progress*100)+'%')+stat('Простой / допуск SLA',hours(s.downtime)+' / '+hours(s.allowedDowntime))+
    stat('Выплата / штраф',cash(s.paid)+' / '+cash(s.penalty))+
    (!done?stat('Осталось по договору',hours(s.contractRemaining))+stat('До предельного срока',hours(s.remaining)):'')+
    (s.lastIssue&&issueText[s.lastIssue]?'<p>Последняя причина простоя: '+issueText[s.lastIssue]+'.</p>':'')+
    (!done?'<h3>Два пути</h3><div class="table">'+
      '<div class="row"><div><b>Развести контуры</b><small>Переключи обе стойки с ASIC на линию B. В «Стройке» переведи их и на охлаждение контура B.</small></div></div>'+
      '<div class="row"><div><b>Оставить всё на A</b><small>Поставь аренду первой, запланируй паузу майнинга и отведи горячий выхлоп от стойки клиента.</small></div></div></div>':'')+
    maintenance(s)+reports(s)+'<details><summary>Ограничения</summary>'+limits+'</details>'+
    '<div class="actions">'+(done?call('Начать этот сценарий заново','oldHallRestart','primary'):'')+
    call('Вернуться к основной игре','oldHallExit')+'</div>';
}
