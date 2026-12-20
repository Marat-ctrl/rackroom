const series=[
 ['Mira','VA',75,59,0x343d45,'#5775ae'],
 ['Forma','IPS',100,85,0xdcdcd5,'#b56046'],
 ['Kite','IPS',144,123,0x273339,'#00816d'],
 ['Vega','VA',165,145,0x57283a,'#cc5060'],
 ['Nori','IPS',180,189,0x7e9da6,'#367eae'],
 ['Arc','Fast IPS',240,265,0x282331,'#8057ad'],
 ['Slate','Mini LED',144,378,0x606871,'#405164'],
 ['Halo','OLED',240,528,0xefede6,'#a05497']
];
const formats=[
 [22,1920,1080,0],[24,1920,1080,21],[25,2560,1440,54],
 [27,2560,1440,81],[32,3840,2160,207],[34,3440,1440,235]
];
export const monitors=series.flatMap(([name,panel,hz,price,color,accent],i)=>
  formats.map(([size,px,py,extra])=>{
    const w=.0254*size*px/Math.hypot(px,py);
    return {id:name.toLowerCase()+'-'+size,name:name+' '+size,size,px,py,hz,panel,color,accent,
      w,h:w*py/px,price:price+extra,stand:i%3,trim:i<2?.021:.011};
  }));
const byId=new Map(monitors.map(m=>[m.id,m]));
export const displayFor=g=>byId.get(g?.monitors?.active);
export function validDisplays(state){
  if(state===undefined)return true;
  return Array.isArray(state?.owned)&&state.owned.length<=monitors.length&&
    new Set(state.owned).size===state.owned.length&&state.owned.every(id=>byId.has(id))&&
    (state.active==='stock'||state.owned.includes(state.active));
}
export function equipDisplay(g,id,purchase,charge){
  if(g.challenge||g.scenario||g.systems[0].site!=='bedroom')return 'Нужна домашняя комната в основной игре.';
  const model=byId.get(id),owned=g.monitors?.owned??[];
  if(!model&&id!=='stock')return 'Модель не найдена.';
  if(purchase){
    if(!model||owned.includes(id))return 'Монитор уже куплен.';
    if(g.cash<model.price)return 'Недостаточно денег в кассе.';
    charge(-model.price,'Монитор '+model.name);
  }else if(id!=='stock'&&!owned.includes(id))return 'Сначала купи монитор.';
  g.monitors={active:id,owned:purchase?[...owned,id]:owned};
  return null;
}
export function monitorShop(g,view){
  const owned=g.monitors?.owned??[],active=g.monitors?.active??'stock';
  const filters=[['size','Диагональ',m=>m.size+'″'],['px','Разрешение',m=>m.px+'×'+m.py],['hz','Частота',m=>m.hz+' Гц'],['panel','Матрица',m=>m.panel]];
  const selects=filters.map(([key,label,format])=>{
    const values=new Map(monitors.map(m=>[m[key],format(m)]));
    return '<label>'+label+'<select data-display-filter="'+key+'"><option value="">Все</option>'+
      [...values].map(([v,t])=>'<option value="'+v+'"'+(view[key]===String(v)?' selected':'')+'>'+t+'</option>').join('')+'</select></label>';
  }).join('');
  const list=monitors.filter(m=>filters.every(([key])=>!view[key]||String(m[key])===view[key])&&
   (!view.mine||owned.includes(m.id))&&(!view.budget||owned.includes(m.id)||g.cash>=m.price)).sort((a,b)=>a.price-b.price);
  const action=(type,id,label,disabled=false)=>'<button data-net-action="'+type+'" data-id="'+id+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
  return `<section class="display-shop"><header><h2>Мониторы</h2><b>Касса · ${Math.floor(g.cash).toLocaleString('ru-RU')} $</b></header>
    <p>Для домашнего ПК · покупка из кассы с установкой сразу. Влияет на размер и форму экрана. Разрешение и герцовка указаны для сравнения.</p>
    <div class="display-tools"><strong>На столе · ${displayFor(g)?.name??'Стандартный'}</strong>
    ${active!=='stock'?action('displayEquip','stock','Вернуть стандартный'):''}
    ${selects}</div>
    <div class="display-tools">${action('displayMine','',view.mine?'✓ Мои':'Мои')} ${action('displayBudget','',view.budget?'✓ По бюджету':'По бюджету')} ${action('displayReset','','Сбросить')}<small>${list.length} из ${monitors.length}</small></div>
    <div class="display-grid">${list.map(m=>{
      const have=owned.includes(m.id),using=m.id===active;
      return `<article style="--case:#${m.color.toString(16).padStart(6,'0')};--tone:${m.accent}">
        <div class="display-art base-${m.stand}"><i style="width:${m.w*208}px;aspect-ratio:${m.px}/${m.py}"></i></div>
        <strong>${m.name}″ · ${m.panel}</strong><p>${m.px}×${m.py} · ${m.hz} Гц</p>
        ${action(have?'displayEquip':'displayBuy',m.id,using?'Установлен':have?'Установить':'Купить · '+m.price+' $',using||(!have&&m.price>g.cash)||g.systems[0].site!=='bedroom')}</article>`;
    }).join('')||'<p>Нет подходящих моделей. Сбрось фильтры.</p>'}</div></section>`;
}
