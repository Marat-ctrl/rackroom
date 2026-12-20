import {icon} from './os-icons.mjs';
const hues={control:199,notes:37,calc:166,search:206,tube:343,home:214,retail:266,delivery:27,bank:155,inbox:209,news:349,wiki:252,bench:177,upgrade:221,providers:197};
const order=['control','retail','bank','inbox','home','delivery','bench','upgrade','google','youtube','tube','news','notes','calc','wiki','providers'];
const scenes=['Север','Закат','Лагуна'];
let scene=0;
try{scene=scenes.findIndex(s=>s===localStorage.getItem('rackos.scene'));if(scene<0)scene=0}catch{}

function landscape(){
  let seed=37;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const ridge=(points,fill,rough)=>{
    let path='M0 900';
    function segment(x,y,u,v){
      if(u-x<4){path+='L'+u+' '+v;return}
      const a=(x+u)>>1,b=Math.round((y+v)/2+(rand()-.5)*(u-x)*rough);
      segment(x,y,a,b);segment(a,b,u,v);
    }
    path+='L0 '+points[0][1];
    for(let i=1;i<points.length;i++)segment(...points[i-1],...points[i]);
    return '<path fill="'+fill+'" d="'+path+'L1600 900Z"/>';
  };
  return `<svg class="os-land" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#091735"/><stop offset=".44" stop-color="#235b9e"/><stop offset=".74" stop-color="#e2a4a0"/><stop offset="1" stop-color="#16355f"/></linearGradient>
    <radialGradient id="sun"><stop stop-color="#ffdbac"/><stop offset="1" stop-color="#ff9380" stop-opacity="0"/></radialGradient>
    <linearGradient id="water" x2="0" y2="1"><stop stop-color="#f6c6ad"/><stop offset=".2" stop-color="#779ec5"/><stop offset="1" stop-color="#112b58"/></linearGradient>
    <linearGradient id="veil"><stop stop-color="#061430" stop-opacity=".83"/><stop offset=".66" stop-color="#051531" stop-opacity=".02"/><stop offset="1" stop-color="#0a1432" stop-opacity=".38"/></linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#sky)"/>
  <ellipse cx="955" cy="563" rx="570" ry="370" fill="url(#sun)"/>
  ${Array.from({length:150},()=>'<circle fill="white" opacity="'+(.2+.65*rand()).toFixed(2)+'" cx="'+Math.floor(rand()*1600)+'" cy="'+Math.floor(rand()*360)+'" r="'+(.5+rand()).toFixed(1)+'"/>').join('')}
  <circle cx="955" cy="504" r="58" fill="#fff0ce"/>
  ${ridge([[0,430],[490,300],[760,506],[872,469],[1050,565],[1280,432],[1600,226]],'#687aaf',.32)}
  ${ridge([[0,215],[340,313],[526,475],[703,442],[899,598],[1005,624],[1260,509],[1600,360]],'#354e88',.31)}
  ${ridge([[0,318],[480,426],[618,544],[805,594],[928,661],[1090,639],[1372,500],[1600,486]],'#1d3764',.24)}
  <path fill="url(#water)" d="M0 660H1600V900H0Z"/>
  ${Array.from({length:100},(_,i)=>'<rect fill="#fff1d7" opacity=".34" x="'+Math.round(936+(rand()-.5)*(48+i))+'" y="'+(662+i*2)+'" width="'+Math.ceil(4+rand()*42)+'" height="1"/>').join('')}
  ${ridge([[0,460],[400,595],[658,670],[838,716],[0+1050,904],[1185,742],[1600,535]],'#10264a',.18)}
  ${ridge([[0,625],[604,772],[938,930],[1344,795],[1600,656]],'#081c36',.22)}
  <rect width="1600" height="900" fill="url(#veil)"/></svg>`;
}
const wallpaper=landscape();
const tile=id=>'<i style="--h:'+(hues[id]||210)+'">'+icon(id)+'</i>';
const badge='<sup class="os-unread" hidden></sup>';
export function dockHTML(apps){
  const pinned=['control','resume','search','notes','calc','tube','google','youtube'];
  return `<button data-os="desktop" title="Рабочий стол">${icon('desktop')}<span>RackOS</span></button>
    <div class="os-pins">${pinned.map(id=>{
      const label=id==='resume'?'Браузер':apps.find(a=>a[0]===id)[1];
      return '<button data-os="'+id+'" title="'+label+'" aria-label="'+label+'">'+tile(id)+'</button>';
    }).join('')}</div>
    <div class="os-tray"><button data-os="inbox" title="Почта" aria-label="Почта">${icon('inbox')}${badge}</button>
    <time></time><button data-net-action="netClose" aria-label="Выйти из RackOS" title="Выйти из RackOS">${icon('exit')}</button></div>`;
}
export function desktopHTML(apps){
  return wallpaper+`<div class="os-grid">
    <button data-os="search" class="os-find">${icon('search')} Найти приложение или деталь</button>
    ${order.map(id=>'<button data-os="'+id+'">'+tile(id)+'<span>'+apps.find(a=>a[0]===id)[1]+'</span>'+(id==='inbox'?badge:'')+'</button>').join('')}
  </div><aside class="os-widget"><time></time><small></small>
    <section><header>${icon('control')}<b></b></header>
    <div>Активные устройства<b></b></div><div>Нагрузка<b></b></div><div>Касса<b></b></div>
    <button data-os="control">Управление <span>→</span></button></section>
    <div class="os-scenes">Обои ${scenes.map((name,i)=>'<button data-scene="'+i+'" aria-label="'+name+'" title="'+name+'"></button>').join('')}</div>
  </aside>`;
}
export function paintScene(root,index=scene){
  scene=index;
  root.dataset.wall=index;
  root.querySelectorAll('[data-scene]').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===scene)));
  try{localStorage.setItem('rackos.scene',scenes[index])}catch{}
}
