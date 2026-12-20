import {maintenanceComponents,maintenanceCondition,maintenanceOffline,maintenanceParts,maintenanceScheduled} from './maintenance.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const fmt=(n,d=1)=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:d});
const button=(text,action,{key='',disabled=false,pressed=false}={})=>
  '<button type="button" data-action="'+action+'"'+(key!==''?' data-key="'+esc(key)+'"':'')+(disabled?' disabled':'')+
    (pressed?' aria-pressed="true"':'')+'>'+text+'</button>';
const row=(label,value)=>'<div class="statline"><span>'+label+'</span><strong>'+value+'</strong></div>';
const phases={planned:'Ожидает запуска',warming:'Подготовка резерва',replacement:'Замена детали',restart:'Проверка и запуск'};
export function walkTargetDevices(g,target){
  if(!target||target.room!==g.room)return [];
  if(target.kind==='rack')return g.rigs.filter(r=>r.room===g.room&&String(r.rack)===String(target.id)).sort((a,b)=>a.u-b.u);
  if(target.kind==='rig')return g.rigs.filter(r=>r.room===g.room&&r.id===Number(target.id));
  return [];
}
export function localServicePanel(g,{target,near,selected,part,gear,preview}){
  if(!target||target.room!==g.room)return '<h2>Осмотр</h2><p>Подойди к оборудованию и нажми E.</p>';
  const list=walkTargetDevices(g,target);
  const title=target.kind==='rack'?'Стойка · место '+fmt(target.slot+1,0):target.kind==='pc'?'Домашний ПК':'Осмотр устройства';
  const open=near&&near.kind===target.kind&&String(near.id)===String(target.id)&&near.room===target.room&&target.access;
  const header='<div class="walk-service-head"><small>Работа на площадке</small><h2>'+title+'</h2><p>'+
    (open?'Доступ открыт.':'К оборудованию можно вернуться: подойди и нажми E.')+'</p></div>';
  if(!list.length)return header+'<p>Здесь пока нет установленного оборудования.</p>'+button('Открыть каталог','switch',{key:'shop'});
  const rig=list.find(r=>r.id===Number(selected))??list[0], spec=gear[rig.kind], current=maintenanceComponents(g,rig.id);
  const job=maintenanceScheduled(g,rig.id);
  const ids=Object.keys(maintenanceParts).filter(k=>!(rig.kind==='asic'&&k==='drive'));
  if(!ids.includes(part))part='fan';
  const chosen=maintenanceParts[part], available=g.maintenance?.parts?.[part]??0, quote=preview({id:rig.id,kind:part,start:g.hour});
  return header+(list.length>1?'<div class="actions">'+list.map(r=>button('U'+fmt((r.u??0)+1,0)+' · #'+r.id,'walkServiceSelect',{key:r.id,pressed:r===rig})).join('')+'</div>':'')+
    '<div class="focus-block"><h3>'+esc(spec.name)+'</h3>'+row('Температура',fmt(rig.temp,1)+' °C')+
    row('Состояние',fmt(maintenanceCondition(g,rig.id),1)+'%')+row('Работа',job?phases[job.phase]:maintenanceOffline(g,rig.id)?'Неисправно':
      ({mine:'Майнинг',rent:'Аренда',train:'Обучение',serve:'API',idle:'Простой'})[rig.mode])+'</div>'+
    (job?'<p role="status">Работа идёт. Осталось около '+fmt(job.remaining,2)+' игрового ч.</p>':
      '<h3>Запчасти</h3><div class="actions">'+ids.map(id=>button(esc(maintenanceParts[id].name)+' · '+fmt(current[id],1)+'%','walkPart',{key:id,pressed:id===part})).join('')+'</div>'+
      (quote.error?'<p class="notice">'+esc(quote.error)+'</p>':row('Простой при замене',fmt(quote.downtime,2)+' ч'))+
      row('На складе',fmt(available,0))+'<div class="actions">'+
      button('Купить · '+fmt(chosen.price,0)+' $','buyPart',{key:part,disabled:g.cash<chosen.price})+
      button('Заменить на месте','walkReplace',{key:rig.id,disabled:!open||!available||!!quote.error})+'</div>')+
    '<div class="actions">'+button('Плановое обслуживание','walkServiceDesk',{key:rig.id})+'</div>';
}
