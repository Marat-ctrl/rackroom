import {readFile,writeFile} from 'node:fs/promises';
import {newGame,dispatch,encode,enterpriseOffers} from '../sim.mjs';
import assert from 'node:assert/strict';

const [bundle,out]=process.argv.slice(2);
const g=newGame();g.cash=13500;g.openingCash=13500;
const act=(action,args={})=>assert.equal(dispatch(g,action,args),null);
for(const [action,layout] of [['hall','long'],['expand','large']]){
  act(action,{layout});
  for(const [slot,kind] of ['rack','feed','cool','net','ups','rack'].entries())act('build',{kind,slot});
}
act('room',{room:1});
act('buy',{kind:'gpu-used',rack:g.systems[1].units[0].id,u:20});
assert.ok(enterpriseOffers(g).length);
const key='rackroom.enterprise.qa.2';
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const first=`
<script>
  localStorage.setItem(${json(key)},${json(encode(g))});
  const qa={errors:[],clock:null,now:0,cap:{},shot:null};
  window.enterpriseQA=qa;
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
  document.title='Rackroom Safari: проекты';
  const status=document.createElement('p');status.setAttribute('role','status');
  status.style.cssText='position:fixed;left:8px;top:82px;z-index:500;background:#1a2225;color:white;padding:8px;font:14px system-ui';
  status.textContent='Проекты Rackroom: проверяю';
  document.body.append(status);
  const qa=window.enterpriseQA, read=()=>JSON.parse(localStorage.getItem(${json(key)})).game;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const assert=(fact,label)=>{if(!fact)throw Error(label);};
  const click=sel=>{const b=document.querySelector(sel);assert(b&&!b.disabled,'Нет активной команды '+sel+' '+document.querySelector('#panel')?.textContent?.slice(-350));b.click();};
  const speed=n=>click('[data-speed="'+n+'"]');
  const room=n=>click('[data-room="'+n+'"]');
  const panel=()=>{click('[data-tab=rent]');click('[data-action=switch][data-key=enterprise]');};
  const step=h=>{
    speed(4);
    for(let i=0;i<Math.round(h*8);i++){qa.now+=312.5;qa.clock();}
    speed(0);
    for(let i=0;i<10;i++){qa.now+=312.5;qa.clock();}
    return read();
  };
  const seed=${json(encode(g))};
  const seedAgain=async()=>{
    click('[data-action=journal]');
    const transfer=new DataTransfer();transfer.items.add(new File([seed],'project.json',{type:'application/json'}));
    const input=document.querySelector('#import-file');input.files=transfer.files;input.dispatchEvent(new Event('change'));
    for(let i=0;i<30&&!document.querySelector('[data-action=applyImport]');i++)await wait(40);
    click('[data-action=applyImport]');
  };
  const take=async label=>{qa.shot=label;click('[data-view=infra]');click('[data-action=camera]');await wait(220);};
  const finance=g=>assert(Math.abs(g.cash-(g.openingCash+g.totals.revenue-g.totals.costs))<1e-6,'Касса не сходится');
  async function lifecycle(failure){
    speed(0);panel();
    click('[data-action=enterpriseSign]');
    let state=read(), project=state.enterprise.at(-1), id=project.id;
    assert(project.phase==='pilot'&&state.contracts.filter(c=>c.enterpriseId===id).length===1,'Не выделен первый зал');
    state=step(project.offer.pilot.hours+.25);project=state.enterprise.find(x=>x.id===id);
    assert(project.phase==='awaiting'&&project.earned>0,'Пилот не выплатил первый транш, фаза '+project.phase);
    click('[data-action=enterpriseLaunch][data-key="'+id+'"]');
    state=read();project=state.enterprise.find(x=>x.id===id);
    assert(project.phase==='production'&&state.contracts.filter(c=>c.enterpriseId===id).length===2,'Второй зал не зарезервирован');
    if(!failure)await take('two-rooms');
    if(failure){
      room(2);click('[data-tab=system]');click('[data-action=power]');
      step(3);
      click('[data-action=power]');
    }
    state=step(project.offer.production.hours+.25);
    project=state.enterprise.find(x=>x.id===id);
    assert(!state.contracts.some(c=>c.enterpriseId===id),'Договор не освободил резерв');
    assert(project.earned>project.offer.pilot.pay,'Нет второй выплаты');
    assert(failure?project.penalties>0:project.penalties===0,'Штраф не соответствует простою');
    finance(state);
    return {earned:project.earned,penalties:project.penalties,phase:project.phase};
  }
  let full=null,interrupted=null;
  try{
    full=await lifecycle(false);
    await seedAgain();
    interrupted=await lifecycle(true);
    assert(!qa.errors.length,qa.errors.join('; '));
    status.textContent='Проекты Rackroom: ПРОШЛИ. Пилот, два зала, освобождение резерва, выплата '+full.earned+' $, штраф '+interrupted.penalties+' $.';
  }catch(error){status.textContent='Проекты Rackroom: НЕ ПРОШЛИ: '+error.message;}
  finally{qa.now=0;}
  if(location.hostname==='127.0.0.1')await fetch('/enterprise-result',{method:'POST',body:JSON.stringify({result:status.textContent,full,interrupted,userAgent:navigator.userAgent,canvases:qa.cap})});
});
</script>`;
const html=(await readFile(bundle,'utf8')).replaceAll('rackroom.save.2',key).replaceAll('rackroom.save.1','rackroom.enterprise.qa.1').replaceAll('rackroom.graphics.1','rackroom.enterprise.qa.graphics');
await writeFile(out,html.replace('</head>',()=>first+'</head>').replace('</body>',()=>test+'</body>'));
