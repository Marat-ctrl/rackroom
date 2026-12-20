import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {advance,decode,dispatch,encode,finance,newGame} from '../sim.mjs';
const [bundle,out='/tmp/rack25-contract-chrome']=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const results=[];
try{
  for(const plan of ['flexible','realtime']){
    const g=newGame();g.cash=g.openingCash=14000;
    const act=(type,args={})=>assert.equal(dispatch(g,type,args),null,type);
    act('hall');
    for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot});
    act('buy',{kind:'gpu-server',slot:0,u:0});
    if(plan==='realtime'){
      act('buy',{kind:'gpu-server',slot:0,u:8});
      act('providerOrder',{plan:'metro-8'});advance(g,7);
    }
    const c=await browser.newContext({viewport:{width:1510,height:940},offline:true,colorScheme:'dark'});
    const p=await c.newPage(),errors=[];
    p.on('pageerror',err=>errors.push(String(err)));
    p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
    await p.addInitScript(saved=>{
      if(!sessionStorage.getItem('qa25contract')){
        sessionStorage.setItem('qa25contract','1');localStorage.setItem('rackroom.save.2',saved);
      }
      let clock=performance.now(), pump=null;
      Object.defineProperty(performance,'now',{value:()=>clock});
      Object.defineProperty(document,'hidden',{value:false});
      const native=window.setInterval.bind(window);
      window.setInterval=(cb,ms,...a)=>{
        if(ms===125&&!pump){pump=()=>cb(...a);return 123456;}
        return native(cb,ms,...a);
      };
      globalThis.qaAdvance=count=>{for(let i=0;i<count;i++){clock+=312.5;pump();}};
    },encode(g));
    await p.goto(pathToFileURL(bundle).href);await p.locator('[data-front-action=continue]').click();
    const read=()=>p.evaluate(()=>localStorage.getItem('rackroom.save.2')).then(decode);
    const click=selector=>p.locator(selector).first().click({timeout:8000});
    const open=async()=>{
      await click('.tabs [data-tab=business]');await click('.business-home [data-tab=rent]');
      await click('[data-action=dayContractDesk],[data-action=switch][data-key=dayContract]');
    };
    const tick=async hours=>{
      await click('[data-speed="4"]');await p.evaluate(n=>window.qaAdvance(n),Math.round(hours*8));
      await click('[data-speed="0"]');await p.evaluate(()=>window.qaAdvance(11));
    };
    await click('[data-speed="0"]');await open();
    await p.locator('#day-contract-plan').selectOption(plan);
    await p.locator('[data-day-rig="1"]').check();
    if(plan==='realtime')await p.locator('[data-day-rig="2"]').check();
    await p.screenshot({path:out+'/'+plan+'-terms.jpg',quality:90});
    await click('[data-action=dayContractSign]');
    assert.equal((await read()).dayContract.plan,plan);
    await tick(9);
    const received=(await read()).dayContract;
    assert.ok(received.served>0);
    if(plan==='flexible')assert.ok(received.queue>0);
    else assert.equal(received.dropped,0);
    await tick(7);
    assert.ok(await p.getByText('GPU больше не закреплены',{exact:false}).count());
    if(plan==='flexible'){
      await click('#day-contract-report [data-action=switch][data-key=models]');
      await p.locator('#model-name').fill('Ночная смена');
      await p.locator('[data-gpu="1"]').check();
      await click('[data-action=train]');
      assert.equal((await read()).models[0].phase,'training');
      await open();
    }
    await tick(8);
    const save=await read(), r=save.dayContract;
    assert.equal(r.phase,'won');assert.equal(r.penalty,0);
    if(plan==='flexible')assert.equal(save.models[0].phase,'ready');
    assert.ok(Math.abs(finance(save).cashDrift)<1e-8);
    assert.equal(save.ledger.filter(x=>x.label==='Аренда: сутки API').length,1);
    await p.locator('#day-contract-report').scrollIntoViewIfNeeded();
    await p.screenshot({path:out+'/'+plan+'-report.jpg',quality:90});
    assert.deepEqual(errors,[]);
    results.push({plan,served:r.served,requested:r.requested,payout:r.payout,penalty:r.penalty,energy:r.energy,cost:r.energyCost,maxQueue:r.maxQueue});
    await c.close();
  }
  await writeFile(out+'/evidence.json',JSON.stringify({browser:browser.version(),offline:true,results},null,2));
  console.log(JSON.stringify(results));
}finally{await browser.close();}
