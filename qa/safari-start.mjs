import {readFile,writeFile} from 'node:fs/promises';
const [bundle,out,speed='1',old]=process.argv.slice(2);
const html=await readFile(bundle,'utf8');
const legacy=old?await readFile(old,'utf8'):null;
const key='rackroom.start.acceptance.save';
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const first=`
<script>
  localStorage.removeItem(${json(key)});
  localStorage.removeItem('rackroom.start.acceptance.legacy');
  localStorage.removeItem('rackroom.start.acceptance.graphics');
  const errors=[];
  addEventListener('error',event=>errors.push(String(event.message)));
  addEventListener('unhandledrejection',event=>errors.push(String(event.reason)));
  window.startErrors=errors;
  if(location.search.includes('fastclock=1')){
    Object.defineProperty(document,'hidden',{value:false});
    const real=performance.now.bind(performance), nativeInterval=setInterval.bind(window);
    let pump=null,clock=real();
    Object.defineProperty(performance,'now',{value:()=>clock||real()});
    window.setInterval=(cb,ms,...args)=>{
      if(ms===125&&!pump){pump=()=>cb(...args);return 123456;}
      return nativeInterval(cb,ms,...args);
    };
    window.startAdvance=()=>{
      for(let index=0;index<30;index++){clock+=125;pump?.();}
    };
    window.startReleaseClock=()=>{clock=0;};
  }
  const native=requestAnimationFrame.bind(window);
  window.startCanvases={};
  window.requestAnimationFrame=callback=>native(timestamp=>{
    callback(timestamp);
    if(window.startShot){
      const canvas=document.querySelector('canvas');
      if(canvas){window.startCanvases[window.startShot]=canvas.toDataURL('image/jpeg',.91);window.startShot=null;}
    }
  });
</script>`;
const runner=`
<script>
addEventListener('load',async()=>{
  document.title='Rackroom Safari: начало игры';
  const status=document.createElement('p');status.setAttribute('role','status');
  status.style.cssText='position:fixed;left:8px;top:82px;z-index:500;background:#1a2225;color:white;padding:8px;font:14px system-ui';
  status.textContent='Старт Rackroom: проверяю';
  document.body.append(status);
  const asserted=(ok,reason)=>{if(!ok)throw Error(reason);};
  const query=selector=>document.querySelector(selector);
  const click=selector=>{
    const button=query(selector);
    asserted(button&&!button.disabled,'Нет активной команды '+selector);
    button.click();
  };
  const button=(name)=>click('[data-action='+name+']');
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const read=()=>JSON.parse(localStorage.getItem(${json(key)})).game;
  const shot=async label=>{window.startShot=label;button('camera');await wait(250);};
  const buy=performance.now();
  let elapsed=null;
  try{
    asserted(query('#site-name').textContent==='Обычная комната','Нет комнаты на старте');
    asserted(query('canvas')?.getContext('webgl2'),'WebGL2 не стартовал');
    await shot('bedroom');
    click('[data-action=buy][data-key=gpu-used]');
    button('toggleMining');
    click('[data-speed="${speed}"]');
    const start=performance.now();
    const until=start+90000;
    for(;;){
      window.startAdvance?.();
      await wait(350);
      const g=read();
      if(g.hour>=3.75)break;
      asserted(performance.now()<until,'Переезд не открыт за 90 с');
    }
    button('swap');button('sellCoins');
    button('garage');
    elapsed=performance.now()-start;
    click('[data-speed="0"]');
    await shot('garage');
    const state=read();
    asserted(state.room===1&&state.rigs[0].room===0&&state.rigs[0].mode==='mine','Гараж потерял комнату или работающий ПК');
    asserted(!state.loanUsed,'Для гаража не должен потребоваться кредит');
    asserted(state.operations.mining.energy>0,'Счёт за электричество не начислен');
    click('[data-room="0"]');
    if(!query('[data-action=moveRig]'))click('[data-slot="0"]');
    button('moveRig');
    asserted(read().rigs[0].room===1&&read().rigs[0].mode==='idle','Свободный перенос не сработал');
    let hallElapsed=null;
    if(location.search.includes('hall=1')){
      click('[data-room="1"]');click('[data-slot="0"]');button('toggleMining');click('[data-speed="4"]');
      const started=performance.now(), until=started+200000;
      let nextSale=read().hour+3;
      while(read().cash<520){
        window.startAdvance?.();
        const g=read();
        asserted(performance.now()<until,'Первый зал не открылся за контрольное время');
        if(g.hour>=nextSale){
          const swap=query('[data-action=swap]');
          if(swap&&!swap.disabled){button('swap');button('sellCoins');}
          else{click('[data-tab=shop]');button('swap');button('sellCoins');}
          nextSale=g.hour+3;
        }
        if(g.rigs.length===1&&read().cash>=170&&read().cash<360){
          click('[data-tab=shop]');click('[data-slot="1"]');click('[data-action=buy][data-key=gpu-used]');button('toggleMining');
        }
        await wait(650);
      }
      click('[data-tab=system]');button('hall');click('[data-speed="0"]');
      asserted(read().room===2&&read().systems[2].units.length===0,'Первый зал не открылся пустым');
      hallElapsed=performance.now()-started;
      await shot('hall');
    }
    if(${json(legacy)}){
      button('journal');
      const transfer=new DataTransfer();
      transfer.items.add(new File([${json(legacy)}],'old.json',{type:'application/json'}));
      const input=query('#import-file');input.files=transfer.files;input.dispatchEvent(new Event('change'));
      for(let i=0;i<30&&!query('[data-action=applyImport]');i++)await wait(40);
      click('[data-action=applyImport]');
      const g=read(), before=JSON.parse(${json(legacy)}).game;
      asserted(g.systems.length===before.systems.length&&!g.systems[0].site,'Старую игру вернули в спальню');
      asserted(g.cash===before.cash&&g.rigs.length===before.rigs.length&&g.contracts.length===before.contracts.length&&g.models.length===before.models.length,'Старое сохранение изменилось');
    }
    asserted(!startErrors.length,startErrors.join('; '));
    status.textContent='Старт Rackroom: ПРОШЁЛ. '+(window.startAdvance?'Комната, гараж и первый зал; контрольные часы.':'×${speed}; до гаража '+(elapsed/1000).toFixed(1)+' с'+(hallElapsed!==null?'; первый зал после гаража ×4 за '+(hallElapsed/1000).toFixed(1)+' с':'')+';')+' старый сейв сохранён.';
  }catch(error){status.textContent='Старт Rackroom: НЕ ПРОШЁЛ: '+error.message;}
  const totalMs=performance.now()-buy;
  window.startReleaseClock?.();
  if(location.hostname==='127.0.0.1')await fetch('/start-result',{method:'POST',body:JSON.stringify({
    result:status.textContent,elapsedMs:elapsed,totalMs,userAgent:navigator.userAgent,canvases:startCanvases,
  })});
});
</script>`;
await writeFile(out,html.replaceAll('rackroom.save.2',key).replaceAll('rackroom.save.1','rackroom.start.acceptance.legacy')
  .replaceAll('rackroom.graphics.1','rackroom.start.acceptance.graphics')
  .replace('</head>',()=>first+'</head>').replace('</body>',()=>runner+'</body>'));
