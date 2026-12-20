import {achievementProgress} from './achievements.mjs';
const groups={start:'Первые шаги',site:'Площадка',business:'Контракты',models:'Свои модели',bench:'Стенд'};
const tabs={all:'Все',pending:'Не получены',earned:'Получены'};
const glyphs={
  start:'M4 13h16M8 13V9l4-4 4 4v4M10 19h4',site:'M5 5h14v14H5z M8 9h8m-8 3h8m-8 3h8',
  business:'M6 4h12v16H6z M9 9h6m-6 4 2 2 4-4',models:'M5 12h14M12 5v14M6 6l12 12M6 18 18 6',
  bench:'M4 18h16M5 15l4-5 3 2 4-7 3 7'
};
const mark=row=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+glyphs[row.group]+'"/></svg>';
const stamp=hour=>hour===null?'Ранее получено':'День '+(1+Math.floor(hour/24))+' · '+String(Math.floor(hour)%24).padStart(2,'0')+':'+String(Math.floor((hour%1)*60)).padStart(2,'0');
function card(row){
  return '<li class="achievement-card'+(row.earned?' is-earned':'')+'" data-achievement="'+row.id+'">'+
    '<span class="achievement-mark">'+mark(row)+'</span><div><h4>'+row.title+'</h4><p>'+row.detail+'</p>'+
    (row.goal>1?'<p class="achievement-count">Профили: <strong>'+row.progress+' / '+row.goal+'</strong></p>':'')+
    '<small class="achievement-status">'+(row.earned?'Получено · '+stamp(row.hour):'Не получено')+'</small></div></li>';
}
export function achievementsPanel(g,filter='all'){
  if(!Object.hasOwn(tabs,filter))filter='all';
  const p=achievementProgress(g);
  const shown=p.rows.filter(row=>filter==='all'||row.earned===(filter==='earned'));
  const sections=Object.entries(groups).map(([id,title])=>{
    const rows=shown.filter(row=>row.group===id);
    return rows.length?'<section class="achievement-group"><h3>'+title+'</h3><ul>'+rows.map(card).join('')+'</ul></section>':'';
  }).join('');
  return '<div class="achievements"><div class="section-head"><div><h2>Достижения</h2><p>Открываются за выполненные действия в основной игре.</p></div>'+
    '<span class="tag">'+p.earned+' / '+p.total+'</span></div>'+
    '<progress aria-label="Получено достижений" value="'+p.earned+'" max="'+p.total+'"></progress>'+
    '<div class="actions" aria-label="Фильтр достижений">'+Object.entries(tabs).map(([id,label])=>
      '<button data-action="achievementFilter" data-key="'+id+'" aria-pressed="'+(filter===id)+'">'+label+'</button>').join('')+'</div>'+
    (sections||'<p class="notice">'+(filter==='earned'?'Здесь появятся первые достижения.':'Все достижения уже получены.')+'</p>')+'</div>';
}
