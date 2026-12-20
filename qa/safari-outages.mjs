import {readFile,writeFile} from 'node:fs/promises';
import {newGame,dispatch,encode,decode,advance,offers} from '../sim.mjs';
import assert from 'node:assert/strict';

const [bundle,out]=process.argv.slice(2);
const act=(g,action,args={})=>assert.equal(dispatch(g,action,args),null);
const hall=(kinds)=>{
  const g=newGame();g.cash=4800;g.openingCash=4800;
  act(g,'hall');
  for(const [slot,kind] of kinds.entries())act(g,'build',{kind,slot});
  return g;
};
const racks=g=>g.systems[1].units[0].id;
const grid=hall(['rack','feed','cool','net','ups','ups']);
act(grid,'buy',{kind:'gpu-used',rack:racks(grid),u:0});act(grid,'mode',{mode:'mine',id:1});
grid.hour=248.75;
const cool=hall(['rack','feed','cool','net']);
for(let i=0;i<3;i++){act(cool,'buy',{kind:'asic',rack:racks(cool),u:i*4});act(cool,'mode',{mode:'mine',id:i+1});}
cool.hour=116.75;
const net=hall(['rack','feed','cool','net']);
for(let i=0;i<3;i++)act(net,'buy',{kind:'gpu-used',rack:racks(net),u:i*4});
act(net,'train',{key:'text',quality:'standard',ids:[1]});advance(net,35);
act(net,'deploy',{modelId:net.models[0].id,ids:[1]});net.hour=164.75;
act(net,'contract',{offerId:offers(net).find(o=>o.key==='gpu').id,ids:[2]});
act(net,'train',{key:'text',quality:'standard',ids:[3]});
const key='rackroom.outage.acceptance.2';
const fixture=Object.fromEntries(Object.entries({grid,cool,net}).map(([name,g])=>[name,encode(g)]));
for(const [name,data] of Object.entries(fixture)){try{decode(data);}catch(error){throw new Error(name+': '+error.message);}}
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const first=`
<script>
  localStorage.setItem(${json(key)},${json(fixture.grid)});
  const clock={time:0,pump:null,errors:[]};
  const real=performance.now.bind(performance), interval=window.setInterval.bind(window);
  Object.defineProperty(performance,'now',{value:()=>clock.time||real()});
  clock.time=real();
  window.setInterval=(cb,ms,...args)=>{
    if(ms===125&&!clock.pump){clock.pump=()=>cb(...args);return 123456;}
    return interval(cb,ms,...args);
  };
  window.qaClock=clock;
  addEventListener('error',e=>clock.errors.push(e.message));
  addEventListener('unhandledrejection',e=>clock.errors.push(String(e.reason)));
</script>`;
const runner=`
<script>
addEventListener('load',async()=>{
  document.title='Rackroom Safari: аварии';
  const bar=document.createElement('p');bar.setAttribute('role','status');
  bar.style.cssText='position:fixed;left:8px;top:82px;z-index:500;background:#1a2225;color:white;padding:8px;font:14px system-ui';
  document.body.append(bar);
  const qa=window.qaClock, cases=${json(fixture)};
  const read=()=>JSON.parse(localStorage.getItem(${json(key)})).game;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const assert=(fact,label)=>{if(!fact)throw Error(label);};
  const click=selector=>{
    const button=document.querySelector(selector);
    assert(button&&!button.disabled,'Нет команды '+selector);
    button.click();
  };
  const button=action=>click('[data-action='+action+']');
  const speed=n=>click('[data-speed="'+n+'"]');
  const step=(hours)=>{
    speed(4);
    for(let i=0;i<Math.round(hours*8);i++){qa.time+=312.5;qa.pump();}
    speed(0);
    for(let i=0;i<10;i++){qa.time+=312.5;qa.pump();}
    return read();
  };
  const finance=g=>assert(Math.abs(g.cash-(g.openingCash+g.totals.revenue-g.totals.costs))<1e-6,'Баланс и обороты кассы не сходятся');
  const apply=async payload=>{
    button('journal');
    const transfer=new DataTransfer();
    transfer.items.add(new File([payload],'scenario.json',{type:'application/json'}));
    const input=document.querySelector('#import-file');
    input.files=transfer.files;
    input.dispatchEvent(new Event('change'));
    for(let i=0;i<20&&!document.querySelector('[data-action=applyImport]');i++)await wait(30);
    const notice=document.querySelector('#dialog-body .notice');
    assert(!notice||document.querySelector('[data-action=applyImport]'),notice?.textContent);
    button('applyImport');
  };
  try{
    bar.textContent='Safari: испытание аварий';
    assert(qa.pump,'Игровые часы не перехвачены');
    speed(0);
    let g=step(.5);
    assert(g.systems[1].backups[0]>4,'ИБП не удержал резерв при отключении');
    click('[data-tab=build]');click('[data-yard-slot="4"]');
    window.confirm=()=>true;
    const beforeSale=g.cash;
    button('sellUnit');
    g=read();
    assert(g.systems[1].backups[0]<=4,'Проданный резерв остался доступен');
    assert(Math.abs(g.cash-beforeSale-72)<1e-6,'Продажа ИБП не отражена в кассе');
    const losing=step(4);
    assert(losing.systems[1].backups[0]===0,'Резерв не исчерпался');
    assert(step(.25).alt===losing.alt,'GPU продолжил майнинг без питания');
    g=step(1);
    assert(g.systems[1].backups[0]>0,'ИБП не заряжается после восстановления');
    await apply(cases.cool);
    g=step(1.75);
    assert(g.rigs.every(r=>r.tripped),'Перегретые ASIC не остановились');
    const halted=g.btc;
    g=step(6);
    assert(g.rigs.every(r=>!r.tripped)&&g.btc>halted,'ASIC не возобновили добычу');
    await apply(cases.net);
    g=step(.5);
    const requests=g.models[0].requests, work=g.models[1].work, out=g.contracts[0].down;
    const disrupted=step(1);
    assert(disrupted.models[0].requests===requests&&disrupted.models[1].work>work,'API и локальное обучение во время сбоя ведут себя неверно');
    assert(disrupted.contracts[0].down>out,'Не учтён простой аренды');
    g=step(2);
    assert(g.models[0].requests>requests,'API не возобновился');
    finance(g);
    assert(!qa.errors.length,qa.errors.join('; '));
    bar.textContent='Проверка аварий Safari: ПРОШЛА. ИБП, перегрев ASIC, сеть, API и обучение, SLA и продажа ИБП.';
  }catch(error){bar.textContent='Проверка аварий Safari: НЕ ПРОШЛА: '+error.message;}
  finally{qa.time=0;}
});
</script>`;
const html=(await readFile(bundle,'utf8')).replaceAll('rackroom.save.2',key)
  .replaceAll('rackroom.save.1','rackroom.outage.acceptance.1')
  .replaceAll('rackroom.graphics.1','rackroom.outage.acceptance.graphics');
await writeFile(out,html.replace('</head>',()=>first+'</head>').replace('</body>',()=>runner+'</body>'));
