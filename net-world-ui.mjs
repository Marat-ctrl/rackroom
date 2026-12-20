import {siteImage} from './art-image.mjs';
import {recentOrders} from './net-shops-ui.mjs';
import {partsList} from './parts-catalog.mjs';
import {casinoStatus,worldStories} from './net-world.mjs';

const escape=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const money=cents=>(cents/100).toLocaleString('ru-RU',{maximumFractionDigits:2})+' $';
const dayHour=at=>'День '+(Math.floor(at/24)+1)+' · '+String(Math.floor(at)%24).padStart(2,'0')+':'+String(Math.floor(at%1*60+1e-8)).padStart(2,'0');
const link=(page,title)=>'<button type="button" class="net-push" data-net-page="'+escape(page)+'">'+escape(title)+'</button>';
const hidden=(name,value)=>'<input type="hidden" name="'+name+'" value="'+escape(value)+'">';
const card=(title,body,page,cta,illustrate=false)=>'<article class="net-card">'+
  (illustrate?'<div class="net-card-illustration">'+siteImage(page)+'</div>':'')+'<h3>'+escape(title)+'</h3><p>'+escape(body)+'</p>'+link(page,cta)+'</article>';
const heading=(title,body)=>'<header class="net-heading"><h2>'+title+'</h2><p class="net-muted">'+body+'</p></header>';

function start(g){
  const unread=(g.net?.world?.inbox??[]).filter(row=>!row.read).length;
  const orders=recentOrders(g);
  return heading('Стартовая','Оборудование, счета и доставка.')+
    '<div class="net-launchpad"><section class="net-card"><h3>Найти комплектующие</h3><p class="net-muted">'+partsList.length+' позиций: от домашних ПК до серверных стоек.</p>'+
    '<form class="net-form" data-net-action="worldSearch"><label>Запрос <input type="search" name="query" maxlength="70" placeholder="Например, DDR5 ECC или NVMe"></label>'+
    '<label>Магазин <select name="store"><option value="retail">Розница</option><option value="used">Барахолка</option><option value="wholesale">Опт</option></select></label>'+
    '<button type="submit" class="net-primary">Найти</button></form></section><section class="net-card"><h3>Последние заказы</h3>'+
    (orders.length?'<ul class="net-recent-orders">'+orders.map(row=>'<li><strong>'+escape(row.title)+'</strong><span>'+
      escape(row.store??'')+' · '+escape(row.status)+(row.delivery?' · '+escape(row.delivery):'')+'</span></li>').join('')+'</ul>':
      '<p class="net-muted">Оформленные заказы появятся здесь.</p>')+link('delivery','Заказы и корзина')+'</section></div>'+
    '<div class="net-start-guides">'+
    card('Провайдеры','Подключение и тарифы для текущей площадки.','providers','Выбрать тариф',true)+
    card('Справочник Rackroom','Короткие гайды от первой карты до продажи доступа к ИИ.','wiki','Открыть справочник',true)+'</div>'+
    '<div class="net-grid">'+
    card('Контакт','Новое железо поштучно. Курьер привезёт за 2 игровых часа.','retail','Открыть розницу',true)+
    card('Второй слот','Б/у детали. Состояние и срок возврата видны до заказа.','used','Открыть барахолку',true)+
    card('Магистраль','Партии для зала. Поставка двумя отправлениями.','wholesale','Открыть опт',true)+
    card('Банки','Счета, резерв, выписка и оплата электричества.','bank','Открыть счета',true)+
    card('Стенд','Игровые тесты GPU, памяти, дисков и API.','bench','Проверить сборку',true)+
    card('Почта',unread?'Новые письма: '+unread+'.':'Уведомления о заказах и счетах.','inbox','Проверить почту',true)+
    card('Железо сегодня','Сравнение одной видеокарты в трёх магазинах.','news','Читать ленту',true)+
    (g.net?.world?.casino.hidden?'':card('Игровой зал','Необязательная настольная игра на внутриигровые деньги.','casino','Открыть игровой зал',true))+
    '</div>';
}

function inbox(g){
  const rows=g.net?.world?.inbox??[];
  return heading('Почта','Письма появляются после событий в игре.')+
    (rows.length?'<div class="net-list">'+rows.map(row=>
      '<article class="net-card net-message" data-unread="'+String(!row.read)+'"><div class="net-row"><h3>'+
      (row.read?'':'<span class="net-pill">Новое</span> ')+escape(row.title)+'</h3><span class="net-muted">'+dayHour(row.hour)+'</span></div><p>'+
      escape(row.body)+'</p><div class="net-row">'+'<button type="button" class="net-push" data-net-page="'+escape(row.page)+'" data-net-read="'+escape(row.id)+'">'+escape(row.cta)+'</button>'+(row.read?'':'<button type="button" data-net-action="worldRead" data-id="'+escape(row.id)+'">Отметить прочитанным</button>')+
      '</div></article>').join('')+'</div>':'<p class="net-card net-muted">Новых событий пока нет.</p>');
}

function funds(label,action,key,max){
  return '<form class="net-form" data-net-action="'+action+'">'+hidden('key',key)+
    '<label>Сумма, $ <input name="amount" type="number" inputmode="decimal" min="0.01" max="'+max.toFixed(2)+'" step="0.01" required></label>'+
    '<button'+(max<.01?' disabled':'')+'>'+label+'</button></form>';
}

function tableCard(side,title,revealed=false){
  return '<svg class="net-table-card net-table-'+side+(revealed?' is-revealed':'')+'" viewBox="0 0 84 112" aria-hidden="true">'+
    '<rect x="3" y="3" width="78" height="106" rx="8" fill="#f3f0e9" stroke="#cbc4b7"/>'+
    '<rect x="10" y="10" width="64" height="92" rx="5" fill="currentColor"/>'+
    '<path d="M42 25 64 56 42 87 20 56ZM20 26l44 60M64 26 20 86" fill="none" stroke="#fff" stroke-opacity=".43"/>'+
    '<circle cx="42" cy="56" r="13" fill="#f3f0e9"/><text x="42" y="60" text-anchor="middle" fill="#222" font-size="12">'+title+'</text></svg>';
}
function casino(g){
  const c=casinoStatus(g);
  const title=heading('Игровой зал','Все суммы относятся только к сохранению Rackroom.');
  const toggle='<button type="button" data-net-action="worldCasinoHidden" data-hidden="'+String(!c.hidden)+'">'+(c.hidden?'Показать сайт':'Скрыть сайт')+'</button>';
  const payout=funds('Вернуть на счёт','worldCasinoWithdraw',c.key,c.balance/100);
  if(c.hidden)return title+'<div class="net-card"><p>Сайт скрыт на стартовой странице. Остаток: '+money(c.balance)+'.</p>'+payout+toggle+'</div>';
  const color={red:'Красный',blue:'Синий'};
  const latest=c.rounds[0], delta=latest?latest.payout-latest.stake:0;
  const table='<div class="net-casino-table"><div class="net-casino-hand">'+tableCard('red','К',latest?.result==='red')+
    tableCard('blue','С',latest?.result==='blue')+'<svg class="net-table-chip" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" fill="#d9c196" stroke="#85734f" stroke-width="2"/><circle cx="22" cy="22" r="14" fill="none" stroke="#4d473c" stroke-width="2" stroke-dasharray="3 4"/><text x="22" y="26" text-anchor="middle" fill="#32291c" font-size="12">$</text></svg></div>'+
    '<p role="status">'+(latest?'Выпал '+color[latest.result].toLowerCase()+' · '+(delta>0?'+':'')+money(delta):'Результата пока нет')+'</p></div>';
  return title+'<div class="net-grid net-casino-grid"><article class="net-card"><h3>Баланс '+money(c.balance)+'</h3><p>Пополнение до 20 $ за игровой день. Доступно '+money(Math.round(c.depositLeft*100))+'. Резерв и кредит недоступны.</p>'+
    funds('Перевести в зал','worldCasinoDeposit',c.key,c.depositLeft)+payout+toggle+'</article>'+
    '<article class="net-card"><h3>Красный или синий</h3>'+table+'<p>Шанс угадать цвет 50%. Выплата при совпадении: 1,98 ставки, включая саму ставку. Средний возврат при повторных ставках — 99% до округления. Ставка 1–5 $, оборот до 20 $ в игровой день.</p>'+
    '<form class="net-form" data-net-action="worldCasinoPlay">'+hidden('key',c.key)+
    '<label>Цвет <select name="guess"><option value="red">Красный</option><option value="blue">Синий</option></select></label>'+
    '<label>Ставка, $ <input name="amount" type="number" inputmode="decimal" min="1" max="'+c.stakeLeft.toFixed(2)+'" step="0.01" required></label>'+
    '<button'+(c.stakeLeft<1?' disabled':'')+'>Сыграть раунд</button></form><p>Итог ставок: '+(c.net>0?'+':'')+money(c.net)+'.</p></article></div>'+
    (c.rounds.length?'<article class="net-card"><h3>Последние раунды</h3><div class="net-scroll"><table class="net-table"><thead><tr><th>Твой цвет</th><th>Выпал</th><th>Ставка</th><th>Итог</th></tr></thead><tbody>'+
    c.rounds.map(row=>'<tr><td>'+color[row.guess]+'</td><td>'+color[row.result]+'</td><td>'+money(row.stake)+'</td><td>'+(row.payout>0?'+':'')+money(row.payout-row.stake)+'</td></tr>').join('')+
    '</tbody></table></div></article>':'');
}

export function worldPage(g,page){
  switch(page){
    case 'inbox':return inbox(g);
    case 'news':return heading('Железо сегодня','Когда платить за скорость, а когда можно подождать.')+
      '<div class="net-grid">'+worldStories(g).map(row=>card(row.title,row.body,row.page,row.cta)).join('')+'</div>';
    case 'casino':return casino(g);
    default:return start(g);
  }
}
