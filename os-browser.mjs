export function browserWindow(dialog,root){
  const api=window.rackWeb;
  let tab='',slot,bar,last='',pending='';
  const states=new Map();
  function update(){
    if(!tab||!bar)return;
    const s=states.get(tab)||{};
    const input=bar.querySelector('input');
    if(document.activeElement!==input)input.value=s.url||'';
    bar.querySelector('[data-web=back]').disabled=!s.back;
    bar.querySelector('[data-web=forward]').disabled=!s.forward;
    bar.querySelector('[data-web=mute]').textContent=s.muted?'Включить звук':'Без звука';
    bar.querySelector('small').textContent=s.error||(s.loading?'Загрузка…':'');
  }
  api?.listen(s=>{states.set(s.id,s);if(s.id===tab)update()});
  function position(){
    if(!tab||!slot?.isConnected||!dialog.open)return;
    const {x,y,width,height}=slot.getBoundingClientRect();
    const key=[tab,x,y,width,height].join('/');
    if(last===key)return;
    last=key;
    api.send('bounds',{id:tab,x,y,width,height});
    if(pending){api.send('go',{id:tab,url:pending});pending=''}
  }
  const resize=new ResizeObserver(position);
  window.addEventListener('resize',position);
  function hide(){
    if(tab)api.send('hide');
    resize.disconnect();tab='';bar=slot=null;last='';pending='';
    dialog.classList.remove('web-open');
  }
  function open(id,url){
    if(!api){window.open(url||('https://www.'+id+'.com/'),'_blank','noopener,noreferrer');return}
    hide();tab=id;pending=url||'';
    dialog.classList.add('web-open');
    root.innerHTML=`<div class="os-web">
      <div><button data-os="google">Google</button><button data-os="youtube">YouTube</button>
      <small role="status"></small><button data-web="mute"></button><button data-web="expand">Размер</button>
      <button data-os="desktop" title="Свернуть">—</button><button data-web="close" title="Закрыть вкладку">✕</button></div>
      <form><button type="button" data-web="back">←</button><button type="button" data-web="forward">→</button>
      <button type="button" data-web="refresh">↻</button><button type="button" data-web="home">⌂</button>
      <input aria-label="Адрес или поиск" placeholder="Адрес HTTPS или запрос" autocomplete="off"><button>Перейти</button></form></div><div class="web-slot"></div>`;
    bar=root.firstElementChild;slot=root.lastElementChild;
    bar.querySelector('[data-os='+id+']').setAttribute('aria-pressed','true');
    bar.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      const input=bar.querySelector('input'),value=input.value.trim();
      if(!value)return;
      const link=/^https:\/\//i.test(value)?value:/^[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(value)?'https://'+value:
        (tab==='youtube'?'https://www.youtube.com/results?search_query=':'https://www.google.com/search?q=')+encodeURIComponent(value);
      input.blur();api.send('go',{id:tab,url:link});
    };
    bar.onclick=e=>{
      const action=e.target.dataset.web;
      if(!action)return;
      if(action==='expand'){dialog.classList.toggle('os-wide');position();return}
      api.send(action,{id:tab});
      if(action==='close'){states.delete(tab);dialog.querySelector('.os-dock [data-os=desktop]').click()}
    };
    resize.observe(slot);update();position();
  }
  return {open,hide,reset(){hide();states.clear();api?.send('reset')}};
}
