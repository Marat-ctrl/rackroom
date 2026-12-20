import {monitorShop} from './monitors.mjs';
import {mountOS} from './rack-os.mjs';
import {benchPage} from './bench-ui.mjs';
import {upgradePreviewPage} from './upgrade-preview-ui.mjs';
import {categoryShortcut} from './interface-art.mjs';
import {providerPage} from './provider-ui.mjs';
import {wikiPage} from './wiki-ui.mjs';
import {siteImage} from './art-image.mjs';
import {bankOptions} from './net-banks.mjs';
import {bankPage} from './net-banks-ui.mjs';
import {shopPage} from './net-shops-ui.mjs';
import {worldPage} from './net-world-ui.mjs';
import {paint} from './panel-render.mjs';

const menu={monitors:'Мониторы',home:'Стартовая',retail:'Розница',used:'Барахолка',wholesale:'Опт',delivery:'Заказы',bank:'Банки',inbox:'Почта',news:'Лента',casino:'Игровой зал',providers:'Провайдеры',wiki:'Справочник',bench:'Стенд',upgrade:'Прогноз'};
const shops=['retail','used','wholesale','delivery'];
const escape=str=>String(str).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const nav=(page,name,active)=>'<button type="button" data-net-page="'+page+'" aria-current="'+String(active===page)+'">'+escape(name)+'</button>';
const marketPages=['retail','monitors','used','wholesale'];
const initialTabs=['delivery','bank','inbox'];
const notices={displayBuy:'Монитор куплен и установлен дома.',displayEquip:'Монитор заменён.',shopCheckout:'Заказ оформлен. Срок и статус в «Заказах».',shopReturn:'Деталь возвращена, деньги отправлены на исходный счёт.',
  shopCancel:'Остаток заказа отменён.',shopWatch:'Список отслеживания обновлён.',bankOpen:'Счёт открыт.',bankTransfer:'Деньги переведены.',
  bankCredit:'Кредитный лимит открыт. Деньги доступны только для покупок.',bankRepay:'Платёж зачислен.',providerCancel:'Заявка отменена.',providerDisconnect:'Подключение изменено.',worldCasinoPlay:'Раунд завершён.'};

export function attachInternet(dialog,{game,act,compatibility,sell,openClient,openUsedGpu,openGuide,openBenchCooling,notify,update,manage}){
  const area=dialog.querySelector('.net-page'), tabBar=dialog.querySelector('.net-tabs'), bar=dialog.querySelector('.net-bookmarks'),
    address=dialog.querySelector('.net-address'), feedback=dialog.querySelector('.net-feedback');
  let visits=['home'], cursor=0, last='', paintedPage='', selection={}, returnFocus=null, lastStore='retail',wiki={query:'',article:null,partId:null,partPage:0},bench={},upgrade={};
  let selectedTable='color';
  let pins=[];
  try{const saved=JSON.parse(localStorage.getItem('rackroom.wiki.pins')||'[]');if(Array.isArray(saved))pins=saved.filter(id=>typeof id==='string')}catch{}
  const bookmarkToggle=dialog.querySelector('[data-net-action=netBookmarks]');
  const page=()=>visits[cursor];
  const storeView=key=>selection[key]??={page:0,compare:[]};
  const drafts=new Map(), scrollPositions=new Map();
  const rememberScroll=()=>scrollPositions.set(page(),area.scrollTop);
  function draftFields(){
    const fields=new Map();
    for(const form of area.querySelectorAll('form[data-net-action]')){
      const identity=[form.dataset.netAction,...Array.from(form.querySelectorAll('input[type=hidden]'))
        .filter(input=>!['opId','key'].includes(input.name)).map(input=>input.name+'='+input.value)].join('|');
      for(const field of form.querySelectorAll('select[name],textarea[name],input[name]:not([type=hidden])')){
        fields.set(identity+'|'+field.name+'|'+(field.type==='radio'?field.value:''),field);
      }
    }
    return fields;
  }
  function saveDraft(){
    if(!paintedPage)return;
    const values=new Map();
    for(const [key,field] of draftFields()){
      const check=['radio','checkbox'].includes(field.type);
      const initial=field.tagName==='SELECT'?(Array.from(field.options).find(o=>o.defaultSelected)??field.options[0])?.value:field.defaultValue;
      const value=check?field.checked:field.value;
      if(value!==(check?field.defaultChecked:initial))values.set(key,value);
    }
    drafts.set(paintedPage,values);
  }
  function restoreDraft(key){
    const values=drafts.get(key);
    if(!values?.size)return;
    for(const [id,field] of draftFields()){
      if(!values.has(id)||field.disabled)continue;
      const value=values.get(id);
      if(typeof value==='boolean')field.checked=value;
      else if(field.tagName!=='SELECT'||Array.from(field.options).some(o=>o.value===value&&!o.disabled))field.value=value;
    }
  }
  const os=mountOS(dialog,game,navigate,id=>{
    wiki={query:'',article:null,partId:id,partPage:0};navigate('wiki');area.scrollTop=0;
  },manage);
  function render(force=false){
    if(!dialog.open)return;
    os.tick();
    const g=game(), key=page(), bookmarks=g.net.bookmarks;
    const unread=g.net.world.inbox.filter(x=>!x.read).length, hidden=g.net.world.casino.hidden;
    address.textContent='rackroom.local / '+menu[key];
    dialog.querySelector('[data-net-action=netBack]').disabled=cursor===0;
    dialog.querySelector('[data-net-action=netForward]').disabled=cursor===visits.length-1;
    const bookmark=dialog.querySelector('[data-net-action=netBookmark]');
    bookmark.disabled=key==='monitors'||key==='home'||(key==='casino'&&hidden);
    bookmark.setAttribute('aria-pressed',String(bookmarks.includes(key)));
    const home=dialog.querySelector('[data-net-action=netHome]');
    home.setAttribute('aria-current',key==='home'?'page':'false');
    const market=marketPages.includes(key);
    paint(tabBar,nav(market?key:lastStore,'Магазины',market?key:null)+
      initialTabs.map(p=>nav(p,menu[p]+(p==='inbox'&&unread?' · '+unread:''),key)).join('')+
      (['news','casino','providers','wiki','bench','upgrade'].includes(key)?nav(key,menu[key],key):''));
    const visibleBookmarks=bookmarks.filter(p=>menu[p]&&(!hidden||p!=='casino'));
    bookmarkToggle.disabled=!visibleBookmarks.length;
    bar.hidden=bookmarkToggle.getAttribute('aria-expanded')!=='true'||!visibleBookmarks.length;
    if(!bar.hidden)paint(bar,visibleBookmarks.map(p=>nav(p,menu[p],key)).join(''));
    if(!force){
      if(area.contains(document.activeElement)&&document.activeElement?.matches('input,select,textarea'))return;
      const stamp=[key,Math.floor(g.hour*4),g.net.shops.revision,g.net.banks.rev,g.net.world.casino.revision,unread,g.room,g.systems[g.room]?.provider?.active??'',g.systems[g.room]?.provider?.pending?.id??'',g.systems[g.room]?.provider?.suspended??false].join('/');
      if(last===stamp)return;
      last=stamp;
    }
    if(paintedPage!==key)saveDraft();
    area.dataset.netView=key;
    const local=storeView(key), accounts=bankOptions(g).map(a=>({...a,balanceCents:Math.round(a.balance*100)}));
    const banner=[...shops,'casino','monitors','bench','upgrade'].includes(key)?'':'<div class="net-illustration">'+siteImage(key,{siteBrowser:true})+'</div>';
    const pageHtml=key==='monitors'?monitorShop(g,local):shops.includes(key)?shopPage(g,key,{...local,accounts,compatibility}):key==='bank'?bankPage(g):key==='providers'?providerPage(g):key==='wiki'?wikiPage(g,{...wiki,pins}):key==='bench'?benchPage(g,bench):key==='upgrade'?upgradePreviewPage(g,upgrade):worldPage(g,key,selectedTable);
    const shopNav=market?'<nav class="net-store-nav" aria-label="Виды магазинов">'+marketPages.map(p=>nav(p,menu[p],key)).join('')+'</nav>':'';
    paint(area,shopNav+banner+pageHtml,{keepDraft:paintedPage===key});
    if(paintedPage!==key)restoreDraft(key);
    paintedPage=key;
  }
  function navigate(key,push=true){
    if(key==='sell'||key==='client'){dialog.close();if(key==='sell')sell();else openClient?.();return;}
    if(!Object.hasOwn(menu,key))return;
    if(push&&page()!==key){
      rememberScroll();
      visits=visits.slice(Math.max(0,cursor-49),cursor+1).concat(key);cursor=visits.length-1;
    }
    if(marketPages.includes(key))lastStore=key;
    feedback.textContent='';render(true);
    area.scrollTop=scrollPositions.get(key)??0;
  }
  function route(action,args,form){
    if(['displayReset','displayMine','displayBudget'].includes(action)){
      const filters=storeView('monitors');
      if(action==='displayReset')delete selection.monitors;
      else if(action==='displayMine')filters.mine=!filters.mine;
      else filters.budget=!filters.budget;
      render(true);return;
    }
    if(action==='benchStart'){
      bench={selectedId:Number(args.rigId),profile:args.profile,length:args.length,reportId:null};
    }
    if(action==='benchReport'){
      bench.reportId=Number(args.id);render(true);area.scrollTop=0;return;
    }
    if(action==='benchCooling'){dialog.close();openBenchCooling?.(Number(args.id));return;}
    if(action==='benchParts'){
      const to=storeView('retail');
      Object.assign(to,{page:0,query:'',category:({api:'link',cpu:'ram',disk:'drive',gpu:'cooling'})[args.id]??'',compatible:false});
      drafts.delete('retail');scrollPositions.set('retail',0);navigate('retail');return;
    }
    if(action==='upgradePart'){
      upgrade={partId:args.id,store:args.store,workload:'api',slot:0};
      drafts.delete('upgrade');scrollPositions.set('upgrade',0);navigate('upgrade');return;
    }
    if(action==='upgradeCompare'){
      upgrade={partId:args.partId,store:args.store,workload:args.workload,buildId:args.buildId,slot:args.slot};
      drafts.delete('upgrade');render(true);return;
    }
    if(['wikiPin','wikiClear','wikiTopic','wikiSearch','wikiArticle','wikiIndex','wikiPart','wikiPartPage'].includes(action)){
      if(action==='wikiPin'){
        pins=pins.includes(args.id)?pins.filter(id=>id!==args.id):[...pins,args.id];
        try{localStorage.setItem('rackroom.wiki.pins',JSON.stringify(pins))}catch{}
      }
      if(action==='wikiTopic'||action==='wikiClear')wiki={topic:action==='wikiTopic'?args.id:'',query:''};
      if(action==='wikiSearch')wiki={query:String(args.query??'').slice(0,100),article:null,partId:null,partPage:0};
      if(action==='wikiArticle'){wiki.article=String(args.id??'').slice(0,60);wiki.partId=null;}
      if(action==='wikiPart'){wiki.partId=String(args.id??'').slice(0,85);wiki.article=null;}
      if(action==='wikiIndex'){wiki.article=null;wiki.partId=null;}
      if(action==='wikiPartPage'){wiki.partId=null;wiki.article=null;wiki.partPage=Math.max(0,Math.floor(+args.id)||0);}
      drafts.delete('wiki');scrollPositions.set('wiki',0);
      if(page()!=='wiki')navigate('wiki');else{render(true);area.scrollTop=0;}
      return;
    }
    if(action==='wikiStore'){
      const id=args.id, part=String(args.part??'').slice(0,85);
      const routes={'gpu-short':{category:'gpu',maxMm:'220'},'gpu-api':{category:'gpu',sort:'api-watt'},
        psu:{category:'psu'},ram:{category:'ram'},drive:{category:'drive'},link:{category:'link'}};
      const route=Object.hasOwn(routes,id)?routes[id]:{};
      Object.assign(storeView('retail'),{page:0,query:part,category:'',maxMm:'',sort:'',compatible:false,...route});
      drafts.delete('retail');scrollPositions.set('retail',0);navigate('retail');return;
    }
    if(action==='wikiJump'){
      if(args.id==='freeBuild'){dialog.close();openGuide?.(args.id);return;}
      if(['shop','workshop','workbench','system','dispatchDesk','models','finance'].includes(args.id)){os.show('control');openGuide?.(args.id);}
      return;
    }
    if(action==='worldSearch'){
      const key=['retail','used','wholesale'].includes(args.store)?args.store:'retail';
      Object.assign(storeView(key),{page:0,query:String(args.query??'').slice(0,70),category:'',compatible:false});
      drafts.delete(key);scrollPositions.delete(key);
      navigate(key);
      return;
    }
    if(action==='usedGpuOrder'){
      const error=act(action,{});
      if(error){feedback.textContent=error;return;}
      dialog.close();openUsedGpu?.();notify('Заказ принят. Коробка придёт на домашний стол.');return;
    }
    if(action==='netOpenUsedGpu'){dialog.close();openUsedGpu?.();return;}
    if(action==='netClose'){dialog.close();return;}
    if(action==='netBack'||action==='netForward'){
      rememberScroll();
      cursor=Math.max(0,Math.min(visits.length-1,cursor+(action==='netBack'?-1:1)));
      navigate(page(),false);return;
    }
    if(action==='netHome'){navigate('home');return;}
    if(action==='netBookmarks'){
      bookmarkToggle.setAttribute('aria-expanded',String(bookmarkToggle.getAttribute('aria-expanded')!=='true'));
      render(true);return;
    }
    const store=shops.includes(args.store)?args.store:page(), view=storeView(store);
    if(action==='netBookmark')args.page=page();
    if(action==='shopPage'){view.page=Number(args.page)||0;render(true);area.scrollTop=0;return;}
    if(action==='shopCompare'){
      view.compare=view.compare.includes(args.id)?view.compare.filter(id=>id!==args.id):view.compare.length<4?[...view.compare,args.id]:view.compare;
      view.compareStore=store;render(true);return;
    }
    if(action==='shopCategory'){
      const id=categoryShortcut(args.id);
      if(!id||!marketPages.includes(store))return;
      const filter=area.querySelector('[data-net-action=shopFilter]');
      if(filter){
        view.query=String(filter.elements.query?.value??view.query??'').slice(0,70);
        view.compatible=Boolean(filter.elements.compatible?.checked);
        view.maxMm=filter.elements.maxMm?.value??'';view.sort=filter.elements.sort?.value??'';
      }
      view.category=view.category===id?'':id;view.page=0;
      drafts.delete(store);scrollPositions.set(store,0);
      render(true);area.scrollTop=0;return;
    }
    if(action==='shopFilter'){
      view.page=0;view.query=String(args.query??'').slice(0,70);view.category=args.category??'';view.compatible=args.compatible==='1';view.maxMm=String(args.maxMm??'').slice(0,3);view.sort=args.sort==='api-watt'?'api-watt':'';render(true);area.scrollTop=0;scrollPositions.set(store,0);return;
    }
    if(action==='shopCheckout'&&shops.includes(page()))storeView(page()).account=args.account;
    const reason=act(action,args);
    if(!reason&&form)form.reset();
    feedback.textContent=reason??notices[action]??'';
    feedback.classList.toggle('error',Boolean(reason));
    update();
    render(true);
  }
  dialog.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||button.disabled)return;
    if(button.dataset.table&&page()==='casino'){
      selectedTable=button.dataset.table;render(true);
      const field=area.querySelector('[name=guess]');
      if(field)field.selectedIndex=0;
      return;
    }
    if(button.dataset.netPage){event.preventDefault();
      if(button.dataset.netRead)act('worldRead',{id:button.dataset.netRead});
      navigate(button.dataset.netPage);return;}
    if(button.dataset.netAction){event.preventDefault();route(button.dataset.netAction,{...button.dataset});}
  });
  dialog.addEventListener('submit',event=>{
    const action=event.target.dataset.netAction;
    if(!action)return;
    event.preventDefault();
    route(action,Object.fromEntries(new FormData(event.target)),event.target);
  });
  dialog.addEventListener('change',event=>{
    const field=event.target.dataset.displayFilter;
    if(['size','hz','panel','px'].includes(field)){storeView('monitors')[field]=event.target.value;render(true);return}
    if(event.target.matches('select[name=account]')&&shops.includes(page()))storeView(page()).account=event.target.value;
  });
  dialog.addEventListener('close',()=>{feedback.textContent='';returnFocus?.focus();returnFocus=null;update();});
  return {render,reset(){os.reset();drafts.clear();scrollPositions.clear();selection={};visits=['home'];cursor=0;paintedPage='';lastStore='retail';wiki={query:'',article:null,partId:null,partPage:0};bench={};upgrade={};if(dialog.open)dialog.close();},open(key,trigger,{query,rigId,partId}={}){
    if(game().scenario||game().challenge){notify('Интернет отключён в этом испытании.',true);return;}
    if(!dialog.open){returnFocus=trigger;dialog.showModal();}
    if(key&&shops.includes(key)&&typeof query==='string'){const target=storeView(key);target.query=query.slice(0,70);target.page=0;target.category='';target.compatible=false;}
    if(key==='wiki'&&typeof partId==='string')wiki={query:'',article:null,partId:partId.slice(0,85),partPage:0};
    if(key==='bench'&&Number.isSafeInteger(rigId))bench={...bench,selectedId:rigId,reportId:null};
    os.show(['desktop','control'].includes(key)?key:'resume');
    if(key&&!['desktop','control'].includes(key))navigate(key);else render(true);
  }};
}
