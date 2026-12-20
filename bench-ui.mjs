import {liveRoomStatus,rigSpec} from './sim.mjs';
import {maintenanceLocked} from './maintenance.mjs';
import {usedGpuLocks} from './used-gpu.mjs';

const profiles={
  gpu:['GPU','Частота работы, температура и снижение мощности от нагрева.'],
  cpu:['CPU и память','Пропускная способность и запас RAM. Нужна сборка с комплектующими.'],
  disk:['Накопитель','Чтение, запись и задержка сборки. Том клиента не изменяется.'],
  api:['API','Предел GPU и сети, очередь, p95 задержки и доля ошибок.']
};
const labels={
  idle:'Свободна',mine:'Майнинг',rent:'Занята клиентом',train:'Обучает модель',serve:'Обслуживает запросы',
  power:'Нет питания',network:'Нет сети',heat:'Перегрев',cooling:'Охлаждение',
  cancelled:'Прерван',done:'Завершён',finished:'Завершён'
};
const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=n=>typeof n==='number'&&Number.isFinite(n);
const fmt=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const n=(x,unit='')=>clean(x)?fmt.format(x)+(unit?' '+unit:''):'—';
const pct=x=>n(x*100,'%');
const dayHour=at=>'День '+(Math.floor(at/24)+1)+' · '+String(Math.floor(at)%24).padStart(2,'0')+':'+
  String(Math.floor(at%1*60+1e-8)).padStart(2,'0');
const opt=(key,label,current,disabled=false)=>'<option value="'+escape(key)+'"'+(String(key)===String(current)?' selected':'')+
  (disabled?' disabled':'')+'>'+escape(label)+'</option>';
const action=(key,label,id)=>'<button type="button" data-net-action="'+key+'"'+
  (id==null?'':' data-id="'+escape(id)+'"')+'>'+label+'</button>';
const stat=(title,reading)=>'<div><dt>'+escape(title)+'</dt><dd>'+escape(reading)+'</dd></div>';
const pageTitle=key=>profiles[key]?.[0]??'Сборка';

function localStatus(g,run){
  if(g.systems?.[run.room]?.power===false)return 'Нет питания. Прогон продолжится после включения.';
  if(run.profile==='api'){
    const rig=g.rigs?.find(r=>r.id===Number(run.rigId));
    if(rig&&typeof g.systems?.[run.room]?.net==='number'){
      const zone=g.systems[run.room].units?.find(unit=>unit.id===rig.rack)?.zone??0;
      const link=liveRoomStatus(g,run.room).find(status=>status.zone===zone);
      if(link?.network===false||link?.netAvailable===0)return 'Нет сети. Запросы не обслуживаются.';
    }
  }
  return null;
}
function gearList(g,selected){
  const local=(g.rigs??[]).filter(r=>r.room===g.room);
  const name=rig=>{
    const cabinet=g.systems[rig.room]?.units?.find(unit=>unit.id===rig.rack);
    const slot=rig.rack&&cabinet?'стойка '+String(cabinet.slot+1).padStart(2,'0')+', U'+(rig.u+1):
      Number.isInteger(rig.slot)&&rig.slot>=0?'место '+String(rig.slot+1).padStart(2,'0'):'№ '+rig.id;
    return (rigSpec(g,rig)?.name??rig.kind)+' · '+slot;
  };
  return local.map(r=>{
    const busy=r.mode!=='idle'||usedGpuLocks(g,r.id)||maintenanceLocked(g,r.id);
    const description=busy?(labels[r.mode]&&r.mode!=='idle'?labels[r.mode]:'Идёт диагностика'):'Свободна';
    return opt(r.id,name(r)+' · '+description,selected,busy);
  }).join('');
}
function startForm(g,{selectedId,profile,length},active){
  const items=gearList(g,selectedId);
  const isFree=(g.rigs??[]).some(r=>r.room===g.room&&r.mode==='idle'&&!usedGpuLocks(g,r.id)&&!maintenanceLocked(g,r.id));
  const options=Object.entries(profiles).map(([key,[name]])=>opt(key,name,profile)).join('');
  return '<section class="net-card bench-start"><h3>Новый прогон</h3>'+
    '<form class="net-form bench-form" data-net-action="benchStart">'+
    '<label>Сборка<select name="rigId"'+(items?'':' disabled')+'>'+ (items||opt('','На площадке нет сборок',''))+'</select></label>'+
    '<label>Нагрузка<select name="profile">'+options+'</select></label>'+
    '<label>Длительность<select name="length">'+opt('short','Короткий · 45 мин',length)+opt('long','Длительный · 3 ч',length)+'</select></label>'+
    '<button type="submit" class="net-primary"'+(!isFree||active?' disabled':'')+'>Запустить тест</button></form>'+
    (!isFree?'<p class="net-muted">На площадке нет свободного оборудования.</p>':'')+
    '<dl class="bench-profiles">'+Object.values(profiles).map(([name,note])=>'<div><dt>'+name+'</dt><dd>'+note+'</dd></div>').join('')+'</dl></section>';
}
const performanceUnit={gpu:'ед./ч',cpu:'ГБ/с',disk:'МБ/с',api:'зап./ч'};
const completion=status=>status==='running'?'Идёт тест':labels[status]??'Завершён';
function samplesOf(run){
  return (run.samples??[]).filter(s=>s&&clean(s.t)).slice(-64);
}
function seriesGraph(points,key,label,unit,min=0){
  const valid=points.filter(p=>clean(p[key]));
  if(!valid.length)return '';
  const end=Math.max(.001,...points.map(p=>p.t));
  const top=Math.max(min+1,Math.ceil(Math.max(...valid.map(p=>p[key]))/5)*5);
  const x=t=>44+508*Math.max(0,Math.min(end,t))/end;
  const y=v=>109-88*Math.max(0,Math.min(1,(v-min)/(top-min)));
  const lines=valid.map(p=>x(p.t).toFixed(2)+','+y(p[key]).toFixed(2)).join(' ');
  const endpoint=valid.at(-1);
  const grid=[top,(top+min)/2,min].map(level=>'<line x1="44" x2="552" y1="'+y(level)+'" y2="'+y(level)+'"/>'+
    '<text x="36" y="'+(y(level)+4)+'" text-anchor="end">'+n(level)+'</text>').join('');
  return '<figure class="bench-chart bench-chart-'+key+'"><figcaption>'+label+' <small>'+escape(unit)+'</small></figcaption>'+
    '<svg viewBox="0 0 568 136" role="img" aria-label="'+escape(label)+' от начала прогона">'+
    '<g class="bench-chart-grid">'+grid+'</g>'+
    '<text x="44" y="130">0</text><text x="552" y="130" text-anchor="end">'+n(end*60,'мин')+'</text>'+
    (valid.length>1?'<polyline points="'+lines+'" fill="none" vector-effect="non-scaling-stroke"/>':'')+
    '<circle cx="'+x(endpoint.t).toFixed(2)+'" cy="'+y(endpoint[key]).toFixed(2)+'" r="3"/></svg></figure>';
}
function traces(run,samples){
  if(!samples.length)return '<p class="net-muted bench-empty">Нет замеров. Они появятся после первого шага симуляции.</p>';
  const labels={gpu:'Производительность GPU',cpu:'Пропускная способность памяти',disk:'Скорость чтения',api:'Обработано запросов'};
  return '<div class="bench-chart-grid-wrap">'+
    seriesGraph(samples,'value',labels[run.profile]??'Производительность',performanceUnit[run.profile]??'')+
    seriesGraph(samples,'temp','Температура','°C',15)+'</div>';
}
const peak=(arr,key)=>{
  const readings=arr.map(sample=>sample[key]).filter(clean);
  return readings.length?Math.max(...readings):null;
};
const last=(arr,key)=>arr.findLast(sample=>clean(sample[key]))?.[key]??null;
function readings(run,samples){
  const key=run.profile;
  const shown=stat('Пиковая температура',n(peak(samples,'temp'),'°C'))+
    stat('Пиковая мощность',n(peak(samples,'kw'),'кВт'))+stat('Электроэнергия',n(run.energy,'кВт·ч'))+
    stat('Стоимость прогона',n(run.cost,'$'));
  const axis=stat('Фактический результат',n(last(samples,'value'),performanceUnit[key]??''));
  const extra=key==='api'?stat('Предел GPU без сети',n(last(samples,'local'),'зап./ч'))+
    stat('Сетевой предел с тарифом',n(last(samples,'network'),'зап./ч'))+
    stat('Доступно по сети',n(last(samples,'net'),'Гбит/с'))+
    stat('p95 задержки (оценка)',n(last(samples,'latency'),'мс'))+stat('Очередь',n(last(samples,'queue'),'зап.'))+
    stat('Доля ошибок',last(samples,'errors')===null?'—':pct(last(samples,'errors'))):
    key==='disk'?stat('Чтение',n(last(samples,'read'),'МБ/с'))+stat('Запись',n(last(samples,'write'),'МБ/с'))+
      stat('Задержка',n(last(samples,'latency'),'мс'))+stat('Через сеть',n(last(samples,'network'),'МБ/с')):
    key==='cpu'?stat('Оперативная память',n(last(samples,'memory'),'ГБ'))+stat('Теоретический предел памяти',n(last(samples,'local'),'ГБ/с')):'';
  const throttled=peak(samples,'throttle');
  return '<dl class="bench-readings">'+axis+shown+extra+(throttled===null?'':stat('Троттлинг / потери скорости',pct(throttled)))+'</dl>';
}
function compareReport(run,history,current){
  const previous=history.find(old=>old.id<run.id&&old.rigId===run.rigId&&old.profile===run.profile&&old.length===run.length&&old.status!=='cancelled');
  if(!previous)return '';
  const older=samplesOf(previous), unit=performanceUnit[run.profile];
  return '<div class="bench-compare"><h4>Прошлый прогон и текущий</h4><dl>'+
    stat('Скорость',n(last(older,'value'),unit)+' → '+n(last(current,'value'),unit))+
    stat('Пиковая температура',n(peak(older,'temp'),'°C')+' → '+n(peak(current,'temp'),'°C'))+
    stat('Стоимость',n(previous.cost,'$')+' → '+n(run.cost,'$'))+'</dl></div>';
}
function reportCard(g,run,history){
  const samples=samplesOf(run);
  const running=run.status==='running', pause=running&&(run.reason||localStatus(g,run));
  const verdict=!running&&(run.reason??samples.findLast(s=>s.reason)?.reason);
  const progress=clean(run.total)&&run.total>0?Math.max(0,Math.min(1,(run.time??0)/run.total)):0;
  return '<section class="net-card bench-panel '+(running?'bench-active':'bench-report')+'" data-bench-id="'+escape(run.id)+'">'+
    '<div class="bench-title"><div><p class="net-muted">'+pageTitle(run.profile)+' · '+(run.length==='long'?'длительный':'короткий')+'</p>'+
    '<h3>'+escape(run.name??'Сборка')+'</h3></div><b class="bench-state" data-running="'+running+'">'+completion(run.status)+'</b></div>'+
    (running?'<div class="bench-progress"><progress value="'+progress+'" max="1" aria-label="Ход теста"></progress>'+
      '<span>'+pct(progress)+'</span></div>':'')+
    (pause?'<p class="bench-cause" role="status">'+escape(pause)+'</p>':verdict?
      '<p class="bench-cause"><b>Ограничение:</b> '+escape(verdict)+'</p>':'')+
    traces(run,samples)+readings(run,samples)+(!running?compareReport(run,history,samples):'')+
    '<div class="bench-actions">'+(running?action('benchCancel','Остановить тест',run.id):
      action('benchCooling','Открыть охлаждение',run.rigId)+action('benchParts','Показать подходящие детали',run.profile))+'</div></section>';
}
function reportList(history,selected){
  if(!history.length)return '';
  return '<section class="net-card bench-history"><h3>История прогонов</h3><div>'+
    history.slice(0,10).map(run=>'<button type="button" data-net-action="benchReport" data-id="'+escape(run.id)+'" aria-pressed="'+(run.id===selected)+'"><b>'+
    escape(run.name??'Сборка')+'</b><small>'+pageTitle(run.profile)+' · '+(clean(run.started)?dayHour(run.started):completion(run.status))+
    '</small></button>').join('')+'</div></section>';
}
export function benchPage(g,{selectedId,profile='gpu',length='short',reportId=null}={}){
  const active=g.bench?.active;
  const history=[...(g.bench?.history??[])].sort((a,b)=>b.id-a.id);
  const selected=history.find(run=>run.id===Number(reportId));
  const report=selected??active??history[0];
  return '<div class="bench-page"><header class="net-service-head"><div class="net-muted">Диагностика Rackroom</div>'+
    '<h2>Стенд</h2><p>Проверь сборку под игровой нагрузкой. Тест меняет расход электричества в игре, а не запускает бенчмарк на Mac.</p></header>'+
    (report?reportCard(g,report,history):'')+
    (selected&&active&&selected.id!==active.id?reportCard(g,active,history):'')+
    startForm(g,{selectedId,profile,length},active)+reportList(history,report?.id)+'</div>';
}
