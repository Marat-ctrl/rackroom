import {electricalPower,generatorTerms,powerCircuits} from './power-control.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const number=(n,d=2)=>Number.isFinite(n)?new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(n):'—';
const stateWords={grid:'Внешняя сеть',ups:'ИБП',generator:'Генератор',none:'Без питания'};
const reasonWords={
  'single-input':'Один ввод, его контур отключён',
  'circuit-failed':'Оба доступных контура отключены',
  'circuit-cap':'Нет свободной мощности на подходящем контуре',
  'shared-cap':'Исчерпан общий ввод A/B',
  'power-off':'Питание зала отключено',
  'ups-empty':'Сеть отключена, резерв ИБП исчерпан',
  'ups-cap':'ИБП не тянет эту нагрузку',
  'generator-starting':'Ожидает запуска генератора',
  'generator-fuel':'У генератора кончилось топливо',
  'generator-cap':'Не хватает мощности резервного генератора',
  'worker-paused':'Остановлено диспетчерской',
  'network':'Не хватает сети',
  'cooling':'Не хватает охлаждения',
  'cap':'Ограничено лимитом',
  'stabilizing':'Ожидает стабилизации',
  'thermal-trip':'Остывает после перегрева',maintenance:'Обслуживание или отказ детали'
};
export const powerReasonText=reason=>reasonWords[reason]??'Нет подходящего питания';
const generatorWords={'not-installed':'Не установлен',disarmed:'Автозапуск выключен',standby:'Готов к резерву',
  starting:'Запуск',running:'Несёт нагрузку','fuel-empty':'Топливо кончилось'};
const button=(label,action,attrs={})=>'<button data-action="'+action+'"'+
  Object.entries(attrs).map(([k,v])=>v===true?' '+k:v===false?'':' '+k+'="'+escape(v)+'"').join('')+'>'+label+'</button>';
const row=(label,detail,right='')=>'<div class="row"><div><b>'+label+'</b><small>'+detail+'</small></div>'+right+'</div>';
const line=(label,content)=>'<div class="statline"><span>'+label+'</span><strong>'+content+'</strong></div>';
const kw=n=>number(n)+' кВт';
const kwh=n=>number(n)+' кВт·ч';
const chains={A:'A',B:'B',AB:'A → B',BA:'B → A'};
const zonesLabel={'A':'Контур A','B':'Контур B',shared:'Общий ввод A/B'};
export function powerRackPath(plan,rackId){
  const paths=plan?.routes.filter(r=>r.rack===rackId)??[];
  if(!paths.length)return '';
  return '<div class="focus-block"><h3>Путь питания стойки</h3><div class="table">'+paths.map(r=>{
    const route=r.circuit?stateWords[r.source]+' → '+r.circuit:powerReasonText(r.reason);
    const wiring=r.primary+(r.secondary?' → '+r.secondary:' · один ввод');
    return row(r.rigId===null?'Нагрузка клиента':'Устройство '+escape(r.rigId),escape(wiring),
      '<span class="tag '+(r.circuit?'ok':'warn')+'">'+escape(route)+'</span>');
  }).join('')+'</div></div>';
}
export function powerPanel({system,plan,forecast=null,racks=system?.units?.filter(u=>u.kind==='rack')??[],cash=Infinity}={}){
  const cfg=electricalPower(system);
  if(!Array.isArray(system?.units))return '<h2>Питание</h2><p>Раздельные вводы доступны после открытия машинного зала.</p>';
  if(!cfg.enabled)return '<h2>Питание A/B</h2><p>Зал использует прежнюю схему. В новой можно развести стойки по A и B. Сначала все стойки будут на A. Разведи нагрузку по веткам. Общий ввод по-прежнему ограничивает суммарную мощность.</p>'+
    button('Включить схему A/B','setPowerMode',{'data-enabled':'true',class:'primary'});
  const limits=[...powerCircuits,'shared'].map(circuit=>{
    const limit=cfg.limits[circuit], used=circuit==='shared'?plan?.totalKw:plan?.circuits[circuit].drawKw;
    const ceiling=circuit==='shared'?plan?.sharedCap:plan?.circuits[circuit].limitKw;
    const fault=circuit!=='shared'&&plan?.circuits[circuit].failed;
    return row(zonesLabel[circuit],fault?'Контур отключён':kw(used)+' из '+kw(ceiling),
      '<label>Лимит <input type="number" step="0.05" min="0" max="250" data-power-limit="'+circuit+
      '" aria-label="Лимит '+zonesLabel[circuit]+'" placeholder="По паспорту" value="'+escape(limit)+'"></label>'+
      button('Сохранить','setPowerLimit',{'data-key':circuit}));
  }).join('');
  const wiring=racks.map(u=>{
    const selected=(cfg.racks[u.id]??['A']).join('');
    return row('Стойка '+number(u.slot+1,0),'Резервный ввод доступен серверам GPU 48 ГБ',
      '<select aria-label="Вводы стойки '+number(u.slot+1,0)+'" data-power-rack="'+escape(u.id)+'">'+Object.entries(chains).map(([key,title])=>
        '<option value="'+key+'"'+(key===selected?' selected':'')+'>'+title+'</option>').join('')+'</select>'+
      button('Подключить','assignPowerRack',{'data-key':u.id}));
  }).join('');
  const controls=plan?.assignments.map(job=>{
    const override=cfg.priorities[job.id]??0, state=job.state==='served'?'Питание есть':powerReasonText(job.reason);
    return row(escape(job.label),escape(state)+' · '+kw(job.electricalKw),
      '<input type="number" step="1" min="-9" max="9" aria-label="Приоритет '+escape(job.label)+
      '" data-power-priority="'+escape(job.id)+'" value="'+escape(override)+'">'+
      button('Задать','setPowerPriority',{'data-key':job.id}));
  }).join('');
  const gen=plan?.generator??cfg.generator;
  const generator=gen.installed?'<div class="table">'+row(generatorWords[gen.phase]??'Генератор',
    gen.phase==='starting'?'До запуска '+number(gen.delayRemaining,2)+' ч':kw(generatorTerms.maxKw)+' · '+number(gen.fuelLiters,2)+' / '+generatorTerms.tankLiters+' л',
    button(gen.armed?'Выключить автозапуск':'Включить автозапуск','armGenerator',{'data-on':String(!gen.armed)}))+
    row('Топливо',number(generatorTerms.fuelPrice)+' $ / л',
      '<input type="number" step="0.1" min="0.1" max="'+escape(Math.max(0,generatorTerms.tankLiters-gen.fuelLiters))+
      '" value="1" aria-label="Литры топлива" data-power-fuel>'+
      button('Заправить','refuelGenerator',{disabled:gen.fuelLiters>=generatorTerms.tankLiters}))+'</div>':
    '<p>Запуск через '+number(generatorTerms.startHours)+' ч. Мощность '+kw(generatorTerms.maxKw)+', в цене '+generatorTerms.includedLiters+' л топлива.</p>'+
    button('Установить генератор · '+generatorTerms.price+' $','installGenerator',{class:'primary',disabled:cash<generatorTerms.price});
  const summary=plan?line('Источник сейчас',stateWords[plan.source]??'Без питания')+
    line('Нагрузка / доступно',kw(plan.totalKw)+' / '+kw(plan.capacityKw))+
    line('ИБП',kwh(plan.upsKWh)+' / '+kwh(plan.upsCapacityKWh))+
    (plan.rechargeKw>0?line('Заряд ИБП',kw(plan.rechargeKw)):''):'';
  const warning=forecast?line('В ближайшем сбое',
    number(forecast.eligibleTaskIds.length,0)+' из '+number(forecast.assignments.length,0)+' задач с питанием'):'';
  return '<h2>Питание A/B</h2><p>Ограничения тепла и сети по контурам зала считаются отдельно.</p>'+
    summary+warning+'<h3>Ограничения</h3><div class="table">'+limits+'</div>'+
    '<h3>Вводы стоек</h3>'+(wiring?'<div class="table">'+wiring+'</div>':'<p>Поставь стойку, чтобы назначить ввод.</p>')+
    '<h3>Резервный генератор</h3>'+generator+
    '<h3>Приоритеты задач</h3><p>Большее число ставит задачу выше. Ноль оставляет приоритет её категории.</p>'+
    (controls?'<div class="table">'+controls+'</div>':'<p>Нет активных нагрузок.</p>');
}
