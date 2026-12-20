import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir, writeFile, readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {advance, dispatch, encode, decode} from '../sim.mjs';
import {maintenanceFixture} from './maintenance-fixture.mjs';

const [bundle='dist/Rackroom.html',output='/tmp/rackroom15/maintenance']=process.argv.slice(2);
await mkdir(output,{recursive:true});
const g=maintenanceFixture();
assert.equal(g.contracts.length,1);
g.contracts[0].offer={...g.contracts[0].offer,hours:6,sla:.86};
const legacy=encode(g);
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const results=[];
try{
  for(const plan of ['preventive','defer']){
    const seed=decode(legacy);
    for(const id of [1,3]){
      seed.maintenance??={parts:{fan:0,psu:0,drive:0},wear:{},jobs:[],history:[]};
      seed.maintenance.wear[id]={fan:.17,psu:100,drive:100};
    }
    const context=await b.newContext({viewport:{width:1460,height:940},offline:true});
    const p=await context.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    await p.addInitScript(seed=>{
      if(!sessionStorage.getItem('rackroom-qa-seeded')){
        localStorage.setItem('rackroom.save.2',seed);
        sessionStorage.setItem('rackroom-qa-seeded','true');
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
    },encode(seed));
    await p.goto(pathToFileURL(bundle).href);
    const click=selector=>p.locator(selector).click({timeout:5000});
    const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rackroom.save.2')).game);
    const tick=async hours=>{
      await click('[data-speed="4"]');await p.evaluate(n=>window.qaAdvance(n),Math.round(hours*8));
      await click('[data-speed="0"]');await p.evaluate(()=>window.qaAdvance(10));return read();
    };
    const open=async()=>{await click('[data-speed="0"]');await click('[data-tab=system]');await click('[data-key=maintenance]');};
    await open();
    await click('[data-action=maintenanceSelect][data-key="1"]');
    if(plan==='preventive'){
      await click('[data-action=buyPart][data-key=fan]');
      await p.locator('#maintenance-spare').selectOption('2');
      await p.getByText('Ожидаемый простой',{exact:true}).scrollIntoViewIfNeeded();
      await p.screenshot({path:output+'/maintenance-plan.jpg',quality:90});
      await click('[data-action=scheduleMaintenance]');
      await click('[data-action=maintenanceSelect][data-key="3"]');
      await click('[data-action=buyPart][data-key=fan]');
      await p.locator('#maintenance-spare').selectOption('4');
      await click('[data-action=scheduleMaintenance]');
      await tick(.25);
      await p.reload();await open();
      assert.equal((await read()).maintenance.jobs.length,2);
      await p.getByText('Накопленный простой',{exact:true}).scrollIntoViewIfNeeded();
      await p.screenshot({path:output+'/maintenance-in-progress.jpg',quality:90});
    }
    const after=await tick(plan==='preventive'?7.75:8);
    assert.ok(Math.abs(after.cash-(after.openingCash+after.totals.revenue-after.totals.costs))<1e-6);
    assert.deepEqual(errors,[]);
    const api=after.models[0];
    results.push({plan,cash:after.cash,requests:api.requests-seed.models[0].requests,penalty:after.operations.rental.penalty,
      assigned:api.ids,events:after.maintenance.history,failures:after.maintenance.failures});
    const title=plan==='preventive'?'Завершённые работы':'Внеплановые отказы';
    await p.getByRole('heading',{name:title,exact:true}).scrollIntoViewIfNeeded();
    await p.screenshot({path:output+(plan==='preventive'?'/maintenance-report.jpg':'/maintenance-deferred.jpg'),quality:90});
    await context.close();
  }
  assert.deepEqual(results[0].assigned,[2]);
  assert.ok(results[0].requests>results[1].requests);
  assert.ok(results[0].penalty<results[1].penalty);
  assert.ok(results[1].failures.some(f=>f.ownerKind==='contract'&&f.penalty>0&&f.serviceDown>0));
  await writeFile(output+'/results.json',JSON.stringify({browser:b.version(),results},null,2));
  console.log(JSON.stringify(results));
}finally{await b.close();}
