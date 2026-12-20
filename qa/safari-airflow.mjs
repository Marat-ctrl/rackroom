import {readFile,writeFile} from 'node:fs/promises';
import {newGame,dispatch,encode} from '../sim.mjs';
import assert from 'node:assert/strict';

const [bundle,out]=process.argv.slice(2);
const g=newGame();g.cash=8000;g.openingCash=8000;
const use=(action,args={})=>assert.equal(dispatch(g,action,args),null);
use('hall');
for(const [kind,slot] of [['rack',0],['rack',4],['feed',1],['cool',2],['net',3]])use('build',{kind,slot});
const [sink,source]=g.systems[g.room].units;
for(const [rack,u] of [[sink.id,0],[source.id,0],[source.id,8],[source.id,16]]){
  use('buy',{kind:'gpu-server',rack,u});use('mode',{mode:'mine',id:g.nextId-1});
}
const key='rackroom.air-browser.2';
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const first=`
<script>
  localStorage.setItem(${json(key)},${json(encode(g))});
  const qa={errors:[],clock:null,now:0,cap:{},shot:null};
  window.airQA=qa;
  const real=performance.now.bind(performance), interval=setInterval.bind(window);
  Object.defineProperty(document,'hidden',{value:false});
  Object.defineProperty(performance,'now',{value:()=>qa.now||real()});
  qa.now=real();
  window.setInterval=(cb,ms,...args)=>{
    if(ms===125&&!qa.clock){qa.clock=()=>cb(...args);return 123456;}
    return interval(cb,ms,...args);
  };
  const native=requestAnimationFrame.bind(window);
  window.requestAnimationFrame=cb=>native(timestamp=>{
    cb(timestamp);
    if(qa.shot){qa.cap[qa.shot]=document.querySelector('canvas').toDataURL('image/jpeg',.91);qa.shot=null;}
  });
  addEventListener('error',e=>qa.errors.push(e.message));
</script>`;
const test=`
<script>
addEventListener('load',async()=>{
  document.title='Rackroom Safari: охлаждение по планировке';
  const status=document.createElement('p');status.setAttribute('role','status');
  status.style.cssText='position:fixed;left:8px;top:82px;z-index:500;background:#1a2225;color:white;padding:8px;font:14px system-ui';
  status.textContent='Воздух Rackroom: проверяю';
  document.body.append(status);
  const qa=window.airQA, read=()=>JSON.parse(localStorage.getItem(${json(key)})).game;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const assert=(fact,label)=>{if(!fact)throw Error(label);};
  const click=sel=>{const b=document.querySelector(sel);assert(b&&!b.disabled,'Нет активной команды '+sel);b.click();};
  const speed=n=>click('[data-speed="'+n+'"]');
  const step=h=>{
    speed(4);
    for(let i=0;i<Math.round(h*8);i++){qa.now+=312.5;qa.clock();}
    speed(0);
    for(let i=0;i<10;i++){qa.now+=312.5;qa.clock();}
    return read();
  };
  const shot=async label=>{qa.shot=label;click('[data-action=camera]');await wait(250);};
  let hot=null,recovered=null;
  try{
    speed(0);click('[data-view=heat]');
    const warm=step(5);hot=warm.rigs[0].temp;
    assert(hot>=78,'Выхлоп не снизил производительность: '+hot);
    await shot('facing-exhaust');
    click('[data-tab=build]');click('[data-yard-slot="4"]');
    window.confirm=()=>true;
    click('[data-action=rotateUnit]');click('[data-action=rotateUnit]');
    const cool=step(5);recovered=cool.rigs[0].temp;
    assert(recovered<68,'После поворота температура не снизилась: '+recovered);
    assert(cool.systems[1].units.find(u=>u.slot===4).rotation===2,'Не тот поворот стойки');
    await shot('rotated-exhaust');
    assert(!qa.errors.length,qa.errors.join('; '));
    status.textContent='Воздух Rackroom: ПРОШЁЛ. '+hot.toFixed(1)+' → '+recovered.toFixed(1)+' °C после поворота.';
  }catch(error){status.textContent='Воздух Rackroom: НЕ ПРОШЁЛ: '+error.message;}
  finally{qa.now=0;}
  if(location.hostname==='127.0.0.1')await fetch('/final-result',{method:'POST',body:JSON.stringify({result:status.textContent,hot,recovered,userAgent:navigator.userAgent,canvases:qa.cap})});
});
</script>`;
const html=(await readFile(bundle,'utf8')).replaceAll('rackroom.save.2',key).replaceAll('rackroom.save.1','rackroom.air-browser.1').replaceAll('rackroom.graphics.1','rackroom.air-browser.graphics');
await writeFile(out,html.replace('</head>',()=>first+'</head>').replace('</body>',()=>test+'</body>'));
