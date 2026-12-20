import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {newGame,dispatch,encode,advance,offers,enterpriseOffers,campaignStatus,roomLoad,finance} from '../sim.mjs';
const [url=new URL('../dist/Rackroom.html',import.meta.url).href, output='/tmp/rackroom14/campaign']=process.argv.slice(2);
await mkdir(output,{recursive:true});
const g=newGame({start:'bedroom'});
const act=(action,args={})=>assert.equal(dispatch(g,action,args),null);
act('buy',{kind:'gpu-used',slot:0});act('mode',{mode:'mine',id:1});
advance(g,4);act('swap');act('sellCoins');act('garage');
// Extra QA construction budget is reconciled as opening funds, not a reward or transaction.
g.cash+=12000;g.openingCash+=12000;
for(const a of ['hall','expand']){
  act(a);
  for(const [slot,kind] of ['rack','feed','cool','net','ups','rack'].entries())act('build',{kind,slot});
  act('setDispatchMode',{mode:'critical'});
}
act('room',{room:2});
const rack=g.systems[2].units[0].id;
act('buy',{kind:'gpu-used',rack,u:20});
act('mode',{mode:'mine',id:g.nextId-1});
advance(g,4);
const interim=encode(g);
g.hour=166;
const c=offers(g).find(o=>o.key==='gpu');
act('contract',{offerId:c.id,ids:[g.nextId-1]});
act('setDispatchMode',{mode:'critical'});
advance(g,3+c.hours);
const backup=enterpriseOffers(g).find(o=>o.key==='backup');
act('enterpriseSign',{offerId:backup.id,rooms:[2,3],ids:[]});
advance(g,backup.pilot.hours+.25);
const parent=g.enterprise.find(p=>p.id===backup.id);
assert.equal(parent.phase,'awaiting',JSON.stringify(parent));
act('enterpriseLaunch',{enterpriseId:parent.id,ids:[]});
advance(g,backup.production.hours+.25);
assert.equal(parent.phase,'complete',JSON.stringify(parent));
const state=campaignStatus(g);
assert.equal(state.unlocked,true,JSON.stringify(state));
const completed=encode(g);

const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const results=[];
try{
  for(const [name,seed] of [['midway',interim],['handover',completed]]){
    const c=await b.newContext({viewport:{width:1460,height:940},offline:true});
    const p=await c.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    await p.addInitScript(saved=>{
      localStorage.setItem('rackroom.save.2',saved);
      let clock=performance.now(), pump=null;
      Object.defineProperty(document,'hidden',{value:false});
      Object.defineProperty(performance,'now',{value:()=>clock});
      const native=setInterval.bind(window);
      window.setInterval=(cb,ms,...args)=>{
        if(ms===125&&!pump){pump=()=>cb(...args);return 123456;}
        return native(cb,ms,...args);
      };
      window.qaAdvance=steps=>{for(let i=0;i<steps;i++){clock+=312.5;pump();}};
      window.confirm=()=>true;
    },seed);
    await p.goto(url);
    const click=sel=>p.locator(sel).click({timeout:5000});
    const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rackroom.save.2')).game);
    const step=async hours=>{
      await click('[data-speed="4"]');await p.evaluate(n=>window.qaAdvance(n),Math.round(hours*8));
      await click('[data-speed="0"]');await p.evaluate(()=>window.qaAdvance(10));return read();
    };
    await click('[data-speed="0"]');await click('[data-tab=system]');await click('[data-action=switch][data-key=campaign]');
    const initial=await p.locator('#panel').innerText();
    assert.match(initial,/Путь оператора/);
    const checked=await p.locator('.campaign-step.done').count();assert.ok(checked>=2);
    await p.screenshot({path:output+'/'+name+'.jpg',type:'jpeg',quality:90});
    await click('[data-action=campaignToggle][data-key=off]');
    assert.equal(await p.locator('.campaign-step').count(),0);
    await click('[data-action=campaignToggle][data-key=on]');
    assert.equal(await p.locator('.campaign-step.done').count(),checked);
    if(name==='handover'){
      assert.match(initial,/резервное переключение/i);
      await click('[data-tab=rent]');await click('[data-action=switch][data-key=enterprise]');
      const late=enterpriseOffers(g).find(o=>o.key==='handover');
      await click('[data-action=enterpriseOffer][data-key="'+late.id+'"]');
      await click('[data-action=enterpriseSign]');
      let state=await step(late.pilot.hours+.25);
      assert.equal(state.enterprise.at(-1).phase,'awaiting');
      await click('[data-action=enterpriseLaunch][data-key="'+late.id+'"]');
      await click('[data-action=enterpriseHandover][data-key="'+late.id+'"]');
      state=await step(late.production.handoverHours+.25);
      assert.equal(state.enterprise.at(-1).handover.phase,'passed');
      await p.screenshot({path:output+'/handover-passed.jpg',type:'jpeg',quality:90});
      state=await step(late.production.hours);
      assert.equal(state.enterprise.at(-1).phase,'complete');
      assert.ok(Math.abs(finance(state).cashDrift)<1e-6);
      results.push({name,checked,paid:state.enterprise.at(-1).earned,handOver:true,reserved:roomLoad(state,3).reservedKw});
    }else results.push({name,checked});
    assert.deepEqual(errors,[]);
    await c.close();
  }
  await writeFile(output+'/campaign.json',JSON.stringify({results,browser:b.version()},null,2));
  console.log(JSON.stringify(results));
}finally{await b.close();}
