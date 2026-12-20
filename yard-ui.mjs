import {facilityVariants,facilitySpec} from './equipment-catalog.mjs';
import {rackMount} from './infra.mjs';
import {infrastructure,rackUnits,previewInfrastructure,rackFreeUnits,rigs,rigSpec,gearTable,roomLoad,liveRoomStatus,nextIncident,rackAirflow,previewAirflow,hallLayout,adjacentHallSlots} from './sim.mjs';
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const number=(n,d=0)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(n);
const labels=['A','B','C'];
export const unitInfo={
  rack:'24U для GPU и ASIC',feed:'Ввод на 8 кВт',cool:'Отвод тепла 4,2 кВт',
  net:'5 ед. сети',ups:'Резерв до 4 игровых часов'
};
const tags={rack:'СТ',feed:'ЭЛ',cool:'ОХ',net:'СЕ',ups:'ИБ'};
const color={rack:'rack',feed:'feed',cool:'cool',net:'net',ups:'ups'};
const mk=(text,action,key='',cls='',disabled=false)=>
  '<button data-action="'+action+'"'+(key!==''?' data-key="'+key+'"':'')+(cls?' class="'+cls+'"':'')+(disabled?' disabled':'')+'>'+text+'</button>';
const row=(text,small,right)=>'<div class="row"><div><b>'+text+'</b><small>'+small+'</small></div>'+right+'</div>';
export function yardPanel(g,y){
  const sys=g.systems[g.room];
  if(!Array.isArray(sys.units))return '<h2>Стройка</h2><p>Открой машинный зал. Гараж и его оборудование останутся на отдельной площадке.</p>'+mk('К инженерии','switch','system','primary');
  const current=sys.units.find(t=>t.id===y.selected);
  const hover=y.hover??y.slot;
  const action=y.moving?'moveUnit':'build';
  const spec={kind:y.kind,id:y.selected,slot:hover,rotation:y.rotation,zone:y.zone,variant:y.variant};
  const preview=previewInfrastructure(g,action,spec);
  const layout=hallLayout(g);
  const airflow=rackAirflow(g);
  const localAir=airflow.rows.find(row=>row.id===current?.id);
  const airPreview=(y.moving||y.kind)&&!preview.error&&airflow.enabled?previewAirflow(g,action,spec):null;
  const changes=(airPreview?.changes??[]).filter(change=>Math.abs(change.delta)>=1)
    .sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)).slice(0,3);
  const describeAir=()=>localAir&&airflow.enabled?
    '<p>Забор '+number(localAir.inlet,1)+' °C · выхлоп '+number(localAir.exhaust,1)+' °C.'+
    (localAir.contributors?.length?' Горячий воздух от площадок '+localAir.contributors.map(source=>String(source.slot+1)).join(', ')+'.':'')+'</p>'+
    '<div class="actions">'+mk(localAir.blanked?'Заглушки установлены':'Заглушки · 40 $','blankRack',current.id,'',localAir.blanked||g.cash<40)+
    ((localAir.contributors??[]).find(source=>adjacentHallSlots(layout,current.slot,source.slot))?mk('Разделитель · 75 $','airDivider',current.id,'',g.cash<75):'')+'</div>':'';

  const guide=!sys.units.some(t=>t.kind==='rack')?'Поставь стойку 24U.':
    !sys.units.some(t=>t.kind==='feed')?'Поставь электроввод в тот же контур, что и стойку.':
    !sys.units.some(t=>t.kind==='cool')?'Добавь охлаждение, чтобы стойки не перегрелись.':
    !sys.units.some(t=>t.kind==='net')?'Добавь сетевой шкаф для майнинга, аренды и API.':
    'Нажми на стойку, открой список U и поставь оборудование.';
  const tiles=Array.from({length:layout.slots.length},(_,i)=>{
    const t=sys.units.find(t=>t.slot===i), displayed=String(i+1).padStart(2,'0');
    return '<button data-yard-slot="'+i+'" aria-pressed="'+(i===y.slot)+'" class="'+(t?color[t.kind]:'')+
      '" aria-label="Площадка '+displayed+(t?', '+infrastructure[t.kind].name:'')+'">'+displayed+(t?'<small>'+tags[t.kind]+'</small>':'')+'</button>';
  }).join('');
  const installed=facilitySpec(current);
  const desired=facilityVariants[y.variant];
  const details=entry=>number(entry.capacity,2)+(entry.kind==='ups'?' ч ном.':' кВт')+
    (entry.drawKw?' · '+number(entry.drawKw,3)+' кВт служебной нагрузки':'')+
    ' · '+number(entry.maintenancePerHour,2)+' $/ч содержание';
  return '<div class="section-head"><div><h2>Стройка</h2><p>Выбери модуль и площадку. Проходы между площадками свободны.</p></div><span class="site-mark">'+
    sys.units.filter(t=>t.slot>=0).length+' / '+layout.slots.length+'</span></div><div class="notice">'+guide+'</div>'+
    (!airflow.enabled?'<div class="actions">'+mk('Включить охлаждение по планировке','enableAirflow')+'</div>':'')+
    '<div class="actions">'+mk('Редактор площадки','openFloorPlan')+'</div>'+
    '<div class="yard-grid" style="grid-template-columns:repeat('+layout.columns+',minmax(0,1fr))" aria-label="План площадок">'+tiles+'</div>'+
    (current&&!y.moving&&!y.kind?'<div class="focus-block"><div class="section-head"><h3>'+(installed?.name??infrastructure[current.kind].name)+'</h3>'+
      '<span class="tag">Контур '+labels[current.zone]+'</span></div>'+
      (current.kind==='rack'?'<p>Свободно '+rackFreeUnits(g,current.id,g.room,gearTable(g))+' из '+rackUnits+'U.</p>'+describeAir()+mk('Оборудование стойки','rackShop','','primary'):'<p>'+(installed?details(installed):unitInfo[current.kind])+'</p>')+
      '<div class="actions">'+mk('Переместить','beginMove','','',current.legacy)+mk('Повернуть 90°','rotateUnit')+
      mk('Продать модуль','sellUnit','','danger')+'</div><div class="actions"><span class="tag">Переподключить</span>'+
      labels.map((x,i)=>mk(x,'routeUnit',i,'',i===current.zone)).join('')+'</div></div>':'')+
    (y.kind||y.moving?'<div class="focus-block"><div class="section-head"><h3>'+ (y.moving?'Перенос: ':'Монтаж: ')+
      (desired?.name??infrastructure[y.moving?current.kind:y.kind].name)+'</h3><span class="tag">'+y.rotation*90+'°</span></div>'+
      '<div class="actions">'+labels.map((x,i)=>mk('Контур '+x,'yardZone',i,i===y.zone?'primary':'',y.moving)).join('')+'</div>'+
      (preview.error?'<div class="notice">'+preview.error+'</div>':'')+
      (changes.length?'<div class="notice">После монтажа: '+changes.map(change=>'место '+String(change.slot+1)+
        ' · '+(change.delta>0?'+':'')+number(change.delta,1)+' °C на заборе').join('; ')+'</div>':'')+
      '<div class="actions">'+mk(y.moving?'Переместить сюда':'Поставить за '+number(preview.price)+' $','placeUnit','','primary',Boolean(preview.error))+
      mk('Повернуть','rotateGhost')+mk('Отмена','cancelPlace')+'</div></div>':'')+
    '<h3>Модули</h3><div class="table">'+Object.entries(infrastructure).map(([k,unit])=>
    row(unit.name,unitInfo[k],mk(number(unit.price)+' $','unitKind',k,y.kind===k&&!y.variant?'primary':''))).join('')+'</div>'+
    '<h3>Усиленные модули</h3><div class="table">'+Object.entries(facilityVariants).map(([k,unit])=>
      row(unit.name,details(unit),mk(number(unit.price)+' $','unitKind',k,y.variant===k?'primary':''))).join('')+'</div>';
}
export function rackPanel(g,rack,selectedU,selectedRigId){
  if(!rack)return '<h2>Оборудование</h2><p>Выбери установленную стойку, чтобы смонтировать серверы и ASIC.</p>'+mk('К стройке','switch','build','primary');
  const ours=g.rigs.filter(r=>r.room===g.room&&r.rack===rack.id);
  const rented=g.contracts.filter(c=>c.room===g.room).flatMap(c=>(c.mounts??[]).filter(m=>m.rack===rack.id));
  const units=Array.from({length:rackUnits},(_,i)=>{
    const rig=ours.find(r=>i>=r.u&&i<r.u+rigSpec(g,r).u), reserved=rented.some(r=>i>=r.u&&i<r.u+r.size);
    return '<button data-u="'+i+'" aria-label="Юнит '+(i+1)+(rig?', '+escape(rigSpec(g,rig).name):reserved?', клиентский':'')+
      '" class="'+(rig?'filled':reserved?'reserved':'')+'"'+(selectedU===i?' aria-pressed="true"':'')+'>'+String(i+1).padStart(2,'0')+'</button>';
  }).join('');
  const relocatable=g.rigs.filter(r=>['idle','mine'].includes(r.mode)&&(r.room!==g.room||r.rack!==rack.id||r.u!==selectedU));
  const absolute=roomLoad(g).zones.find(s=>s.zone===rack.zone);
  const draw=ours.reduce((n,r)=>n+(r.mode==='idle'?.023:rigSpec(g,r).kw),0);
  return '<div class="section-head"><div><h2>Стойка 24U</h2><p>Площадка '+String(rack.slot+1).padStart(2,'0')+' · контур '+labels[rack.zone]+'</p></div>'+
    '<span class="tag">'+rackFreeUnits(g,rack.id,g.room,gearTable(g))+'U свободно</span></div><div class="statline"><span>Тепловыделение / потребление</span><strong>'+
    number(draw,2)+' кВт</strong></div><div class="statline"><span>Ввод / холод контура</span><strong>'+number(absolute?.feed||0,1)+' / '+number(absolute?.cool||0,1)+' кВт</strong></div>'+
    '<div class="slot-grid unit-grid" aria-label="Юниты стойки">'+units+'</div>'+
    (ours.length?'<div class="table">'+ours.map(r=>row(escape(rigSpec(g,r).name),'U'+(r.u+1)+'–'+(r.u+rigSpec(g,r).u),
    mk(r.id===selectedRigId?'Выбрано':'Открыть','inspectRig',r.id,'',r.id===selectedRigId))).join('')+'</div>':'')+
    (!selectedRigId?'<h3>Купить в U'+(selectedU+1)+'</h3><div class="table">'+Object.entries(rigs).map(([key,s])=>{
      const obstacle=rackMount(g,{rack:rack.id,u:selectedU,size:s.u,gearSizes:gearTable(g)}).error;
      const drawText=s.u+'U · +'+number(s.kw,2)+' кВт в работе'+(s.vram?' · '+s.vram+' ГБ':'');
      const issue=obstacle??(!absolute?.feed?'Нет ввода для запуска.':absolute.kw+s.kw>absolute.feed?'После запуска не хватит ввода.':
        absolute.kw+s.kw>absolute.cool?'После запуска может не хватить охлаждения.':null);
      return row(s.name,drawText+(issue?' · '+issue:''),mk(number(s.price)+' $','buy',key,'',g.cash<s.price||Boolean(obstacle)));
    }).join('')+'</div>'+
    (relocatable.length?'<h3>Перенести своё оборудование</h3><div class="table">'+relocatable.map(r=>row(escape(rigSpec(g,r).name),
    (g.systems[r.room].units?'Зал '+g.systems.slice(0,r.room+1).filter(sys=>Array.isArray(sys.units)).length:'Гараж')+' · '+String(r.slot+1).padStart(2,'0')+' · '+rigSpec(g,r).u+'U',
    mk('В U'+(selectedU+1),'mountExisting',r.id))).join('')+'</div>':''):'');
}
export function incidentPanel(g){
  const e=nextIncident(g);if(!e)return '';
  const label={grid:'Проверка электросети',cool:'Снижение мощности охлаждения',net:'Окно обслуживания сети'}[e.type];
  if(e.start-g.hour>12)return '';
  const status=liveRoomStatus(g), affected=status.filter(s=>s.kw>0&&(!s.online||s.kw>s.cooling||!s.network));
  const affectedRacks=g.systems[g.room].units.filter(t=>t.kind==='rack'&&affected.some(s=>s.zone===t.zone));
  return '<div class="notice"><strong>'+label+'</strong> · '+(e.start>g.hour?'через '+number(e.start-g.hour,1)+' ч':'идёт')+
    (affectedRacks.length?' · затронуто стоек: '+affectedRacks.length:'')+'<br>'+
    {grid:'Проверь ИБП нагруженного контура или освободи его от критичных задач.',cool:'Добавь охладитель в нагруженный контур или снизь нагрузку.',net:'Освободи полосу или подключи второй сетевой шкаф в том же контуре.'}[e.type]+'</div>';
}
