import {icon,decorate} from './os-icons.mjs';
import {utilities} from './os-tools.mjs';
import {browserWindow} from './os-browser.mjs';
import {partsList} from './parts-catalog.mjs';
const apps=[
 ['control','Управление','⚙','железо майнинг бизнес зал стройка'],['notes','Заметки','≡','блокнот'],['calc','Калькулятор','±','расчёт'],
 ['google','Google','G','гугл'],['youtube','YouTube','▶','ютуб'],['search','Поиск','⌕','google гугл интернет'],['tube','RackTube','▶','youtube ютуб видео'],['home','Интернет','◎','браузер сайты'],
 ['retail','Магазин','▤','купить железо'],['delivery','Заказы','⬡','доставка'],['bank','Банк','▥','деньги кредит'],
 ['inbox','Почта','✉','письма'],['news','Новости','≋','лента'],['wiki','Справочник','?','инструкции'],
 ['bench','Стенд','↗','тест'],['upgrade','Прогноз','△','апгрейд'],['providers','Связь','◉','провайдеры']
];
const films=['От каталога до теста видеокарты','Прогулка по залу и диагностика'];
export function mountOS(dialog,game,navigate,part,manage){
 const root=document.createElement('section');
 root.className='rack-os';
 dialog.append(root);
 const dock=document.createElement('footer');
 dock.className='os-dock';
 dock.innerHTML='<button data-os="desktop">RackOS</button><button data-os="search">Поиск</button><button data-os="tube">RackTube</button><button data-os="resume">Браузер</button><time></time><button data-net-action="netClose" aria-label="Выйти из RackOS">⏻</button>';
 dialog.append(dock);
 const toolsLayer=document.createElement('div');
 toolsLayer.className='os-tools';
 dialog.append(toolsLayer);
 const tools=utilities(toolsLayer);
 const inspector=document.getElementById('inspector'),home=inspector.parentElement;
 dock.firstElementChild.insertAdjacentHTML('afterend','<button data-os="control">Управление</button><button data-os="notes">Заметки</button><button data-os="calc">±</button>');
 const web=browserWindow(dialog,root);
 dock.querySelector('time').insertAdjacentHTML('beforebegin','<button data-os="google">Google</button><button data-os="youtube">YouTube</button>');
 decorate(dock);decorate(inspector.querySelector('.tabs'));
 let query='',active='',clip=0;
 function tick(){
   if(active==='control'&&root.querySelector('.control-nav')){
     root.querySelector('.control-nav small').textContent=document.getElementById('site-name').textContent+' · '+Math.floor(game().cash).toLocaleString('ru-RU')+' $';
   }
   if(active==='desktop'){
     const g=game(),rigs=g.rigs.filter(r=>r.room===g.room);
     const stats=[document.getElementById('site-name').textContent,
       rigs.filter(r=>r.mode!=='idle'&&!r.tripped).length+' / '+rigs.length,
       g.last.power.toFixed(2)+' кВт',Math.floor(g.cash).toLocaleString('ru-RU')+' $'];
     root.querySelectorAll('.os-status b').forEach((el,i)=>el.textContent=stats[i]);
   }
   dock.querySelector('time').textContent=document.getElementById('game-clock').textContent;
 }
 function results(){
   const list=root.querySelector('.os-results'),q=query.trim().toLowerCase();
   list.replaceChildren();
   function row(label,key,id){
     const b=document.createElement('button');b.textContent=label;
     if(id)b.dataset.osPart=id;else b.dataset.os=key;
     list.append(b);
   }
   for(const [key,name,,tags] of apps)if((name+' '+tags).toLowerCase().includes(q))row(name,key);
   if(q){
     const found=partsList.filter(p=>(p.name+' '+p.category+' '+p.sku).toLowerCase().includes(q));
     if(found.length)list.insertAdjacentHTML('beforeend','<small>Детали · '+found.length+' · показано до 20</small>');
     for(const p of found.slice(0,20))row(p.name+' · '+p.category.toUpperCase(),'wiki',p.id);
   }
   if(!list.children.length)list.textContent='Совпадений нет. Попробуйте название детали или сайта.';
   root.querySelector('a').href='https://www.google.com/search?q='+encodeURIComponent(query);
 }
 function show(key,url){
   if(key==='notes'||key==='calc'){
     if(dialog.classList.contains('web-open'))show('desktop');
     tools.open(key);return;
   }
   if(root.contains(inspector))home.append(inspector);
   root.classList.toggle('os-control',key==='control');
   const online=key==='google'||key==='youtube';
   if(online&&!window.rackWeb){web.open(key,url);return}
   web.hide();
   dialog.querySelectorAll('.os-dock [data-os]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.os===key)));
   const local=online||key==='control'||['desktop','tube','search'].includes(key);
   active=local?key:'';
   dialog.classList.toggle('os-mode',local);
   root.replaceChildren();
   tick();
   if(key==='control'){
     root.innerHTML=`<aside class="control-nav"><strong>RackControl</strong><small></small>
       <button data-tab="shop">Оборудование и майнинг</button><button data-tab="coinDesk">Монеты и обмен</button>
       <button data-tab="workbench">Сборка ПК</button><button data-tab="system">Инженерия</button>
       <button data-tab="rent">Аренда</button><button data-tab="models">Модели ИИ</button><button data-tab="finance">Финансы</button>
       <div class="speeds"><button data-net-speed="0">Ⅱ</button><button data-net-speed="1">×1</button><button data-net-speed="2">×2</button><button data-net-speed="4">×4</button></div>
       <button data-net-action="netClose">К площадке →</button></aside>`;
     decorate(root);root.append(inspector);manage();return;
   }
   if(online){web.open(key,url);return}
   if(!local){if(key!=='resume')navigate(key);return;}
   if(key==='desktop'){
     const unread=game().net.world.inbox.filter(m=>!m.read).length;
     root.innerHTML='<div class="os-status"><small>RackMonitor</small><b></b>Активные устройства<b></b>Общая нагрузка<b></b>Касса<b></b><button data-os="bench">Открыть стенд →</button></div><div class="os-welcome"><strong>RackOS</strong><span>Рабочий стол</span></div><div class="os-grid">'+apps.map(([id,name],i)=>'<button data-os="'+id+'"><i style="--h:'+([207,354,174,262,34,152][i%6])+'">'+icon(id)+'</i>'+name+(id==='inbox'&&unread?' ('+unread+')':'')+'</button>').join('')+'</div>';
     tick();
   }else if(key==='search'){
     root.innerHTML='<div class="os-window"><h2>RackSearch</h2><input type="search" maxlength="80" placeholder="Сайт, модель или артикул" aria-label="Поиск по игре"><a target="_blank" rel="noopener noreferrer">Искать в Google ↗</a><div class="os-results"></div></div>';
     const input=root.querySelector('input');input.value=query;input.focus();
     input.oninput=()=>{query=input.value;results()};
     input.onkeydown=e=>{if(e.key==='Enter')root.querySelector('.os-results button')?.click()};
     results();
   }else{
     root.innerHTML='<div class="os-window"><h2>▶ RackTube</h2><video controls playsinline></video><h3>'+films[clip]+'</h3><small>Rackroom · Слайд-шоу без звука</small><div class="os-results">'+films.map((f,i)=>'<button data-clip="'+i+'" aria-pressed="'+(i===clip)+'">▶ '+f+'</button>').join('')+'</div><a href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer">Открыть YouTube ↗</a></div>';
     root.querySelector('video').src=document.getElementById('film-'+clip).content;
   }
 }
 dialog.addEventListener('click',e=>{
   const link=e.target.closest('a');
   if(link&&window.rackWeb){e.preventDefault();show(link.hostname.includes('youtube')?'youtube':'google',link.href);return}
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.os)show(b.dataset.os);
   if(b.dataset.osPart){show('resume');part(b.dataset.osPart)}
   if(b.dataset.clip!==undefined){clip=+b.dataset.clip;show('tube');root.querySelector('video').play().catch(()=>{});}
 });
 dialog.addEventListener('close',()=>{if(!dialog.open){web.reset();show('resume')}});
 return {show,tick,reset(){tools.clear();web.reset();query='';clip=0;show('resume')}};
}
