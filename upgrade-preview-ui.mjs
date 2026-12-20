import {previewUpgrade,upgradeSlots,upgradeWorkloads} from './upgrade-preview.mjs';
import {partsById} from './parts-catalog.mjs';
import {partImage} from './art-image.mjs';
import {stores} from './net-shops.mjs';

const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=x=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(x);
const option=(id,title,selected)=>'<option value="'+escape(id)+'"'+(String(id)===String(selected)?' selected':'')+'>'+escape(title)+'</option>';
const link=(page,title)=>'<button type="button" class="net-push" data-net-page="'+page+'">'+title+'</button>';
const hidden=(key,val)=>'<input type="hidden" name="'+key+'" value="'+escape(val)+'">';
const heading='<header class="net-service-head"><div class="net-muted">Прогноз до покупки</div><h2>Что изменится у меня?</h2>'+
  '<p>Сравни конфигурации на одной задаче. Деталь не покупается, сборка не меняется.</p></header>';
function titleForNetwork(g,room){
  const sys=g.systems[room];
  if(sys?.site==='bedroom')return 'домашняя комната';
  if(Array.isArray(sys?.units))return 'машинный зал '+g.systems.slice(0,room+1).filter(s=>Array.isArray(s.units)).length;
  return 'гараж';
}
function comparison(report){
  const {before,after,workload}=report;
  const delta=after.value-before.value;
  const r=(label,a,b)=>'<tr><th scope="row">'+label+'</th><td>'+escape(a)+'</td><td>'+escape(b)+'</td></tr>';
  const changed=delta>.005?'Прирост: +'+number(delta)+' '+after.unit:
    delta<-.005?'Снижение: '+number(delta)+' '+after.unit:'Результат не изменится.';
  const reasons=workload==='api'?'Локальная мощность оценивается по характеристикам сборки. Для сценария пикового API лимит канала принят как 120 запросов/ч на Гбит/с до поправки на свободную сеть.':
    workload==='cached'?'Данные считаются уже загруженными в память: скорость накопителя в этом прогнозе не участвует.':
    workload==='storage'?'Передача оценивается по меньшему из двух потолков: чтение массива и свободный канал с сетевыми накладными расходами.':'Оценка относится к выбранному профилю, при обычной работе и без перегрева.';
  const approx=x=>number(x.value)+' '+x.unit;
  const effective=x=>number(x.gbps)+' Гбит/с';
  const power=x=>number(x.spec.headroomW)+' Вт';
  const local=x=>number(x.local)+' '+x.unit;
  const storage=x=>number(x.spec.usableStorageGb)+' ГБ';
  return '<section class="net-card upgrade-report"><div class="net-row"><h3>Было → станет</h3><span class="net-pill">Оценка, не измерение</span></div>'+
    '<p class="upgrade-change">'+escape(changed)+'</p><div class="net-scroll"><table class="net-table"><thead><tr><th>Показатель</th><th>Было</th><th>Станет</th></tr></thead><tbody>'+
    r('Оценка нагрузки',approx(before),approx(after))+
    (workload==='api'||workload==='storage'?r('Без ограничения внешним каналом',local(before),local(after))+r('Свободная сеть для сборки',effective(before),effective(after)):'')+
    r('Узкое место',before.limit,after.limit)+r('Запас блока питания',power(before),power(after))+
    (workload==='storage'?r('Полезная ёмкость',storage(before),storage(after)):'')+
    '</tbody></table></div><p class="net-muted">'+escape(reasons)+' Для замера используй «Стенд».</p>'+link('bench','Открыть стенд')+'</section>';
}
export function upgradePreviewPage(g,{partId,store='retail',buildId,workload='api',slot=0}={}){
  const market=Object.hasOwn(stores,store)?store:'retail';
  const part=typeof partId==='string'?partsById[partId]:null;
  if(!part)return heading+'<section class="net-card"><p>Открой магазин и нажми «Что изменится у меня?» на карточке детали.</p>'+link(market,'В магазин')+'</section>';
  const builds=g.workshop?.builds??[];
  const validBuild=builds.find(b=>b.id===Number(buildId))??builds[0];
  const type=Object.hasOwn(upgradeWorkloads,workload)?workload:'api';
  const slots=upgradeSlots(g,validBuild?.id,part.id);
  const position=slots.find(item=>item.id===Number(slot))?.id??0;
  const report=previewUpgrade(g,{partId:part.id,store:market,buildId:validBuild?.id,workload:type,slot:position});
  const price=report.cost===null?'': number(report.cost)+' $'+(report.minQty>1?' за '+report.minQty+' шт. (минимальная партия; сравнивается одна)':'');
  if(!validBuild)return heading+'<section class="net-card"><h3>'+escape(part.name)+'</h3><p>'+
    'У тебя пока нет модульной сборки. Создай её через «Железо → Каталог и сборка», затем вернись к детали.</p>'+link(market,'К товару')+'</section>';
  return heading+'<section class="net-card upgrade-part">'+partImage(part)+'<div><h3>'+escape(part.name)+'</h3>'+
    '<p>'+escape(stores[market].title)+' · '+escape(price)+'</p>'+
    (report.available?'':'<p class="net-muted">На текущем этапе товар закрыт.</p>')+
    '</div></section><form class="net-card net-form upgrade-form" data-net-action="upgradeCompare">'+
    hidden('partId',part.id)+hidden('store',market)+
    '<label>Твоя сборка<select name="buildId">'+builds.map(b=>option(b.id,b.name,validBuild.id)).join('')+'</select></label>'+
    '<label>Нагрузка<select name="workload">'+Object.entries(upgradeWorkloads).map(([id,label])=>option(id,label,type)).join('')+'</select></label>'+
    '<label>Замена или добавление<select name="slot">'+slots.map(item=>option(item.id,item.label,position)).join('')+'</select></label>'+
    '<button type="submit" class="net-primary">Сравнить</button></form>'+
    (report.network?'<p class="net-muted">Сеть для прогноза: '+escape(titleForNetwork(g,report.network.room))+
      (report.network.installed?' · место установки':' · текущая площадка, сборка пока на складе')+'.</p>':'')+
    (report.error?'<section class="net-card"><h3>Сборка не подходит</h3><p>'+escape(report.error)+'</p>'+
      (report.before?'<p class="net-muted">Текущий запас блока питания: '+number(report.before.spec.headroomW)+' Вт.</p>':'')+'</section>':comparison(report))+
    '<p>'+link(market,'К товару')+'</p>';
}
