const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const n=(x,d=0)=>Number.isFinite(x)?new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(x):'—';
const details={
  garage:'Продай добычу из домашнего ПК и открой гараж.',
  stableRack:'Держи работающую стойку подключённой к охлаждению без перегрева.',
  settlement:'Доведи договор до выплаты; подписи недостаточно.',
  incident:'Выдержи запланированный сбой, сохранив работу платящего клиента.',
  enterprise:'Проведи пилот и доведи проект на два зала до расчёта.',
};
function line(step,i){
  let progress=step.progress;
  if(progress&&typeof progress==='object'){
    const a=progress.current??progress.value, b=progress.target??progress.goal;
    progress=Number.isFinite(a)&&Number.isFinite(b)?n(a,1)+' / '+n(b,1):null;
  }
  if(typeof progress==='number')progress=n(progress*100)+'%';
  const title=step.title??step.id;
  const reward=typeof step.reward==='string'?step.reward:step.reward?.label;
  return '<li class="campaign-step'+(step.done?' done':'')+'"><span class="campaign-mark">'+
    (step.done?'✓':n(i+1))+'</span><div><h3>'+esc(title)+'</h3>'+
    '<p>'+esc(step.description??step.hint??details[step.id]??'')+'</p>'+
    (progress&&!step.done?'<small>Прогресс: '+esc(progress)+'</small>':'')+
    (reward?'<small>'+esc(step.done?'Открыто: '+reward:'Награда: '+reward)+'</small>':'')+'</div>'+
    '<span class="tag '+(step.done?'ok':'')+'">'+(step.done?'Готово':'Не выполнено')+'</span></li>';
}
export function campaignPanel(status){
  const milestones=status.milestones??status.steps??[];
  const clients=status.clients??[];
  const show=status.enabled!==false;
  const toggle='<div class="actions"><button data-action="campaignToggle" data-key="'+(show?'off':'on')+'">'+
    (show?'Скрыть задания':'Показать задания')+'</button></div>';
  return '<div class="section-head"><div><h2>Путь оператора</h2><p>Задачи открываются по результатам игры. Свободный режим остаётся доступен.</p></div></div>'+toggle+
    (show?'<ol class="campaign-list">'+milestones.map(line).join('')+'</ol>':'<p>Задания скрыты, прогресс продолжает записываться.</p>')+
    (status.unlocked?'<p class="notice ok">Открыт новый проект: резервное переключение. Ищи его в «Аренда → Проекты на два зала».</p>':'')+
    '<h3>Повторные клиенты</h3>'+(clients.length?'<div class="table">'+clients.map(client=>
      '<div class="row"><div><b>'+esc(client.name??client.client??client.id)+'</b><small>Без штрафа: '+n(client.clean??0)+
      ' · со срывом: '+n(client.breached??0)+'</small></div><strong>+'+n(client.bonusPct??0)+'%</strong></div>').join('')+'</div>':
      '<p>Выполни первый договор. При следующей заявке этого же клиента хорошая репутация увеличит базовую выплату и бюджет переговоров.</p>');
}
