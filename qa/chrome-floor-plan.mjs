import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {newGame,dispatch,encode,decode,previewFloorPlan,rackAirflow,finance} from '../sim.mjs';
const [url=new URL('../dist/Rackroom.html',import.meta.url).href, output='/tmp/rackroom14/plan-check']=process.argv.slice(2);
await mkdir(output,{recursive:true});
const g=newGame();g.cash=8000;g.openingCash=8000;
const act=(action,args={})=>assert.equal(dispatch(g,action,args),null);
act('hall');
for(const [kind,slot] of [['rack',0],['rack',4],['feed',1],['cool',8],['net',3]])act('build',{kind,slot});
const [sink,source]=g.systems[1].units;
for(const [rack,u] of [[sink.id,0],[source.id,0],[source.id,8],[source.id,16]]){
  act('buy',{kind:'gpu-server',rack,u});act('mode',{mode:'mine',id:g.nextId-1});
}
const beforeAir=rackAirflow(g).rows.find(row=>row.id===sink.id);
const draft={type:'vent',row:0,column:0,vent:'supply'};
const predicted=previewFloorPlan(g,draft);
assert.equal(predicted.error,null,predicted.error);
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const context=await b.newContext({viewport:{width:1460,height:940},offline:true});
const p=await context.newPage(),errors=[];
p.on('pageerror',e=>errors.push(String(e)));
try{
  await p.addInitScript(saved=>localStorage.setItem('rackroom.save.2',saved),encode(g));
  await p.goto(url);
  const click=selector=>p.locator(selector).click({timeout:5000});
  const read=()=>p.evaluate(()=>localStorage.getItem('rackroom.save.2')).then(decode);
  await click('[data-speed="0"]');await click('[data-action=openFloorPlan]');
  assert.match(await p.locator('#panel').innerText(),/План площадки/);
  await p.screenshot({path:output+'/plan-before.jpg',type:'jpeg',quality:90});
  await click('[data-action=planSlot][data-key="0"]');
  await click('[data-action=planChoice][data-key=aisle]');
  assert.ok(await p.locator('[data-action=planApply]').isDisabled(),'Must not turn fitted rack into aisle');
  await click('[data-action=planSlot][data-key="9"]');await click('[data-action=planChoice][data-key=aisle]');
  await click('[data-action=planApply]');
  assert.equal((await read()).systems[1].floorPlan.roles[9],'aisle');
  await click('[data-action=planVent][data-key="0:0"]');await click('[data-action=planChoice][data-key=supply]');
  await click('[data-action=planApply]');
  const final=await read();
  assert.equal(final.systems[1].floorPlan.vents['0:0'],'supply');
  assert.equal(final.rigs.length,g.rigs.length);
  assert.equal(g.cash-final.cash,predicted.price);
  assert.ok(Math.abs(finance(final).cashDrift)<1e-8);
  const actual=rackAirflow(final).rows.find(row=>row.id===sink.id);
  assert.notEqual(beforeAir.inlet,actual.inlet,'A ventilation edit must affect measured layout, not only overlay');
  await p.screenshot({path:output+'/plan-after.jpg',type:'jpeg',quality:90});
  await click('[data-action=switch][data-key=build]');
  await click('[data-action=unitKind][data-key=rack]');await click('[data-yard-slot="9"]');
  assert.ok(await p.locator('[data-action=placeUnit]').isDisabled(),'Aisle must stay clear of build');
  await click('[data-action=cancelPlace]');
  await click('[data-action=walk]');
  assert.equal(await p.locator('[data-action=walk]').getAttribute('aria-pressed'),'true');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('[data-action=walk]').getAttribute('aria-pressed'),'false');
  assert.deepEqual(errors,[]);
  const summary={price:predicted.price,before:beforeAir.inlet,after:actual.inlet,roomLayout:final.systems[1].layout,browser:b.version()};
  await writeFile(output+'/floor-plan.json',JSON.stringify(summary,null,2));console.log(JSON.stringify(summary));
}finally{await b.close();}
