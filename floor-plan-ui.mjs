import {layoutRole} from './floor-plan.mjs';

const roles={rack:'Стойки',engineering:'Инженерия',aisle:'Проход'};
const vents={supply:'Подача',return:'Возврат'};
const code={rack:'СТ',engineering:'ИН',aisle:'ПР',supply:'П',return:'В'};
const num=(n,d=0)=>Number.isFinite(n)?new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(n):'—';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const action=(text,cmd,key='',disabled=false,extra='')=>'<button data-action="'+cmd+'"'+
  (key!==''?' data-key="'+esc(key)+'"':'')+(disabled?' disabled':'')+extra+'>'+text+'</button>';
const typeFor=value=>roles[value]??vents[value]??'Без назначения';

export function floorPlanPanel({layout,live,units,target,draft,preview}){
  const cols=layout.columns, rows=layout.slots.length/cols;
  const roleAt=slot=>live.roles?.[slot]??layoutRole(layout,slot);
  const tiles=layout.slots.map((_,slot)=>{
    const role=roleAt(slot);
    const label='Площадка '+(slot+1)+': '+typeFor(role)+(units.some(u=>u.slot===slot)?', занята':'');
    const selected=target?.type==='role'&&target.slot===slot;
    return action('<b>'+String(slot+1).padStart(2,'0')+'</b><small>'+esc(code[role]??'·')+'</small>',
      'planSlot',slot,false,' class="plan-node '+esc(role??'')+'" aria-label="'+esc(label)+'" aria-pressed="'+selected+'"');
  });
  const ventsBetween=Array.from({length:Math.max(0,rows-1)*cols},(_,i)=>{
    const row=Math.floor(i/cols),col=i%cols,id=row+':'+col;
    const vent=live.vents?.[id];
    const selected=target?.type==='vent'&&target.row===row&&target.column===col;
    return action('<b>'+esc(code[vent]??'·')+'</b><small>'+String(row+1)+':'+String(col+1)+'</small>',
      'planVent',id,false,' class="plan-node '+esc(vent??'')+'" aria-label="Решётка '+(row+1)+':'+(col+1)+', '+esc(typeFor(vent))+'" aria-pressed="'+selected+'"');
  });
  const rackN=layout.slots.filter((_,slot)=>!['engineering','aisle'].includes(roleAt(slot))).length;
  const utilityN=layout.slots.filter((_,slot)=>!['rack','aisle'].includes(roleAt(slot))).length;
  const fixed=target?.type==='role'?layoutRole(layout,target.slot):'mixed';
  const choices=target?.type==='role'?Object.entries(roles).filter(([role])=>fixed==='mixed'||role===fixed||role==='aisle'):Object.entries(vents);
  const title=target?.type==='role'?'Площадка '+(target.slot+1):target?'Решётка '+(target.row+1)+':'+(target.column+1):'';
  const options=target?'<div class="focus-block"><h3>'+title+'</h3><div class="actions">'+
    [...choices,['clear','Снять назначение']].map(([key,label])=>action(label,'planChoice',key,false,
      ' aria-pressed="'+Boolean(draft&&draft.value===(key==='clear'?null:key))+'"')).join('')+'</div>':'';
  const changes=(preview?.changes??[]).filter(row=>Math.abs(row.delta??0)>=.05).slice(0,4);
  const contracts=preview?.affectedContracts??preview?.risk?.contracts??[];
  const rights=preview?.capacityDelta;
  let delta='';
  if(Number.isFinite(rights))delta='Площадки: '+(rights>0?'+':'')+num(rights)+'.';
  if(rights&&typeof rights==='object'){
    const a=rights.rack??rights.racks??0, b=rights.engineering??rights.utility??0;
    delta='Для стоек '+(a>0?'+':'')+num(a)+', для инженерии '+(b>0?'+':'')+num(b)+'.';
  }
  const estimate=draft&&preview?'<div class="notice'+(preview.error?'':' ok')+'">'+
    (preview.error?esc(preview.error):'Стоимость '+num(preview.price)+' $ · '+esc(delta||'число площадок не меняется')+
      '<br>'+(preview.walkThrough?.preserved===false?'Доступ к стойкам нарушен.':'Доступ к стойкам сохранён.')+' '+(contracts.length?
        'Действующие договоры рядом: '+esc(contracts.map(value=>typeof value==='string'?value:value.name??value.id).join(', '))+'.':
        'В проверке не обнаружено затронутых резерваций.')+
      (preview.warmedContracts?.length?'<br>У действующего клиента ожидается повышение температуры.':'')+
      (preview.activateAirflow&&preview.before?.enabled===false?'<br>Установка решётки включит расчёт воздуха по планировке.':'')+
      (changes.length?'<br>Прогноз забора: '+changes.map(row=>'стойка '+String((row.slot??-1)+1)+' · '+(row.delta>0?'+':'')+
        num(row.delta,1)+' °C').join('; '):'')+
      (preview.warning?'<br>'+esc(preview.warning):''))+'</div>'+action('Применить','planApply','',Boolean(preview.error),' class="primary"'):'',
    goBack='<div class="actions">'+action('К стройке','switch','build')+'</div>';
  return goBack+'<h2>План площадки</h2><p>'+esc(layout.name)+' · '+rackN+' площадок подходят для стоек, '+utilityN+
    ' для инженерии. '+(layout.constraints?'Ряды имеют фиксированное назначение.':'Площадка без назначения подходит для обоих типов.')+'</p>'+
    '<h3>Назначение площадок</h3><div class="floor-plan-grid" style="--plan-columns:'+cols+'">'+tiles.join('')+'</div>'+
    '<h3>Решётки между рядами</h3><p>Подача и возврат влияют на температуру возле стоек при работающем охлаждении.</p>'+
    '<div class="floor-plan-grid" style="--plan-columns:'+cols+'">'+ventsBetween.join('')+'</div>'+
    (target?options+estimate+'</div>':'<p>Выбери площадку или решётку для предпросмотра, пока ничего не меняется.</p>');
}
