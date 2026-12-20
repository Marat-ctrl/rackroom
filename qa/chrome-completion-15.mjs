import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {advance, dispatch, encode, decode, newGame} from '../sim.mjs';
import {maintenanceFixture} from './maintenance-fixture.mjs';

const [bundle='dist/Rackroom.html', output='/tmp/rackroom15/acceptance', legacyFile]=process.argv.slice(2);
await mkdir(output,{recursive:true});
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const urls=[];
const results={browser:b.version()};
const path=pathToFileURL(bundle).href;
async function session(seed){
  const c=await b.newContext({viewport:{width:1460,height:940},offline:true});
  const p=await c.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))urls.push(req.url());});
  await p.addInitScript(seed=>{
    if(!sessionStorage.getItem('qa-created')){
      localStorage.setItem('rackroom.save.2',seed);
      sessionStorage.setItem('qa-created','1');
    }
    let clock=performance.now(), pump=null;
    Object.defineProperty(document,'hidden',{value:false});
    Object.defineProperty(performance,'now',{value:()=>clock});
    const native=setInterval.bind(window);
    window.setInterval=(cb,ms,...args)=>{
      if(ms===125&&!pump){pump=()=>cb(...args);return 123456;}
      return native(cb,ms,...args);
    };
    window.qaAdvance=steps=>{for(let i=0;i<steps;i++){clock+=312.5;pump();}};
  },seed);
  await p.goto(path);
  const click=selector=>p.locator(selector).click({timeout:5000});
  const read=(key='rackroom.save.2')=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key);
  const tick=async hours=>{
    await click('[data-speed="4"]');await p.evaluate(n=>window.qaAdvance(n),Math.round(hours*8));
    await click('[data-speed="0"]');await p.evaluate(()=>window.qaAdvance(10));
  };
  const button=(action,key)=>click('[data-action="'+action+'"]'+(key===undefined?'':'[data-key="'+key+'"]'));
  const power=async()=>{await click('[data-tab=system]');await button('openPower')};
  const screenshot=name=>p.screenshot({path:output+'/'+name+'.jpg',quality:90});
  return {c,p,errors,click,button,read,tick,power,screenshot};
}
const act=(g,action,args={})=>assert.equal(dispatch(g,action,args),null);
const stableCash=g=>assert.ok(Math.abs(g.cash-(g.openingCash+g.totals.revenue-g.totals.costs))<1e-6);
try{
  const g=maintenanceFixture();
  const rack=g.rigs[0].rack;
  g.hour=68.5;
  const s=await session(encode(g));
  await s.click('[data-speed="0"]');
  await s.power();await s.button('setPowerMode');
  await s.p.locator('[data-power-rack="'+rack+'"]').selectOption('AB');
  await s.button('assignPowerRack',rack);
  await s.p.locator('[data-power-priority="model:1"]').fill('4');
  await s.button('setPowerPriority','model:1');
  await s.screenshot('power-before');
  await s.tick(1);
  assert.match(await s.p.locator('#panel').innerText(),/Контур отключён/);
  const afterFault=await s.read();
  assert.equal(afterFault.systems[1].electricalPower.routes[1].circuit,'B');
  await s.screenshot('power-a-fault');
  await s.p.locator('[data-power-limit=B]').fill('0.25');
  await s.button('setPowerLimit','B');
  await s.tick(.25);
  assert.equal((await s.read()).models[0].requests,afterFault.models[0].requests);
  await s.p.locator('[data-power-limit=B]').fill('');
  await s.button('setPowerLimit','B');
  await s.tick(4);
  const normal=await s.read();
  assert.equal(normal.systems[1].electricalPower.routes[1].circuit,'A');
  assert.ok(normal.models[0].requests>afterFault.models[0].requests);
  stableCash(normal);
  assert.deepEqual(s.errors,[]);
  await s.c.close();
  results.branch={faultRoute:'B',afterRecovery:'A',BOverload:true,priority:normal.systems[1].electricalPower.priorities['model:1']};

  const weak=maintenanceFixture();weak.hour=249;
  act(weak,'setPowerMode',{enabled:true,upsKWh:.04});
  act(weak,'assignPowerRack',{id:weak.rigs[0].rack,circuits:['A','B']});
  const full=await session(encode(weak));await full.click('[data-speed="0"]');await full.power();await full.button('installGenerator');
  await full.tick(.5);
  const empty=await full.read();
  assert.ok(empty.systems[1].electricalPower.upsKWh<.00001);
  await full.p.reload();await full.click('[data-speed="0"]');await full.power();
  assert.match(await full.p.locator('#panel').innerText(),/Запуск/);
  await full.tick(1.75);
  const diesel=await full.read();
  assert.ok(diesel.systems[1].electricalPower.generator.fuelLiters<6);
  assert.match(await full.p.locator('#panel').innerText(),/Источник сейчас\s+Генератор/);
  await full.screenshot('power-generator');
  stableCash(diesel);assert.deepEqual(full.errors,[]);
  await full.c.close();
  results.backup={upsAfterDraining:empty.systems[1].electricalPower.upsKWh,generatorFuel:diesel.systems[1].electricalPower.generator.fuelLiters};

  const {readFile}=await import('node:fs/promises');
  const main=legacyFile?await readFile(legacyFile,'utf8'):encode(maintenanceFixture());
  const mode=await session(main);
  await mode.click('[data-speed="0"]');await mode.click('[data-tab=system]');
  const initial=await mode.read();
  await mode.button('journal');
  await mode.p.locator('#import-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
  await mode.p.getByText('Файл не загружен.',{exact:false}).waitFor();
  assert.deepEqual(await mode.read(),initial);
  await mode.button('switchFromJournal');await mode.button('oldHallEnter');
  const scenarioKey='rackroom.scenario.old-hall.1';
  const original=await mode.read(scenarioKey);
  await mode.screenshot('old-hall-start');
  await mode.button('oldHallSchedule','on');
  await mode.click('[data-tab=system]');await mode.button('openDispatch');
  await mode.button('dispatchUp','rental');
  await mode.button('dispatchUp','rental');
  await mode.button('dispatchUp','rental');
  await mode.button('dispatchUp','rental');
  await mode.tick(28);
  const ending=await mode.read(scenarioKey);
  assert.equal(ending.scenario.status,'won');
  assert.equal(ending.scenario.penalty,0);
  assert.equal(ending.rigs.length,original.rigs.length);
  stableCash(ending);
  await mode.click('[data-tab=system]');await mode.button('switch','oldHall');
  await mode.screenshot('old-hall-result');
  mode.p.on('dialog',d=>d.accept());
  await mode.button('oldHallRestart');
  const reroute=await mode.read(scenarioKey);
  for(const id of reroute.scenario.minerRacks){
    const rack=reroute.systems[reroute.room].units.find(u=>u.id===id);
    await mode.click('[data-tab=build]');await mode.click('[data-yard-slot="'+rack.slot+'"]');await mode.button('routeUnit','1');
    await mode.power();
    await mode.p.locator('[data-power-rack="'+id+'"]').selectOption('B');
    await mode.button('assignPowerRack',id);
  }
  await mode.tick(28);
  const networkEnd=await mode.read(scenarioKey);
  assert.equal(networkEnd.scenario.status,'won');
  assert.equal(networkEnd.scenario.penalty,0);
  assert.equal(networkEnd.scenario.schedule.phase,'off');
  stableCash(networkEnd);
  await mode.click('[data-tab=system]');await mode.button('switch','oldHall');
  await mode.button('oldHallExit');
  assert.deepEqual(await mode.read(),initial);
  assert.deepEqual(mode.errors,[]);
  await mode.c.close();
  results.scenario={won:ending.scenario.status,paid:ending.scenario.paid,penalty:ending.scenario.penalty,downtime:ending.scenario.downtime,routeB:{paid:networkEnd.scenario.paid,penalty:networkEnd.scenario.penalty},oldSaveUnchanged:true};
  assert.deepEqual(urls,[]);
  await writeFile(output+'/results.json',JSON.stringify(results,null,2));
  console.log(JSON.stringify(results));
}finally{await b.close();}
