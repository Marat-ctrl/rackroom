import {readFile,writeFile} from 'node:fs/promises';
import {newGame,encode} from '../sim.mjs';
const [bundle,out]=process.argv.slice(2);
const g=newGame();g.cash=7800;g.openingCash=7800;
const key='rackroom.layouts.check.2';
const script=`
<script>
  localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(encode(g))});
  window.layoutQA={errors:[],captures:{},request:null};
  addEventListener('error',event=>layoutQA.errors.push(event.message));
  const raf=requestAnimationFrame.bind(window);
  window.requestAnimationFrame=callback=>raf(time=>{
    callback(time);
    if(layoutQA.request&&document.querySelector('canvas')){
      layoutQA.captures[layoutQA.request]=document.querySelector('canvas').toDataURL('image/jpeg',.91);
      layoutQA.request=null;
    }
  });
</script>`;
const test=`
<script>
addEventListener('load',async()=>{
  document.title='Rackroom Safari: залы и ходьба';
  const status=document.createElement('p');status.setAttribute('role','status');
  status.style.cssText='position:fixed;left:8px;top:82px;z-index:500;background:#1a2225;color:white;padding:8px;font:14px system-ui';
  status.textContent='Планировки Rackroom: проверяю';
  document.body.append(status);
  const assert=(fact,label)=>{if(!fact)throw Error(label);};
  const query=selector=>document.querySelector(selector);
  const click=sel=>{const b=query(sel);assert(b&&!b.disabled,'Нет активной команды '+sel);b.click();};
  const code=(type,key)=>query('canvas').dispatchEvent(new KeyboardEvent(type,{bubbles:true,code:key}));
  const read=()=>JSON.parse(localStorage.getItem(${JSON.stringify(key)})).game;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const shot=async label=>{layoutQA.request=label;click('[data-action=camera]');await wait(270);};
  try{
    click('[data-speed="0"]');
    for(const [layout,count,buy] of [['compact',8,'hall'],['long',12,'expand'],['large',16,'expand']]){
      click('[data-tab=system]');click('[data-action=pickLayout][data-key="'+layout+'"]');
      click('[data-action='+buy+']');
      const g=read();
      assert(g.systems[g.room].layout===layout,'Потеряна планировка '+layout);
      assert(document.querySelectorAll('[data-yard-slot]').length===count,'Wrong slot count '+layout);
      await shot(layout);
    }
    click('[data-tab=build]');click('[data-action=unitKind][data-key=rack]');click('[data-yard-slot="15"]');click('[data-action=placeUnit]');
    assert(read().systems[read().room].units.some(u=>u.slot===15),'Нет стойки на шестнадцатой площадке');
    click('[data-action=walk]');
    const canvas=query('canvas');
    assert(query('[data-action=walk]').getAttribute('aria-pressed')==='true'&&canvas===document.activeElement,'Ходьба не получила управление: '+query('[data-action=walk]').getAttribute('aria-pressed')+' '+document.activeElement?.tagName+' '+layoutQA.errors.join('; '));
    layoutQA.request='walk-before';
    await wait(140);
    code('keydown','KeyW');
    await wait(460);
    layoutQA.request='walk-after';
    await wait(240);
    code('keyup','KeyW');
    assert(layoutQA.captures['walk-before']&&layoutQA.captures['walk-before']!==layoutQA.captures['walk-after'],'Ходьба не меняет точку обзора');
    code('keydown','Escape');
    assert(query('[data-action=walk]').getAttribute('aria-pressed')==='false','Esc не вернул план');
    assert(!layoutQA.errors.length,layoutQA.errors.join('; '));
    status.textContent='Планировки Rackroom: ПРОШЛИ. 8/12/16 мест, стройка и ходьба, Esc возвращает план.';
  }catch(e){status.textContent='Планировки Rackroom: НЕ ПРОШЛИ: '+e.message;}
  if(location.hostname==='127.0.0.1')await fetch('/layout-result',{method:'POST',body:JSON.stringify({result:status.textContent,userAgent:navigator.userAgent,canvases:layoutQA.captures})});
});
</script>`;
const html=(await readFile(bundle,'utf8')).replaceAll('rackroom.save.2',key).replaceAll('rackroom.save.1','rackroom.layouts.check.1').replaceAll('rackroom.graphics.1','rackroom.layouts.check.graphics');
await writeFile(out,html.replace('</head>',()=>script+'</head>').replace('</body>',()=>test+'</body>'));
