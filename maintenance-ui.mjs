import {maintenanceParts,maintenanceComponents,maintenanceCondition,maintenanceOffline,maintenanceLocked,
  maintenanceScheduled,maintenanceRisk} from './maintenance.mjs';

const escapeText=text=>String(text).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const localNumber=(n,d=0)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(n);
const dollars=n=>localNumber(n,2)+' $';
const action=(label,name,key,opts={})=>'<button data-action="'+name+'"'+(key===undefined?'':' data-key="'+escapeText(key)+'"')+
  (opts.primary?' class="primary"':'')+(opts.disabled?' disabled':'')+(opts.pressed?' aria-pressed="true"':'')+'>'+label+'</button>';
const stat=(label,current)=>'<div class="statline"><span>'+label+'</span><strong>'+current+'</strong></div>';
const row=(label,note,control='')=>'<div class="row"><div><b>'+label+'</b><small>'+note+'</small></div>'+control+'</div>';
const wrap=content=>'<div class="table">'+content+'</div>';
const phaseLabel={planned:'Запланировано',warming:'Подготовка резерва',replacement:'Замена детали',restart:'Проверка и запуск'};
const causes={fan:'Наработка и нагрев',psu:'Нагрузка питания и нагрев',drive:'Запись, обучение и нагрев'};
const jobName={idle:'Простой',mine:'Майнинг',rent:'Аренда GPU',train:'Обучение',serve:'API'};
function clock(hour){return 'День '+(1+Math.floor(hour/24))+' · '+String(Math.floor(hour)%24).padStart(2,'0')+':'+String(Math.floor((hour%1)*60)).padStart(2,'0');}
function menu(label,id,options,selected){
  return '<label class="select-label" for="'+id+'">'+label+'</label><select id="'+id+'">'+options.map(([key,title])=>
    '<option value="'+escapeText(key)+'"'+(String(key)===String(selected)?' selected':'')+'>'+title+'</option>').join('')+'</select>';
}
function labelRig(r,gear){
  return '#'+r.id+' · '+escapeText(gear[r.kind].name)+(r.rack?' · место '+String(r.slot+1).padStart(2,'0')+', U'+(r.u+1):'');
}
function selectedPart(rig,part){
  return Object.hasOwn(maintenanceParts,part)&&!(rig.kind==='asic'&&part==='drive')?part:'fan';
}
function overview(g,rig,gear){
  const job=maintenanceScheduled(g,rig.id), condition=maintenanceCondition(g,rig.id);
  if(job)return phaseLabel[job.phase]+' · '+localNumber(condition,condition<1?2:0)+'%';
  if(maintenanceOffline(g,rig.id))return 'Отказ · '+localNumber(condition,condition<1?2:0)+'%';
  if(maintenanceLocked(g,rig.id))return 'Резерв переноса · '+localNumber(condition,condition<1?2:0)+'%';
  return jobName[rig.mode]+' · '+localNumber(rig.temp,1)+' °C · '+localNumber(condition,condition<1?2:0)+'%';
}
function jobDetails(g,plan,selected,gear){
  const source=labelRig(selected,gear), target=g.rigs.find(r=>r.id===plan.targetId);
  const title='<div class="section-head"><div><h3>'+source+'</h3><p>'+escapeText(maintenanceParts[plan.kind].name)+'</p></div>'+
    '<span class="tag '+(plan.phase==='planned'?'':'warn')+'">'+phaseLabel[plan.phase]+'</span></div>';
  const estimatedLeft=plan.phase==='planned'?plan.remaining+Math.max(0,plan.start-g.hour):
    plan.phase==='warming'?plan.remaining+maintenanceParts[plan.kind].hours+.25:
    plan.phase==='replacement'?plan.remaining+.25:plan.remaining;
  return title+stat('Начало',clock(plan.start))+stat('Осталось по плану',localNumber(estimatedLeft,2)+' ч')+
    (plan.ownerLabel?stat('Нагрузка',escapeText(plan.ownerLabel)):'')+
    (target?stat(plan.transferred?'Перенесено на':'Резерв',labelRig(target,gear)):'')+
    stat('Накопленный простой',localNumber(plan.downtime,2)+' ч')+
    (plan.phase==='planned'?'<div class="actions">'+action('Отменить план','cancelMaintenance',plan.sourceId)+'</div>':'');
}
function incidents(g,failures){
  const failed=(failures??[]).filter(f=>f.room===g.room);
  if(!failed.length)return '';
  return '<h3>Внеплановые отказы</h3>'+wrap(failed.slice(0,8).map(f=>row(
    '#'+f.id+' · '+escapeText(maintenanceParts[f.kind].name),
    clock(f.started)+' · устройство '+localNumber(f.downtime,2)+' ч недоступно'+
    (f.ownerLabel?' · '+escapeText(f.ownerLabel)+': '+localNumber(f.serviceDown,2)+' ч простоя':'')+
    (f.payout!==null?' · выплата '+dollars(f.payout)+' · штраф '+dollars(f.penalty):''),
    '<span class="tag '+(f.ended===null?'warn':'ok')+'">'+(f.ended===null?'Не устранён':'Закрыт')+'</span>')).join(''))+
    '<p>Если ремонт закрывал отказ, часть времени может быть в обоих отчётах. Эти часы не складываются.</p>';
}
function report(g,history){
  const inRoom=history.filter(p=>p.room===g.room);
  if(!inRoom.length)return '';
  return '<h3>Завершённые работы</h3>'+wrap(inRoom.slice(0,8).map(p=>row(
    '#'+p.sourceId+' · '+escapeText(maintenanceParts[p.kind].name),
    clock(p.finished)+' · '+(p.transferred?'нагрузка на #'+p.targetId:'без переноса')+' · простой '+localNumber(p.downtime,2)+' ч'+
    (p.ownerLabel?' · '+escapeText(p.ownerLabel):'')+
    (p.payout!==null?' · выплата '+dollars(p.payout)+' · штраф '+dollars(p.penalty):''),
    '<strong>'+dollars(p.partCost)+'</strong>')).join(''));
}
export function maintenancePanel(g,{gear,selectedId,targetId,kind,delay=0,preview}){
  const m=g.maintenance??{parts:{},jobs:[],history:[]};
  const devices=g.rigs.filter(r=>r.room===g.room);
  const selected=devices.find(r=>r.id===Number(selectedId))??devices[0];
  const title='<div class="section-head"><div><h2>Обслуживание</h2><p>Износ зависит от работы и температуры. Плановый перенос спасает аренду и API от простоя.</p></div></div>';
  const roster=devices.length?wrap(devices.map(r=>row(labelRig(r,gear),overview(g,r,gear),
    action(r===selected?'Выбрано':'Выбрать','maintenanceSelect',r.id,{pressed:r===selected}))).join('')):
    '<p>В этом помещении пока нет устройств.</p>';
  const buy='<h3>Склад запчастей</h3>'+wrap(Object.entries(maintenanceParts).map(([key,part])=>row(part.name,
    'В наличии: '+(m.parts[key]??0),action('Купить '+dollars(part.price),'buyPart',key,{disabled:g.cash<part.price}))).join(''));
  if(!selected)return title+roster+buy+report(g,m.history)+incidents(g,m.failures);
  const plan=maintenanceScheduled(g,selected.id);
  if(plan)return title+roster+'<div class="focus-block">'+jobDetails(g,plan,selected,gear)+'</div>'+buy+report(g,m.history)+incidents(g,m.failures);
  const component=selectedPart(selected,kind);
  const workshop=selected.kind==='asic'?['fan','psu']:Object.keys(maintenanceParts);
  const wear=maintenanceComponents(g,selected.id);
  const options=[['','Без переноса — остановить на ремонт']];
  if(selected.mode==='rent'||selected.mode==='serve'){
    for(const spare of devices.filter(r=>r.id!==selected.id&&r.mode==='idle')){
      const offer=preview({id:selected.id,targetId:spare.id,kind:component,start:g.hour+delay});
      if(!offer.error)options.push([spare.id,labelRig(spare,gear)]);
    }
  }
  const picked=options.some(([k])=>String(k)===String(targetId))?Number(targetId)||null:null;
  const quote=preview({id:selected.id,targetId:picked,kind:component,start:g.hour+delay});
  const form='<div class="focus-block"><h3>План замены · #'+selected.id+'</h3>'+
    wrap(workshop.map(k=>row(escapeText(maintenanceParts[k].name),causes[k],'<strong>'+localNumber(wear[k],wear[k]<1?2:1)+'%</strong>')).join(''))+
    '<p class="dispatch-subtle">'+escapeText(maintenanceRisk(g,selected,component))+'</p>'+
    (maintenanceCondition(g,selected.id)<36?'<div class="notice">Деталь близка к отказу. Перенеси рабочую нагрузку до остановки.</div>':'')+
    menu('Деталь','maintenance-part',workshop.map(k=>[k,maintenanceParts[k].name]),component)+
    (selected.mode==='rent'||selected.mode==='serve'?menu('Резервный GPU','maintenance-spare',options,picked??''):'')+
    menu('Начало ремонта','maintenance-delay',[[0,'Сейчас'],[.5,'Через 30 мин'],[2,'Через 2 ч'],[6,'Через 6 ч'],[12,'Через 12 ч']],delay)+
    (quote.error?'<div class="notice">'+escapeText(quote.error)+'</div>':
      stat('Готовность по плану',clock(quote.eta))+stat('Ожидаемый простой',localNumber(quote.downtime,2)+' ч')+
      stat('Деталь',dollars(quote.price)+(quote.parts?' · оплачена, со склада':' · надо купить'))+
      (quote.ownerLabel?stat('Затронутая нагрузка',escapeText(quote.ownerLabel)):'')+
      (quote.targetId?'<p>Сначала резерв будет готовиться 30 минут. Перенос произойдёт только если резерв останется доступным.</p>':'')+
      (!quote.parts?'<p>Купи запчасть на складе, чтобы подтвердить работу.</p>':''))+
    '<div class="actions">'+action('Подтвердить замену','scheduleMaintenance',selected.id,{primary:true,disabled:!!quote.error||!quote.parts})+'</div></div>';
  return title+roster+form+buy+report(g,m.history)+incidents(g,m.failures);
}
