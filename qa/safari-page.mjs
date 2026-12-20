import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';

const [bundle,parallel,legacy,destination]=process.argv.slice(2);
if(!destination)throw Error('Usage: node qa/safari-page.mjs Rackroom.html parallel.json legacy.json /tmp/Rackroom-Safari-Check.html');
const [html,game,old]=await Promise.all([bundle,parallel,legacy].map(path=>readFile(path,'utf8')));
const literal=text=>JSON.stringify(text).replace(/</g,'\\u003c');
const keys={current:'rackroom.geometry.check.save',old:'rackroom.geometry.check.legacy',settings:'rackroom.geometry.check.graphics'};
const bootstrap=`
<script>
  window.rackroomCheckErrors=[];
  addEventListener('error',event=>rackroomCheckErrors.push(String(event.message)));
  addEventListener('unhandledrejection', event=>rackroomCheckErrors.push(String(event.reason)));
  if(!localStorage.getItem(${literal(keys.current)}))localStorage.setItem(${literal(keys.current)},${literal(game)});
<\/script>`;
const verification=`
<script>
window.addEventListener('load',async()=>{
  const status=document.createElement('p');
  status.id='fixture-result';
  Object.assign(status.style,{position:'fixed',top:'78px',left:'15px',zIndex:25,font:'600 14px system-ui',background:'#18231f',color:'#f9fff9',padding:'8px 11px',margin:'0',border:'1px solid #728578'});
  document.body.append(status);
  const title='Проверка Rackroom в Safari: ';
  status.textContent=title+'идёт';
  const confirm=(value,reason)=>{if(!value)throw Error(reason);};
  const click=selector=>{
    const button=document.querySelector(selector);
    confirm(button&&!button.disabled,'Нет команды '+selector);
    button.click();
  };
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const read=()=>JSON.parse(localStorage.getItem(${literal(keys.current)}));
  try{
    click('[data-speed="0"]');
    if(sessionStorage.getItem('rackroom.geometry.check.phase')==='reload'){
      const loaded=read();
      confirm(loaded.version===2&&loaded.game.models[0].phase==='live'&&loaded.game.contracts.length===1,'Не сохранился перенос после перезагрузки');
      confirm(!rackroomCheckErrors.length,rackroomCheckErrors.join('; '));
      status.textContent=title+'ПРОШЛА. Стройка, параллельные модели, перенос v1 и перезагрузка. Холст '+sessionStorage.getItem('rackroom.geometry.check.resolution');
      return;
    }
    await wait(340);
    click('[data-action=inside]');
    await wait(210);
    const canvas=document.querySelector('canvas'), gl=canvas?.getContext('webgl2');
    confirm(gl,'Нет WebGL2');
    const standard=canvas.width*canvas.height;
    click('[data-action=eco]');
    const eco=canvas.width*canvas.height;
    confirm(eco>0&&eco<=standard,'Эко не сменил плотность');
    click('[data-action=camera]');
    click('[data-view=infra]');
    click('[data-tab=models]');
    const model=document.querySelector('#panel').textContent;
    confirm(model.includes('API работает')&&model.includes('Обучение'),'Нет двух параллельных задач');
    click('[data-tab=build]');
    click('[data-action=unitKind][data-key=rack]');
    click('[data-yard-slot="8"]');
    click('[data-action=rotateGhost]');
    click('[data-action=placeUnit]');
    const before=read();
    confirm(before.game.systems[before.game.room].units.some(u=>u.slot===8&&u.rotation===1),'Стойка или её поворот не сохранились');
    click('[data-action=journal]');
    const oldInput=document.querySelector('#import-file');
    const invalid=new DataTransfer();
    invalid.items.add(new File(['{}'],'broken.json',{type:'application/json'}));
    oldInput.files=invalid.files;
    oldInput.dispatchEvent(new Event('change'));
    await wait(160);
    confirm(read().game.cash===before.game.cash,'Битый импорт повредил кассу');
    const files=new DataTransfer();
    files.items.add(new File([${literal(old)}],'legacy.json',{type:'application/json'}));
    oldInput.files=files.files;
    oldInput.dispatchEvent(new Event('change'));
    await wait(165);
    click('[data-action=applyImport]');
    confirm(read().version===2&&read().game.models[0].phase==='live','Импорт v1 не перенёс модель');
    confirm(!rackroomCheckErrors.length,rackroomCheckErrors.join('; '));
    sessionStorage.setItem('rackroom.geometry.check.resolution',standard+' → '+eco+' пикселей');
    sessionStorage.setItem('rackroom.geometry.check.phase','reload');
    location.reload();
  }catch(error){status.textContent=title+'НЕ ПРОШЛА: '+error.message;}
});
<\/script>`;
const isolated=html.replaceAll('rackroom.save.2',keys.current).replaceAll('rackroom.save.1',keys.old).replaceAll('rackroom.graphics.1',keys.settings);
await mkdir(dirname(destination),{recursive:true});
await writeFile(destination,isolated.replace('</head>',()=>bootstrap+'</head>').replace('</body>',()=>verification+'</body>'));
