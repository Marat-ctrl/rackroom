import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';

const [bundle='dist/Rackroom.html',fixture='/tmp/Rackroom-Safari-28.json',legacy='/tmp/Rackroom-QA/legacy.json',output='/tmp/Rackroom-Safari-Acceptance.html']=process.argv.slice(2);
const [html,current,old]=await Promise.all([bundle,fixture,legacy].map(path=>readFile(path,'utf8')));
const literal=source=>JSON.stringify(source).replace(/</g,'\\u003c');
const keys={current:'rackroom.acceptance.save.2',legacy:'rackroom.acceptance.save.1',graphics:'rackroom.acceptance.graphics',phase:'rackroom.acceptance.reload'};
const wrap=source=>'<script>'+source+'</script>';
const setup=wrap(`
  window.acceptanceErrors=[];
  addEventListener('error',event=>acceptanceErrors.push(String(event.message)));
  addEventListener('unhandledrejection',event=>acceptanceErrors.push(String(event.reason)));
  if(!sessionStorage.getItem(${literal(keys.phase)})){
    localStorage.setItem(${literal(keys.current)},${literal(current)});
    localStorage.removeItem(${literal(keys.legacy)});
    localStorage.removeItem(${literal(keys.graphics)});
  }
`);
const verify=wrap(`
addEventListener('load',async()=>{
  const status=document.createElement('p');
  status.id='acceptance-result'; status.setAttribute('role','status');
  Object.assign(status.style,{position:'fixed',top:'78px',left:'15px',zIndex:25,font:'600 14px system-ui',background:'#18231f',color:'#f9fff9',padding:'8px 11px',margin:'0',border:'1px solid #728578'});
  document.body.append(status);
  const title='Проверка Rackroom: ';
  const assert=(passed,label)=>{if(!passed)throw Error(label);};
  const query=selector=>document.querySelector(selector);
  const click=selector=>{
    const button=query(selector);
    assert(button&&!button.disabled,'Нет активной команды '+selector);
    button.click();
  };
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const read=()=>JSON.parse(localStorage.getItem(${literal(keys.current)}));
  const amount=()=>read().game.cash;
  const legacy=JSON.parse(${literal(old)}).game;
  const saveLegacy=()=>sessionStorage.setItem(${literal(keys.phase)},'reload');
  const noErrors=()=>assert(!acceptanceErrors.length,acceptanceErrors.join('; '));
  const view3D=()=>query('canvas');
  const unitAt=(save,slot)=>save.game.systems[save.game.room].units.find(u=>u.slot===slot);
  const clickDevice=(rackSlot,u)=>{click('[data-tab=build]');click('[data-yard-slot="'+rackSlot+'"]');click('[data-action=rackShop]');click('[data-u="'+u+'"]');};
  async function raycastMountedDevices(){
    const canvas=view3D(), rect=canvas.getBoundingClientRect();
    const seen=new Set(), wanted=['GPU Б/У','GPU 16 ГБ'];
    const setCapture=canvas.setPointerCapture, releaseCapture=canvas.releasePointerCapture;
    // Untrusted pointers cannot obtain browser pointer capture; the game's handlers still run.
    canvas.setPointerCapture=()=>{};
    canvas.releasePointerCapture=()=>{};
    try{
      clickDevice(0,0);click('[data-action=inspect]');
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      for(const y of [.737,.9,.921,.66,.69,.72,.74,.77,.62,.58,.54,.50,.81,.85,.88,.91,.94,.46,.42,.38,.34]){
        if(wanted.every(name=>seen.has(name)))break;
        for(const x of [.49,.65,.63,.67,.69,.61,.53,.45,.56,.58,.4,.72,.76,.8]){
          if(!query('[data-action=inspectRig]'))clickDevice(0,0);
          click('[data-u="16"]');
          assert(!query('#panel .focus-block h2'),'Не очищена подсветка перед 3D-наведением');
          const event={pointerId:4123,pointerType:'mouse',isPrimary:true,button:0,bubbles:true,
            clientX:rect.left+rect.width*x,clientY:rect.top+rect.height*y};
          canvas.dispatchEvent(new PointerEvent('pointerdown',{...event,buttons:1}));
          canvas.dispatchEvent(new PointerEvent('pointerup',{...event,buttons:0}));
          const picked=query('#panel .focus-block h2')?.textContent;
          if(picked)seen.add(picked);
          if(wanted.every(name=>seen.has(name)))break;
        }
      }
    }finally{
      canvas.setPointerCapture=setCapture;
      canvas.releasePointerCapture=releaseCapture;
    }
    assert(wanted.every(name=>seen.has(name)),'3D-наведение не выбрало оба GPU: '+[...seen].join(', '));
  }
  function insertSave(payload,name){
    const files=new DataTransfer();
    files.items.add(new File([payload],name,{type:'application/json'}));
    const input=query('#import-file'); input.files=files.files;
    input.dispatchEvent(new Event('change'));
  }
  function checkLegacy(){
    const saved=read(), game=saved.game;
    assert(saved.version===2,'Неверная версия после переноса');
    assert(Math.abs(game.cash-legacy.cash)<1e-8,'Касса старой игры не перенеслась');
    assert(game.alt===legacy.alt&&game.btc===legacy.btc,'Баланс монет не перенёсся');
    assert(game.rigs.length===legacy.rigs.length,'Изменилось число устройств');
    for(const rig of legacy.rigs){
      const loaded=game.rigs.find(r=>r.id===rig.id);
      assert(loaded&&loaded.mode===rig.mode&&loaded.u===0,'Не перенеслось устройство '+rig.id);
      assert(game.systems[loaded.room].units.some(u=>u.id===loaded.rack&&u.slot===rig.slot),'Не найдена стойка устройства '+rig.id);
    }
    const model=game.models[0];
    assert(model.phase===legacy.model.phase&&model.work===legacy.model.work&&model.target===legacy.model.target&&model.score===legacy.model.score,'Модель не перенеслась целиком');
    assert(game.contracts.length===legacy.contracts.length&&game.contracts[0].elapsed===legacy.contracts[0].elapsed,'Договор или его прогресс не перенеслись');
  }
  try{
    status.textContent=title+'идёт';
    click('[data-speed="0"]');
    if(sessionStorage.getItem(${literal(keys.phase)})==='reload'){
      checkLegacy();noErrors();
      status.textContent=title+'ПРОШЛА. 3D, два соседних GPU на 3D-стойке, монтаж и перенос, активная аренда, перенос v1, битый импорт, перезагрузка.';
      return;
    }
    await wait(180);
    assert(view3D()?.getContext('webgl2'),'WebGL2 не стартовал');
    assert(read().game.contracts.length===1,'Нет активной аренды в тесте');
    await raycastMountedDevices();
    clickDevice(0,0);
    assert(query('#panel .focus-block h2')?.textContent==='GPU Б/У','Не выбран первый GPU в стойке');
    click('[data-u="4"]');
    assert(query('#panel .focus-block h2')?.textContent==='GPU 16 ГБ','Не выбран соседний GPU в той же стойке');
    click('[data-u="22"]');
    const beforeInvalid=amount();
    click('[data-action=buy][data-key=gpu-used]');
    assert(amount()===beforeInvalid&&read().game.rigs.length===28,'Допущен монтаж выше U24');
    click('[data-u="16"]');
    click('[data-action=buy][data-key=gpu-used]');
    const afterBuy=read();
    assert(afterBuy.game.rigs.length===29&&afterBuy.game.rigs.some(r=>r.slot===0&&r.u===16),'Законный монтаж не установлен');
    assert(afterBuy.game.contracts.length===1,'Соседний монтаж нарушил активную аренду');

    click('[data-tab=build]');click('[data-yard-slot="0"]');click('[data-action=beginMove]');click('[data-yard-slot="8"]');
    assert(query('[data-action=placeUnit]')?.disabled,'Разрешён перенос арендованной стойки');
    click('[data-action=cancelPlace]');
    click('[data-action=unitKind][data-key=rack]');click('[data-yard-slot="1"]');
    assert(query('[data-action=placeUnit]')?.disabled,'Разрешён монтаж поверх электроввода');
    click('[data-yard-slot="8"]');click('[data-action=rotateGhost]');click('[data-action=placeUnit]');
    assert(unitAt(read(),8)?.rotation===1,'Не сохранён поворот новой стойки');
    click('[data-yard-slot="8"]');click('[data-action=beginMove]');click('[data-yard-slot="9"]');click('[data-action=placeUnit]');
    assert(!unitAt(read(),8)&&unitAt(read(),9)?.kind==='rack','Стойка не переместилась');
    assert(read().game.contracts.length===1,'Законная стройка потеряла договор');

    click('[data-action=journal]');
    const exact=localStorage.getItem(${literal(keys.current)});
    insertSave('{}','broken.json'); await wait(190);
    assert(localStorage.getItem(${literal(keys.current)})===exact,'Битый импорт перезаписал сейв');
    assert(query('#dialog-body').textContent.includes('Файл не загружен'),'Нет сообщения о повреждении файла');
    insertSave(${literal(old)},'legacy.json'); await wait(190);
    click('[data-action=applyImport]');
    checkLegacy();noErrors();
    saveLegacy();location.reload();
  }catch(error){status.textContent=title+'НЕ ПРОШЛА: '+error.message;}
});
`);
const isolated=html.replaceAll('rackroom.save.2',keys.current).replaceAll('rackroom.save.1',keys.legacy).replaceAll('rackroom.graphics.1',keys.graphics);
if(isolated===html)throw Error('В сборке не найден ключ сохранения.');
await mkdir(dirname(output),{recursive:true});
await writeFile(output,isolated.replace('</head>',()=>setup+'</head>').replace('</body>',()=>verify+'</body>'));
console.log(output);
