import {credits} from './admin.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const localImage=source=>typeof source==='string'&&/^data:image\/(?:jpeg|webp|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(source);
const image=(source,cls)=>localImage(source)?'<img class="'+cls+'" src="'+source+'" alt="">':'';
const action=(id,label,{primary=false,key,warning=false,arrow=false}={})=>
  '<button type="button" class="front-button'+(primary?' front-primary':'')+(warning?' front-warning':'')+
  '" data-front-action="'+id+'"'+(key===undefined?'':' data-key="'+escape(key)+'"')+'>'+
  '<span>'+escape(label)+'</span>'+(arrow?'<span class="front-arrow" aria-hidden="true">→</span>':'')+'</button>';
const logo='<svg class="front-logo" viewBox="0 0 42 46" width="32" height="35" aria-hidden="true"><path d="M21 2 38 11v24l-17 9L4 35V11l17-9Z M4 11l17 9 17-9 M21 20v24 M4 22l17 9 17-9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 16v4m5-1v4m9-3v4m6-7v4" stroke="currentColor" stroke-width="1.5"/></svg>';
const wordmark=()=>'<div class="front-mark">'+logo+'<span>Rackroom</span></div>';
const row=content=>'<div class="front-actions">'+content+'</div>';
const heading=(name,description)=>'<header class="front-title"><h1 id="front-title">'+escape(name)+'</h1>'+(description?'<p>'+escape(description)+'</p>':'')+'</header>';

function roomCaption(save){
  if(!save)return '';
  const day=Number(save.day);
  return [save.site,Number.isFinite(day)&&day>=1?'День '+Math.floor(day):null,save.kind==='Основная игра'?null:save.kind].filter(Boolean).map(escape).join(' <span aria-hidden="true">·</span> ');
}
function storyboard(art){
  const one=image(art?.home,'front-photo-home');
  const two=image(art?.garage,'front-photo-garage');
  const three=image(art?.hall,'front-photo-hall');
  if(!one&&!two&&!three)return '';
  const pic=(markup,label)=>markup?'<figure>'+markup+'<figcaption>'+label+'</figcaption></figure>':'';
  return '<aside class="front-story" aria-label="Площадки в игре">'+pic(one,'01 / Домашний ПК')+pic(two,'02 / Гараж')+pic(three,'03 / Машинный зал')+'</aside>';
}
function menu(view){
  const save=view.save;
  return '<div class="front-shell front-menu">'+
    '<div class="front-menu-copy">'+wordmark()+
    '<div class="front-menu-intro"><span class="front-small">Симулятор дата-центра</span><h1 id="front-title">С одной<br>видеокарты</h1>'+
    '<p>Запусти первый ПК. Собери ферму в гараже. Построй свой машинный зал.</p></div>'+
    '<div class="front-menu-actions">'+(save?action('continue','Продолжить',{primary:true,arrow:true})+'<p class="front-save-note">'+roomCaption(save)+'</p>':'')+
    action('new','Новая игра',{primary:!save,arrow:!save})+
    '<div class="front-menu-secondary">'+action('scenarios','Сценарии')+action('settings','Настройки')+'</div></div>'+
    '<footer class="front-menu-footer"><span>Локальная игра · без интернета</span>'+action('import','Открыть сохранение')+'</footer></div>'+
    storyboard(view.art)+'</div>';
}
const frame=(name,description,content,options={})=>'<section class="front-shell front-pane">'+
  '<div class="front-pane-top">'+wordmark()+(options.back!==false?action('back','Назад'):'')+'</div>'+
  heading(name,description)+content+'</section>';

function loading(view){
  const status=String(view.stage??'Открываю Rackroom');
  const stages=Array.isArray(view.stages)?view.stages.slice(0,8):[];
  const steps=stages.length&&stages.includes(status)?'<ol class="front-stage-list">'+stages.map((line,i)=>
    '<li'+(i===stages.indexOf(status)?' aria-current="step"':i<stages.indexOf(status)?' data-done="true"':'')+'>'+escape(line)+'</li>').join('')+'</ol>':'';
  return '<section class="front-shell front-pane front-loading">'+wordmark()+
    '<div class="front-load-icon">'+logo+'</div><h1 id="front-title">Загрузка</h1>'+
    '<p role="status" aria-live="polite">'+escape(status)+'</p>'+steps+'</section>';
}
const toggle=(key,title,description,checked)=>'<label class="front-setting"><span><strong>'+title+'</strong><small>'+description+'</small></span>'+
  '<input type="checkbox" data-front-setting="'+key+'"'+(checked?' checked':'')+'></label>';
function settings(view){
  const options=[['system','Как в системе'],['light','Светлая'],['dark','Тёмная']];
  return frame('Настройки','Настройки сохраняются отдельно от прогресса игры.',
    '<div class="front-settings"><label class="front-setting"><span><strong>Оформление</strong></span><select data-front-setting="theme">'+
    options.map(([key,title])=>'<option value="'+key+'"'+((view.theme??'system')===key?' selected':'')+'>'+title+'</option>').join('')+
    '</select></label>'+
    '<label class="front-setting"><strong>Чувствительность обзора</strong><select data-front-setting="sensitivity">'+
    [[.6,'Низкая'],[1,'Обычная'],[1.5,'Высокая']].map(([v,l])=>'<option value="'+v+'"'+(v===(view.sensitivity??1)?' selected':'')+'>'+l+'</option>').join('')+'</select></label>'+
    toggle('instant','Быстрая посадка','Сразу перейти к экрану без движения камеры.',view.instant)+
    toggle('compact','Компактный интерфейс','Скрыть подсказки камеры и сократить панель слоёв.',view.compact)+
    toggle('eco','Эко','Отключает размытие и снижает нагрузку 3D.',view.eco)+
    toggle('glass','Стекло','Полупрозрачные панели навигации.',view.glass!==false)+
    toggle('sound','Звук','Звуки компьютера и уведомлений.',view.sound!==false)+
    '<label class="front-setting volume-setting"><span><strong>Громкость игры</strong><small>Вентиляторы и звуковые эффекты</small></span>'+
    '<input type="range" min="0" max="100" step="1" data-volume aria-label="Громкость игры" value="'+(view.volume??100)+'"><output>'+(view.volume??100)+'%</output></label>'+
    toggle('tips','Подсказки','Показывать следующий шаг на площадке.',view.tips!==false)+'</div>');
}
function scenarios(view){
  const choices=Array.isArray(view.scenarioList)?view.scenarioList:[];
  return frame('Сценарии','У каждого сценария свой прогресс. Основная игра сохраняется отдельно.',
    '<div class="front-scenarios">'+choices.map(entry=>'<article><div><h2>'+escape(entry.title)+'</h2>'+
      '<p>'+escape(entry.description)+'</p></div>'+action('scenario',entry.saved?'Продолжить':'Играть',{key:entry.id,arrow:true})+'</article>').join('')+'</div>');
}
function pause(view){
  return frame('Пауза',view.save?'Текущее время остановлено.':'Игровое время остановлено.',
    '<div class="front-pause-actions">'+action('resume','Вернуться в игру',{primary:true,arrow:true})+
    action('settings','Настройки')+(view.adminAllowed?action('admin','Админ-панель'):'')+action('menu','Главное меню')+'</div>',{back:false});
}
function error(view){
  return frame('Не удалось запустить игру',view.error||'Rackroom не смог открыть сцену. Сохранение не было заменено.',
    row(action('retry','Повторить',{primary:true})+action('ecoRetry','Запустить в Эко')+
     action('import','Открыть сохранение')+(view.explicitNew?action('new','Новая игра'):'')),{back:false});
}
function confirm(view){
  return frame('Начать заново?',view.save?
    'Новая игра заменит основное локальное сохранение. При необходимости скачай копию JSON.':
    'Новую игру нельзя отменить. Прежнее сохранение не будет открыто.',
    row(action('export','Скачать сохранение')+
      action('confirmNew','Начать новую игру',{warning:true})));
}
export function frontScreen(view={}){
  switch(view.screen){
    case 'loading':return loading(view);
    case 'error':return error(view);
    case 'settings':return settings(view);
    case 'scenarios':return scenarios(view);
    case 'admin':return frame('Админ-панель','Основная игра · изменения сохраняются.',
      '<div class="admin-box"><strong>Касса · '+Math.floor(view.cash).toLocaleString('ru-RU')+' $</strong>'+
      (view.pending?'<p>Добавить '+escape(view.pending)+' $ в текущую игру?</p>'+row(action('adminConfirm','Добавить',{primary:true})+action('admin','Отмена')):
      row(credits.map(n=>action('adminAsk','+ '+n.toLocaleString('ru-RU')+' $',{key:n})).join(''))+
      row(action('adminStop','Остановить майнинг')+action('export','Скачать JSON')))+
      '<p role="status">'+escape(view.result)+'</p></div>');
    case 'pause':return pause(view);
    case 'confirm':return confirm(view);
    default:return menu(view);
  }
}
