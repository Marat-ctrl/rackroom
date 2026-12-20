import {usedGpuPrice,fanPrice,testHours,deliveryHours} from './used-gpu.mjs';

const labels={
  ordered:'В пути',delivered:'На столе',open:'Распакована',installed:'В ПК',
  testing:'Под нагрузкой',diagnosed:'Найден дефект',repaired:'Отремонтирована',limited:'С лимитом мощности',returned:'Возвращена',cancelled:'Заказ отменён'
};
const steps=[
  ['Покупка','ordered'],['Доставка','delivered'],['Установка','installed'],['Тест','diagnosed'],['Решение','repaired']
];
const rank={ordered:0,delivered:1,open:1,installed:2,testing:3,diagnosed:3,repaired:4,limited:4,returned:4,cancelled:4};
const button=(text,action,style='')=>'<button type="button" class="'+style+'" data-action="usedGpu'+action+'">'+text+'</button>';
const amount=n=>n+' $';
const hours=n=>Math.max(0,n).toFixed(1).replace('.',',')+' ч';

export function usedGpuPanel(g){
  const card=g.usedGpu, phase=card?.phase, powered=g.systems[0]?.power;
  const rig=g.rigs.find(r=>r.id===card?.rigId);
  let progress='';
  let content='';
  if(!phase){
    content='<p>На барахолке есть карта на 8 ГБ за '+amount(usedGpuPrice)+'. Курьер привезёт её через '+deliveryHours+
      ' игровых часа. После теста можно вернуть полную цену покупки.</p>'+
      button('Заказать б/у карту · '+amount(usedGpuPrice),'Order','primary');
  }else if(phase==='ordered'){
    content='<p>Курьер оставит коробку на столе. Осталось <b>'+hours(card.due-g.hour)+'</b>.</p>'+
      '<p class="used-gpu-hint">Доставка идёт только пока не стоит пауза.</p>';
  }else if(phase==='delivered'){
    content='<p>Коробка на столе. Внутри карта и кабель питания.</p>'+button('Распаковать','Open','primary');
  }else if(phase==='open'){
    content='<p>Корпус подходит. Карта готова к установке в домашний ПК.</p>'+button('Установить карту','Install','primary');
  }else if(phase==='installed'){
    content='<p>Проверь карту под нагрузкой за 45 игровых минут. Тест расходует электричество, но не майнит.</p>'+
      button('Запустить тест','Test','primary');
  }else if(phase==='testing'){
    content='<p>'+(!powered?'Тест на паузе: нет питания. Он продолжится, когда вернётся свет.':
      'ПК под нагрузкой. До результата: <b>'+Math.ceil(60*(testHours-card.progress))+' игровых мин.</b>')+'</p>'+
      '<progress aria-label="Тест видеокарты" max="'+testHours+'" value="'+card.progress+'"></progress>'+
      (rig?'<p class="used-gpu-hint">Датчик: '+rig.temp.toFixed(0)+' °C</p>':'');
  }else if(phase==='diagnosed'){
    content='<p><b>Вентилятор дребезжит на высоких оборотах.</b> Артефактов и ошибок памяти в тесте нет.</p>'+
      '<div class="used-gpu-decisions"><div>'+button('Заменить · '+amount(fanPrice),'Repair','primary')+'<small>Тихий вентилятор, полная скорость.</small></div>'+
      '<div>'+button('Ограничить мощность','Limit')+'<small>Бесплатно: −32% потребления ПК в работе, −30% производительности GPU.</small></div>'+
      '<div>'+button('Вернуть · '+amount(usedGpuPrice),'Return')+'<small>Снимаешь карту, магазин возвращает цену. Электричество уже оплачено.</small></div></div>';
  }else if(phase==='returned'||phase==='cancelled'){
    content='<p>Магазин вернул '+amount(usedGpuPrice)+'. Домашний ПК снова без видеокарты.</p>';
  }else{
    content='<p>'+ (phase==='limited'?'Лимит включён. Карта потребляет меньше и работает медленнее.':
       'Новый вентилятор установлен. Карта снова держит полную нагрузку.')+'</p>'+
      (rig?.room===g.room?button(rig.mode==='mine'?'Остановить майнинг':'Начать майнинг','Mine','primary'):'');
  }
  if(['ordered','delivered','open'].includes(phase))content+='<div class="actions">'+button('Отменить заказ','Cancel')+'</div>';
  if(phase&&phase!=='cancelled')progress='<ol class="used-gpu-steps" aria-label="Этапы заказа">'+steps.map(([text,key],i)=>
    '<li data-step="'+(i<rank[phase]?'done':i===rank[phase]?'current':'next')+'"><span>'+(i<rank[phase]?'✓':i+1)+'</span>'+text+'</li>').join('')+'</ol>';
  return '<section class="focus-block used-gpu"><div class="section-head"><div><h3>Карта с барахолки</h3>'+
    '<p>Проверка железа дома</p></div>'+(phase?'<span class="tag">'+labels[phase]+'</span>':'')+'</div>'+
    progress+content+'</section>';
}
