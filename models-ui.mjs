import {clients,keyState,keyPrice} from './model-keys.mjs';
import {datasets,defaultModelPricing,models,projectModel} from './models.mjs';

const escapeHtml=text=>String(text).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const decimal=(n,d=0)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(n);
const dollars=(n,d=0)=>decimal(n,d)+' $';
const localMode={idle:'Свободен',mine:'Майнинг'};
const projectPhase={training:'Обучение',ready:'Готова',live:'Работает',cancelled:'Прервана'};

function button(label,action,{key,disabled=false,primary=false,chosen=false}={}){
  return '<button data-action="'+action+'"'+(key!==undefined?' data-key="'+escapeHtml(key)+'"':'')+
    (disabled?' disabled':'')+(primary?' class="primary"':'')+(chosen?' aria-pressed="true"':'')+'>'+label+'</button>';
}
const row=(label,note,control='')=>'<div class="row"><div><b>'+label+'</b><small>'+note+'</small></div>'+control+'</div>';
const stat=(label,value)=>'<div class="statline"><span>'+label+'</span><strong>'+value+'</strong></div>';
const billingLabels={api:'Только API',subscription:'Только подписка',both:'Подписка и API'};
const title=m=>escapeHtml(m.name??models[m.key].name)+' · v'+m.version;
const tag=(text,kind='')=>'<span class="tag '+kind+'">'+text+'</span>';
function menu(label,id,options,chosen){
  return '<label class="select-label" for="'+id+'">'+label+'</label><select id="'+id+'" name="'+id+'">'+
    options.map(([key,title])=>'<option value="'+key+'"'+(String(key)===String(chosen)?' selected':'')+'>'+title+'</option>').join('')+'</select>';
}
function workMeter(m){
  const progress=m.target?m.work/m.target:0;
  return '<div class="table"><div class="row"><div class="spread"><div><span>Обучено</span><strong>'+decimal(progress*100)+'%</strong></div>'+
    '<progress aria-label="Прогресс обучения" class="bar" max="'+m.target+'" value="'+m.work+'"></progress></div></div></div>'+
    stat('Вычисления',decimal(m.work,1)+' / '+decimal(m.target,1)+' GPU·ч');
}

function liveProblem(m,liveReason){
  return m.phase==='live'?(liveReason?.(m)||null):null;
}
function statusLabel(m,problem){
  return problem?'Простой':projectPhase[m.phase];
}
function listProjects(projects,selectedId,liveReason){
  if(!projects.length)return '<p>Здесь появятся обученные модели и активные задачи.</p>';
  const entries=[...projects].reverse().map(m=>{
    const problem=liveProblem(m,liveReason);
    const detail=m.phase==='training'?decimal(100*m.work/m.target)+'%':problem?escapeHtml(problem):
      ['live','ready'].includes(m.phase)?m.score+'/100':'';
    return '<button type="button" class="model-card" data-action="modelSelect" data-key="'+m.id+'" data-model-phase="'+
      m.phase+'" data-model-health="'+(problem?'paused':m.phase==='live'?'online':'idle')+'" aria-pressed="'+(m.id===selectedId)+'">'+
      '<span class="model-card-name">'+title(m)+'</span><span class="model-card-state">'+statusLabel(m,problem)+
      (detail?' · '+detail:'')+'</span></button>';
  });
  return '<div class="model-cards" aria-label="Версии моделей">'+entries.join('')+'</div>';
}

function gpuName(r,rigs){
  return escapeHtml(rigs[r.kind].name)+' · '+rigs[r.kind].vram+' ГБ · '+(r.rack?'стойка '+String(r.slot+1).padStart(2,'0')+', U'+(r.u+1):
    'место '+String(r.slot+1).padStart(2,'0'));
}

function assignment(spec,freeGPUs,rigs,pickedIds){
  const candidates=freeGPUs(spec.vram);
  const picked=candidates.filter(r=>pickedIds.has(r.id));
  const html='<p class="model-minor"><strong>GPU в текущем зале</strong></p>'+(candidates.length
    ?'<div class="checklist">'+candidates.map(r=>'<label><input type="checkbox" data-gpu="'+r.id+'"'+(pickedIds.has(r.id)?' checked':'')+'>'+
      gpuName(r,rigs)+' · '+localMode[r.mode]+'</label>').join('')+'</div>'
    :'<p>Нет свободных GPU с '+spec.vram+' ГБ VRAM. Установи подходящий сервер или освободи устройство от другой задачи.</p>');
  return {picked,html};
}

function miningCost(picked,rigs,prices){
  return picked.filter(r=>r.mode==='mine').reduce((total,r)=>{
    const spec=rigs[r.kind];
    const gain=spec.rate*prices.altToBtc*prices.btc/prices.difficulty;
    return total+Math.max(0,gain-spec.kw*prices.tariff);
  },0);
}

function trainingForm(g,{freeGPUs,rigs,modelKey,datasetKey,training,pickedIds,prices,draftName}){
  const spec=models[modelKey], set=datasets[datasetKey];
  const {picked,html}=assignment(spec,freeGPUs,rigs,pickedIds);
  const compute=picked.reduce((sum,r)=>sum+rigs[r.kind].compute,0);
  const kw=picked.reduce((sum,r)=>sum+rigs[r.kind].kw,0);
  const projection=projectModel(spec,set,compute,kw,prices.tariff,24,training,kw*.26);
  const payback=projection&&(projection.paybackLow==null
    ?'Не окупается по прогнозу'
    :projection.paybackHigh==null?'от '+decimal(projection.paybackLow,1)+' ч, без верхней оценки'
      :decimal(projection.paybackLow,1)+'–'+decimal(projection.paybackHigh,1)+' ч');
  return '<div class="focus-block"><h3>Новый проект</h3>'+
    '<label class="select-label" for="model-name">Название продукта</label>'+
    '<input id="model-name" name="model-name" type="text" maxlength="56" placeholder="Например, Ассистент поддержки" value="'+escapeHtml(draftName??'')+'">'+

    menu('Модель','model-select',Object.entries(models).map(([key,m])=>[key,m.name+' · от '+m.vram+' ГБ']),modelKey)+
    menu('Датасет','dataset-select',Object.entries(datasets).map(([key,d])=>[key,d.name+' · '+dollars(d.price)]),datasetKey)+
    menu('Вычисления на обучение','training-select',[[1,'Базовые · ×1'],[1.25,'Расширенные · ×1,25'],[1.5,'Углублённые · ×1,5']],training)+
    stat('Версия датасета',set.revision)+stat('Покрытие сценариев',decimal(set.coverage*100)+'%')+html+
    (projection?'<h3>Прогноз при выбранных GPU</h3>'+
      stat('Обучение без простоев',decimal(projection.trainingHours,1)+' ч')+
      stat('До первого дохода',dollars(projection.costBeforeRevenue))+
      stat('Ожидаемый спрос',decimal(projection.expectedDemand)+' запросов/ч')+
      stat('Чистый результат за 24 ч',dollars(projection.net))+
      stat('Окупаемость',payback)+stat('Потерянная прибыль майнинга',dollars(miningCost(picked,rigs,prices),1)+'/ч прибыли')+
      '<p>Прогноз по текущему тарифу. Не учитывает аварии и изменение спроса.</p>':'')+
    '<div class="actions">'+button('Начать обучение','train',{primary:true,disabled:!picked.length||g.cash<set.price})+'</div></div>';
}

function priceInput(id,label,value,min,max,step){
  return '<label class="select-label" for="'+id+'">'+label+'</label>'+
    '<input type="number" id="'+id+'" name="'+id+'" value="'+value+'" min="'+min+'" max="'+max+'" step="'+step+'">';
}

function pricingPanel(m){
  const config=m.billing??defaultModelPricing(m.key);
  return '<div class="model-pricing" id="model-pricing-'+m.id+'"><p class="model-minor"><strong>Продажа доступа</strong></p>'+
    menu('Канал продаж','model-billing-mode',Object.entries(billingLabels),config.mode)+
    priceInput('model-api-price','Цена запроса API, $',config.apiPrice,.01,4,.01)+
    priceInput('model-subscription-price','Подписка на сутки, $',config.subscriptionPrice,.5,100,.01)+
    priceInput('model-subscription-quota','Квота запросов в сутки',config.quota,6,240,1)+
    '<div class="actions">'+button('Сохранить тарифы','modelPricing',{key:m.id,primary:true})+'</div>'+
    '<details><summary>Как начисляется оплата</summary><p>Сутки игрового времени. Подписчики обслуживаются первыми; плата только за выполненные запросы.</p></details></div>';
}

function keyPanel(m,hour){
  const enabled=m.phase==='live'&&m.billing?.mode!=='subscription';
  return '<p>Заявки компаний · оплата за выполненные запросы. Сначала обслуживаются подписчики, затем ключи и открытый API.</p>'+
    (!enabled?'<p class="notice">Для обслуживания ключей запусти модель и включи API. Срок договоров продолжает идти.</p>':'')+
    stat('Запросы по ключам',decimal(m.keyRequests??0))+
    stat('Доход от ключей в составе API',dollars(m.keyIncome??0,2))+
    '<div class="key-clients">'+clients.map(({name,hours,quota,rate},i)=>{
      const k=m.keys?.[i],state=keyState(k,hour),active=state==='Активен',wait=k&&k.end>hour;
      const price=keyPrice(m,models[m.key].price,i);
      return '<article><strong>'+name+'</strong> '+tag(state,active?'ok':'')+
        '<p>'+quota+' запросов · '+hours+' ч · до '+rate+' в час · '+dollars(price,2)+' за запрос</p>'+
        (k?'<code>RK-'+m.id+'-'+(i+1)+'-'+k.serial+'</code><progress max="'+quota+'" value="'+k.used+'"></progress>'+
          '<p>Осталось '+decimal(Math.ceil(quota-k.used))+' · '+dollars(k.used*price,2)+' получено'+(wait?' · ещё '+decimal(k.end-hour,1)+' ч':'')+'</p>':'')+
        (active?button('Отозвать','revokeKey',{key:i}):wait?'Ждём новую заявку':button('Выдать ключ','issueKey',{key:i,disabled:!enabled}))+'</article>';
    }).join('')+'</div>';
}

function modelSales(m,problem){
  const config=m.billing;
  const subscriptionRequests=config?.subscriptionRequests??0;
  return stat('Режим продаж',billingLabels[config?.mode??'api'])+
    (config&&config.mode!=='api'?
      stat('Ставка за запрос по подписке',dollars(config.subscriptionPrice/config.quota,4))+
      stat('Активные подписчики',m.phase==='live'?decimal(Math.floor(config.subscribers)):'Модель выключена')+
      stat('В сутки при полной квоте',dollars(m.phase==='live'?Math.floor(config.subscribers)*config.subscriptionPrice:0,2))+
      stat('Запросы подписчиков выполнены',problem?'Простой':m.phase!=='live'?'Нет активной нагрузки':config.availability===null?'Пока нет нагрузки':decimal(config.availability*100,1)+'%'):'')+
    stat('Запросы API / подписки',decimal(Math.floor(Math.max(0,m.requests-subscriptionRequests)))+' / '+decimal(Math.floor(subscriptionRequests)))+
    stat('Выручка API',dollars(config?.apiEarned??m.earned,2))+
    (config?stat('Выручка по подпискам',dollars(config.subscriptionEarned,2)):'');
}

function modelSection(section,body){
  return '<section class="model-section"><h4>'+section+'</h4>'+body+'</section>';
}
function projectDetails(g,m,{freeGPUs,rigs,pickedIds,liveReason}){
  const spec=models[m.key], problem=liveProblem(m,liveReason);
  const dataset=datasets[m.quality];
  const assigned=m.ids.map(id=>g.rigs.find(r=>r.id===id)).filter(Boolean);
  const training=m.phase==='training', live=m.phase==='live', ready=m.phase==='ready';
  const launch=live
    ?(problem?'<p class="model-warning" role="status">Запросы не обслуживаются: '+escapeHtml(problem)+'</p>':
      '<p>Сервис принимает запросы.</p>')+
      '<div class="actions">'+button('Остановить сервис','stopModel',{key:m.id})+'</div>'
    :ready?readyControls(m,spec,freeGPUs,rigs,pickedIds)
    :training?'<p>Запуск станет доступен после обучения.</p>':'<p>Обучение прервано. Для запуска нужен новый проект.</p>';
  const learning='<p>'+escapeHtml(dataset.name)+' · '+escapeHtml(m.datasetVersion)+
    ' · покрытие '+decimal(m.coverage*100)+'%</p>'+
    (training?workMeter(m):'')+
    (m.validation?stat('Оценка на отдельной выборке',decimal(m.score)+'/100')+
      (!m.validation.legacy?'<details><summary>Результаты проверки</summary><p>'+m.validation.correct+' из '+m.validation.total+
      ' проверочных примеров решено. Это оценка игровой симуляции.</p><div class="table">'+
      m.validation.breakdown.map(b=>row(escapeHtml(b.label),b.correct+' из '+b.count)).join('')+'</div></details>':
      '<p>Оценка перенесена из старого сохранения. Отдельной выборки для этой версии нет.</p>'):'')+
    stat('Датасет и обучение',dollars(m.trainingCost,2))+
    (live||ready?'<div class="actions">'+button('Обучить новую версию','modelRevision',{key:m.id})+'</div>':'')+
    (training?'<div class="actions">'+button('Прервать обучение','stopModel',{key:m.id})+'</div>':'');
  const workload=(live||m.requests>0)?'<details><summary>Очередь и расходы</summary>'+
    stat('В очереди API',decimal(Math.floor(m.queue)))+stat('Выполнено / потеряно',decimal(Math.floor(m.requests))+' / '+decimal(Math.floor(m.dropped)))+
    (live?stat('Ожидаемая задержка',problem||m.latency==null?'Нет доступной обработки':decimal(m.latency,1)+' мин'):'')+
    stat('Электричество инференса',dollars(m.servingCost,2))+
    stat('Себестоимость запроса',m.requests>0?dollars(m.costPerRequest,4):'Пока нет запросов')+
    (m.history.length?'<p class="model-minor"><strong>Последние выплаты по часам</strong></p><div class="table">'+
      m.history.slice(-4).reverse().map(h=>row('День '+(1+Math.floor(h.hour/24))+' · '+String(h.hour%24).padStart(2,'0')+':00',
      decimal(h.served)+' запросов · расходы '+dollars(h.cost,2),'<strong>'+dollars(h.revenue,2)+'</strong>')).join('')+'</div>':'')+'</details>':'';
  const sales=live||ready?'<div class="model-sales">'+pricingPanel(m)+'<div class="model-sales-data">'+modelSales(m,problem)+'</div></div>'+workload:
    '<p>'+(training?'Тарифы можно задать после обучения.':'У этой версии нет продаж.')+'</p>';
  const equipment=assigned.length?'<details><summary>Выделенные GPU · '+assigned.length+
    '</summary><div class="table">'+assigned.map(r=>row(gpuName(r,rigs),training?'Обучение':'Инференс')).join('')+'</div></details>':'';
  return '<div class="focus-block model-project" id="model-project-'+m.id+'"><div class="section-head"><div><h3>'+title(m)+'</h3>'+
    (m.name?'<p>'+spec.name+'</p>':'')+'</div>'+tag(statusLabel(m,problem),problem?'warn':live?'ok':'')+'</div>'+
    modelSection('Обучение',learning+(training?equipment:''))+
    modelSection('Запуск',launch+(live?equipment:''))+
    modelSection('Продажи',sales)+
    (live||ready?modelSection('API-ключи',keyPanel(m,g.hour)):'')+
    (m.phase==='cancelled'?'<div class="actions">'+button('Удалить из каталога','forgetModel',{key:m.id})+'</div>':'')+'</div>';
}

function readyControls(m,spec,freeGPUs,rigs,pickedIds){
  const {picked,html}=assignment(spec,freeGPUs,rigs,pickedIds);
  return html+'<div class="actions">'+button('Запустить сервис','deploy',{key:m.id,primary:true,disabled:!picked.length})+
    button('Удалить из каталога','forgetModel',{key:m.id})+'</div>';
}

export function portfolioPanel(g,{freeGPUs,rigs,modelKey,datasetKey,training,selectedId,ids,isHall,market,draftName,liveReason}){
  const hall=typeof isHall==='function'?isHall(g):isHall??g.stage;
  if(!hall)return '<h2>Свои модели</h2><p>Обучение и инференс доступны после открытия машинного зала.</p>'+button('К инженерии','switch',{key:'system'});
  const selected=g.models.find(m=>m.id===Number(selectedId));
  const prices=typeof market==='function'?market(g):market;
  const pickedIds=ids instanceof Set?ids:new Set(ids||[]);
  const context={freeGPUs,rigs,pickedIds,prices,draftName,liveReason,
    modelKey:Object.hasOwn(models,modelKey)?modelKey:'text',
    datasetKey:Object.hasOwn(datasets,datasetKey)?datasetKey:'standard',
    training:[1,1.25,1.5].includes(Number(training))?Number(training):1};
  return '<div class="section-head"><div><h2>Свои модели</h2><p>В каждой задаче только выделенные ей GPU.</p></div>'+
    (selected?button('Новый проект','modelForm',{primary:true}):'')+'</div>'+listProjects(g.models,selected?.id,liveReason)+
    (selected?projectDetails(g,selected,context):trainingForm(g,context));
}
