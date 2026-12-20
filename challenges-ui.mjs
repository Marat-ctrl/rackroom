import {challengeCatalog,challengeStatus,isChallengeId} from './challenges.mjs';

const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const n=x=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(x);
const cash=x=>n(x)+' $';
const hours=x=>n(x)+' ч';
const stat=(key,value)=>'<div class="statline"><span>'+escape(key)+'</span><strong>'+escape(value)+'</strong></div>';
const call=(text,action,key='',primary=false)=>'<button data-action="'+action+'"'+
  (key?' data-key="'+escape(key)+'"':'')+(primary?' class="primary"':'')+'>'+escape(text)+'</button>';
const clock=hour=>'день '+(Math.floor(hour/24)+1)+', '+String(Math.floor(hour)%24).padStart(2,'0')+':'+String(Math.round((hour%1)*60)).padStart(2,'0');
const timespan=(start,length)=>clock(start)+' → '+clock(start+length);
const issueText={
  'grid-off':'пропало сетевое питание','power':'не хватает доступной мощности',
  'cooling':'не хватает охлаждения','network':'недоступна сеть',
  'cap':'ограничение диспетчера','stabilizing':'диспетчер ждёт стабилизации','thermal-trip':'не удалось обслужить запрос',
  'maintenance':'оборудование обслуживается'
};
const outcomes={
  won:'Испытание пройдено.',
  'service-down':'Превышен допустимый простой.',
  production:'Неделя закончилась, а цель по наработке ASIC не достигнута.',
  'missing-service':'Исходный API остановлен или недоступен.',
  deadline:'Пропущен крайний срок ввода резервного зала.',
  handover:'Договор закончился без пройденной проверки переключения.',
  withdrawn:'Исходный договор завершился без выплаты.'
};
const phaseText={awaiting:'Ожидает ввода зала B',production:'Эксплуатация',complete:'Рассчитан',failed:'Сорван',cancelled:'Расторгнут'};
const handoverText={ready:'Не начата',testing:'Идёт проверка на зале B',passed:'Пройдена',failed:'Не пройдена'};
const recordFor=(records,id)=>records instanceof Map?records.get(id):records?.[id];

function bestMarkup(best,id){
  if(!best||best.id!==id||![best.primary,best.secondary,best.downtime,best.hours].every(Number.isFinite))
    return '<p>Лучший результат пока не записан.</p>';
  const main=id==='heat-week'?n(best.primary)+' ASIC-ч · простой '+hours(best.downtime):
    hours(best.hours)+' до расчёта · '+cash(best.primary)+' выплата';
  return stat('Рекорд',main)+stat('Прирост кассы в рекорде',cash(best.secondary));
}

function catalog(bestById,checkpoints){
  let html='<h2>Испытания</h2><p>У каждого испытания свои сохранение и рекорд. Основная игра остаётся на месте.</p>';
  for(const [id,spec] of Object.entries(challengeCatalog)){
    const loaded=checkpoints instanceof Set?checkpoints.has(id):checkpoints?.[id];
    html+='<h3>'+escape(spec.title)+'</h3><p>'+escape(spec.intro)+'</p>'+bestMarkup(recordFor(bestById,id),id)+
      '<div class="actions">'+call(loaded?'Продолжить «'+spec.title+'»':'Открыть «'+spec.title+'»','challengeEnter',id,true)+'</div>';
  }
  return html+'<h3>Старый зал</h3><p>Защити действующий договор на слабом вводе.</p><div class="actions">'+
    call('Открыть карточку «Старый зал»','switch','oldHall')+'</div>';
}

function heatDetails(s){
  const progress=s.elapsed/168;
  const waves=s.waves.map(({start,length})=>'<div class="row"><div><b>'+escape(timespan(start,length))+
    '</b><small>Производительность охлаждения 32% от номинала</small></div></div>').join('');
  return '<h3>Ход недели</h3><progress class="bar" aria-label="Ход жаркой недели" max="1" value="'+progress+'"></progress>'+
    stat('Игровое время',hours(s.elapsed)+' / 168 ч')+
    stat('Наработка ASIC',n(s.minerHours)+' / '+n(s.targetMinerHours)+' ASIC-ч')+
    stat('Обслужено API-запросов',n(s.requests))+stat('Простой API / допуск',hours(s.downtime)+' / '+hours(s.allowedDowntime))+
    '<h3>Прогноз жары</h3><div class="table">'+waves+'</div>'+
    (s.status==='active'?'<div class="actions">'+call('Открыть диспетчерскую','openDispatch')+call('Настроить охлаждение','switch','build')+'</div>':'');
}

function moveDetails(s){
  const canLaunch=s.status==='active'&&s.programPhase==='awaiting';
  const canDrill=s.status==='active'&&s.programPhase==='production'&&s.handover==='ready';
  return '<h3>Площадки A и B</h3>'+
    stat('Договор',phaseText[s.programPhase]??'Не найден')+
    stat('Переключение',handoverText[s.handover]??'Недоступно')+
    stat('Эксплуатация',hours(s.elapsed)+' / '+hours(s.targetHours))+
    stat('Простой / допуск',hours(s.downtime)+' / 0 ч')+stat('Выплата после переезда',cash(s.paid))+
    (canLaunch&&s.launchDeadline!==null?stat('Ввести зал B до',clock(s.launchDeadline)):'')+
    '<h3>График отключений</h3>'+
    stat('Площадка A',timespan(249,5))+stat('Площадка B',timespan(252,5))+
    (s.status==='active'?'<div class="actions">'+
      (canLaunch?call('Ввести зал B','enterpriseLaunch',s.programId,true):'')+
      (canDrill?call('Начать проверку переключения','enterpriseHandover',s.programId,true):'')+
      call('Открыть программу','switch','enterprise')+call('Настроить резерв','openPower')+'</div>':'');
}

export function challengePanel(game,bestById={},checkpoints={}){
  const s=challengeStatus(game);
  if(!s||!isChallengeId(s.id))return catalog(bestById,checkpoints);
  const spec=challengeCatalog[s.id], done=s.status!=='active';
  const outcome=s.status==='won'?outcomes.won:outcomes[s.reason];
  return '<h2>'+escape(spec.title)+'</h2><p>'+escape(spec.intro)+'</p>'+
    (done?'<p class="notice '+(s.status==='won'?'ok':'')+'">'+escape(outcome)+'</p>':'')+
    (s.id==='heat-week'?heatDetails(s):moveDetails(s))+
    (s.lastIssue&&issueText[s.lastIssue]?'<p>Последняя причина простоя: '+issueText[s.lastIssue]+'.</p>':'')+
    (!done?'<h3>Два способа пройти</h3>'+spec.plans.map(plan=>'<p>'+escape(plan)+'</p>').join(''):'')+
    '<h3>Результат</h3>'+stat('Изменение кассы',cash(s.profit))+bestMarkup(recordFor(bestById,s.id),s.id)+
    '<div class="actions">'+call('Начать заново','challengeRestart',s.id)+call('Вернуться к основной игре','challengeExit')+'</div>';
}
