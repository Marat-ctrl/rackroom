import {tables,resultLabel} from './casino-games.mjs';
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
    (g.net?.world?.casino.hidden?'':card('Игровой зал','Девять игр, общий кошелёк и история раундов.','casino','Открыть игровой зал',true))+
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
function casino(g,selected){
  const c=casinoStatus(g);
  const title=heading('Игровой зал','Все суммы относятся только к сохранению Rackroom.');
  const toggle='<button type="button" data-net-action="worldCasinoHidden" data-hidden="'+String(!c.hidden)+'">'+(c.hidden?'Показать сайт':'Скрыть сайт')+'</button>';
  const payout=funds('Вернуть на счёт','worldCasinoWithdraw',c.key,c.balance/100);
  if(c.hidden)return title+'<div class="net-card"><p>Сайт скрыт на стартовой странице. Остаток: '+money(c.balance)+'.</p>'+payout+toggle+'</div>';
  const id=Object.hasOwn(tables,selected)?selected:'color',game=tables[id];
  const latest=c.rounds.find(r=>(r.game??'color')===id);
  const delta=latest?latest.payout-latest.stake:0;
  const tabs=Object.entries(tables).map(([key,t],i)=>
    '<button type="button" data-table="'+key+'" aria-pressed="'+(key===id)+'" style="--hue:'+([346,37,158,279,195,22,244,175,310][i])+'"><b>'+t.icon+'</b>'+t.name+'</button>').join('');
  const display=id==='color'?'<div class="net-casino-hand">'+tableCard('red','К',latest?.result==='red')+
    tableCard('blue','С',latest?.result==='blue')+'</div>':
    '<strong class="table-outcome">'+(latest?resultLabel(id,latest.result):game.icon)+'</strong>';
  const last=latest?((id==='color'?resultLabel(id,latest.result):game.options[latest.guess])+' · '+(delta>0?'+':'')+money(delta)):'Здесь появится результат';
  const options=Object.entries(game.options).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('');
  return '<section class="club"><header><div><h2>Игровой зал</h2>Только игровые деньги Rackroom</div><strong>'+money(c.balance)+'</strong></header>'+
    '<nav aria-label="Выбор игры">'+tabs+'</nav><div class="club-body"><article class="net-card">'+
    '<div class="net-casino-table"><h3>'+game.name+'</h3>'+display+'<p role="status">'+last+'</p></div>'+
    '<p>'+game.rule+' Выплата включает ставку.</p>'+
    '<form class="net-form" data-net-action="worldCasinoPlay">'+hidden('key',c.key)+hidden('game',id)+
    '<label>Выбор<select name="guess">'+options+'</select></label>'+
    '<label>Ставка, $ <input name="amount" type="number" inputmode="decimal" min="1" max="'+c.stakeLeft.toFixed(2)+'" step="0.01" required></label>'+
    '<button class="net-push"'+(c.stakeLeft<1?' disabled':'')+'>Сыграть раунд</button></form>'+
    '<p>Ставка от 1 до 5 $. Общий лимит за игровой день 20 $. Итог всех игр '+money(c.net)+'.</p></article>'+
    '<aside class="net-card"><h3>Кошелёк зала</h3><p>Сегодня можно внести ещё '+money(Math.round(c.depositLeft*100))+'. Резерв и кредит недоступны.</p>'+
    funds('Перевести в зал','worldCasinoDeposit',c.key,c.depositLeft)+payout+'<p>Баланс до 50 $ с учётом возможного выигрыша.</p>'+toggle+'</aside></div>'+
    (c.rounds.length?'<article class="net-card"><h3>Последние раунды</h3><div class="net-scroll"><table class="net-table"><thead><tr><th>Игра</th><th>Выбор</th><th>Результат</th><th>Ставка</th><th>Итог</th></tr></thead><tbody>'+
    c.rounds.map(row=>{
      const key=row.game??'color',t=tables[key];
      return '<tr><td>'+t.name+'</td><td>'+t.options[row.guess]+'</td><td>'+resultLabel(key,row.result)+'</td><td>'+money(row.stake)+'</td><td>'+money(row.payout-row.stake)+'</td></tr>';
    }).join('')+'</tbody></table></div></article>':'')+'</section>';
}
export function worldPage(g,page,selected){
  switch(page){
    case 'inbox':return inbox(g);
    case 'news':return heading('Железо сегодня','Когда платить за скорость, а когда можно подождать.')+
      '<div class="net-grid">'+worldStories(g).map(row=>card(row.title,row.body,row.page,row.cta)).join('')+'</div>';
    case 'casino':return casino(g,selected);
    default:return start(g);
  }
}
