import {networkProviders,providerStatus} from './internet-providers.mjs';
import {roomLoad} from './sim.mjs';

const n=(x,d=2)=>Number(x).toLocaleString('ru-RU',{maximumFractionDigits:d});
const cash=x=>n(x)+' $';
const dayHour=at=>'День '+(Math.floor(at/24)+1)+' · '+String(Math.floor(at)%24).padStart(2,'0')+':'+
  String(Math.floor(at%1*60+1e-8)).padStart(2,'0');
const bandwidth=x=>x<1?n(x*1000)+' Мбит/с':n(x)+' Гбит/с';
const button=(kind,label)=>'<button type="button" data-net-action="'+kind+'">'+label+'</button>';

export function providerPage(g){
  const sys=g.systems[g.room];
  const site=sys.site==='bedroom'?'Домашняя комната':sys.units?'Машинный зал '+g.systems.slice(0,g.room+1).filter(s=>s.units).length:'Гараж';
  const s=providerStatus(g);
  const localLimit=s.limit!==null&&roomLoad(g).net<s.limit-.0001;
  const line=s.active?(s.suspended?'Приостановлен. Следующие 24 часа не оплачены.':
    bandwidth(s.active.gbps)+' · '+cash(s.active.price)+' за 24 игровых ч. Следующее списание: '+dayHour(s.paysAt)+'.'):
    'Базовый игровой канал. Отдельной платы нет.';
  return '<header class="net-service-head"><div class="net-muted">'+site+'</div>'+
    '<h2>Провайдеры</h2><p>Скорость, очередь на подключение и счёт для этой площадки.</p></header>'+
    '<section class="net-card provider-status"><h3>'+(s.active?s.active.isp+' · '+s.active.name:'Базовый канал')+'</h3>'+
    '<p>'+line+'</p>'+
    (s.pending?'<p><b>Заявка:</b> '+s.pending.isp+' · '+s.pending.name+' · '+dayHour(s.activatesAt)+
      '. До подключения сохраняется текущий доступ.</p>'+button('providerCancel','Отменить заявку'):'')+
    (s.active?'<p class="net-muted">Доступно через местное оборудование: '+bandwidth(roomLoad(g).net)+'.'+
      (localLimit?' Чтобы получить полную скорость, нужен более сильный сетевой ввод.':'')+'</p>'+
      button('providerDisconnect','Вернуться к базовому каналу'):'')+'</section>'+
    '<div class="net-grid provider-plans">'+networkProviders.map(isp=>'<section class="net-card"><h3>'+isp.name+'</h3><p class="net-muted">'+isp.description+'</p>'+
      isp.plans.map(plan=>'<div class="net-order"><div><h4>'+plan.name+'</h4><small>'+bandwidth(plan.gbps)+' · подключение за '+plan.delay+
        ' ч</small><small>'+
        (plan.backup?'При сбое: до '+Math.round(plan.backup*100)+'% скорости':'Без резерва')+'</small></div><strong class="net-money">'+cash(plan.price)+' / 24 ч</strong>'+
        '<form class="net-form" data-net-action="providerOrder"><input type="hidden" name="plan" value="'+plan.id+'">'+
        '<button type="submit" class="net-primary"'+(s.pending||g.cash<plan.price||s.active?.id===plan.id&&!s.suspended?' disabled':'')+'>'+
        (s.active?.id===plan.id?s.suspended?'Подключить снова':'Активен':s.pending?.id===plan.id?'В очереди':'Подключить')+'</button></form></div>').join('')+
      '</section>').join('')+'</div>'+
    '<p class="net-muted">Оплата из кассы при запуске и затем раз в 24 игровых часа. Неоплаченный тариф отключается. '+
    'При внешней аварии базовый канал сохраняет до 25% мощности. У отдельных тарифов есть резервный маршрут. Внешняя линия не заменяет сетевой шкаф. Локальное обучение работает без интернета.</p>';
}
