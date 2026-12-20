import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {newGame,dispatch,encode,advance,offers} from '../sim.mjs';
const [url=new URL('../dist/Rackroom.html',import.meta.url).href, output='/tmp/rackroom14/dispatch']=process.argv.slice(2);
await mkdir(output,{recursive:true});
const g=newGame();g.cash=7000;g.openingCash=7000;
const act=(action,args={})=>assert.equal(dispatch(g,action,args),null);
act('hall');
for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot});
const rack=g.systems[1].units[0].id;
for(const [u,kind] of [[0,'gpu-used'],[4,'gpu-efficient'],[8,'gpu-used'],[12,'gpu-used']])act('buy',{kind,rack,u});
act('train',{key:'text',quality:'standard',ids:[1]});
advance(g,36);act('deploy',{modelId:g.models[0].id,ids:[1]});
act('train',{key:'text',quality:'standard',ids:[2]});
act('mode',{mode:'mine',id:3});
g.hour=164.50;
const rental=offers(g).find(o=>o.key==='gpu');
if(rental?.gpus===1)act('contract',{offerId:rental.id,ids:[4]});
const seed=encode(g);
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const results=[];
try{
  for(const order of ['critical','api-first']){
    const context=await b.newContext({viewport:{width:1460,height:940},offline:true});
    const p=await context.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    await p.addInitScript(seed=>{
      localStorage.setItem('rackroom.save.2',seed);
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
    await p.goto(url);
    const click=selector=>p.locator(selector).click({timeout:5000});
    const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rackroom.save.2')).game);
    const timestep=async(h)=>{
      await click('[data-speed="4"]');await p.evaluate(n=>window.qaAdvance(n),Math.round(h*8));
      await click('[data-speed="0"]');await p.evaluate(()=>window.qaAdvance(10));return read();
    };
    await click('[data-speed="0"]');await click('[data-tab=system]');await click('[data-action=openDispatch]');
    if(order==='critical')await click('[data-action=dispatchMode][data-key=critical]');
    else{
      await click('[data-action=dispatchMode][data-key=manual]');
      let i=0;
      while(await p.locator('[data-action=dispatchUp][data-key=api]').isEnabled()&&i++<5)
        await click('[data-action=dispatchUp][data-key=api]');
    }
    const before=await read();
    if(order==='critical')await p.screenshot({path:output+'/dispatch-before.jpg',type:'jpeg',quality:90});
    const during=await timestep(1.50);
    const live=await p.locator('#panel').innerText();
    assert.match(live,/Ограничение сети|Пропускная способность/);
    if(order==='critical'){
      await p.locator('.dispatch-incident.live').scrollIntoViewIfNeeded();
      await p.screenshot({path:output+'/dispatch-during.jpg',type:'jpeg',quality:90});
    }
    const recovered=await timestep(6);
    assert.ok(recovered.models[1].work>before.models[1].work,'local training should continue');
    const after=await timestep(34);
    assert.ok(Math.abs(after.cash-(after.openingCash+after.totals.revenue-after.totals.costs))<1e-5);
    assert.deepEqual(errors,[]);
    const displayed=await p.locator('#panel').innerText();
    if(order==='critical'){
      await p.locator('.dispatch-report').first().scrollIntoViewIfNeeded();
      await p.screenshot({path:output+'/dispatch-after.jpg',type:'jpeg',quality:90});
    }
    results.push({order,requestsDuring:during.models[0].requests-before.models[0].requests,
      minedDuring:during.alt-before.alt,trainingDuring:during.models[1].work-before.models[1].work,
      rentalDownDuring:(during.contracts[0]?.down??0)-(before.contracts[0]?.down??0),cashDelta:after.cash-before.cash,settlementPenalty:after.operations.rental.penalty-before.operations.rental.penalty,renderedReport:displayed.split('Последние инциденты').at(-1)});
    await context.close();
  }
  assert.notDeepEqual([results[0].requestsDuring,results[0].rentalDownDuring],[results[1].requestsDuring,results[1].rentalDownDuring]);
  assert.equal(results[0].settlementPenalty,0);
  assert.ok(results[1].settlementPenalty>0);
  await writeFile(output+'/comparison.json',JSON.stringify({browser:b.version(),results},null,2));
  console.log(JSON.stringify(results,null,2));
}finally{await b.close();}
