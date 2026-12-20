import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {decode,encode,newGame,dispatch,advance,offers,finance} from '../sim.mjs';
function act(g,a,p={}){assert.equal(dispatch(g,a,p),null);}
const g=newGame();g.cash=24000;g.openingCash=24000;
act(g,'buy',{kind:'gpu-used',slot:0});act(g,'mode',{mode:'mine',id:1});
for(let i=0;i<3;i++){
  act(g,i?'expand':'hall');
  for(const [slot,kind] of ['rack','feed','cool','net','ups','rack','cool','rack'].entries())act(g,'build',{kind,slot,rotation:slot>=5?2:0});
  const racks=g.systems[g.room].units.filter(u=>u.kind==='rack');
  for(const rack of racks){
    act(g,'buy',{kind:'gpu-used',rack:rack.id,u:0});
    act(g,'buy',{kind:'gpu-efficient',rack:rack.id,u:4});
    act(g,'buy',{kind:'gpu-server',rack:rack.id,u:8});
  }
  const hw=g.rigs.filter(r=>r.room===g.room);
  if(i===0){
    act(g,'train',{key:'text',quality:'standard',ids:[hw[0].id]});
    advance(g,36);
    act(g,'deploy',{modelId:g.models[0].id,ids:[hw[0].id]});
    act(g,'train',{key:'vision',quality:'clean',ids:[hw[1].id]});
  }
  if(i===1){
    const proposal=offers(g).find(o=>o.key==='colo');
    act(g,'contract',{offerId:proposal.id});
  }
  for(const gear of hw.slice(4,7))act(g,'mode',{mode:'mine',id:gear.id});
}
const url=process.env.QA_URL??new URL('../dist/Rackroom.html',import.meta.url).href;
const duration=Number(process.env.QA_SOAK_SECONDS??60);
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const page=await browser.newPage({viewport:{width:1140,height:770},offline:true});
const errors=[];
page.on('pageerror',err=>errors.push(String(err)));
page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
const read=()=>page.evaluate(()=>localStorage.getItem('rackroom.save.2'));
const click=(locator)=>page.locator(locator).first().click({timeout:4000});
try{
  await page.addInitScript(saved=>{if(!localStorage.getItem('rackroom.save.2'))localStorage.setItem('rackroom.save.2',saved);},encode(g));
  await page.goto(url);await page.locator('canvas').waitFor();
  await click('[data-action=eco]');
  await click('[data-speed="4"]');
  const start=performance.now(), startHour=g.hour;
  let checks=0,last;
  while((performance.now()-start)/1000<duration){
    if(checks){
      const selection=1+checks%3;
      await click('[data-room="'+selection+'"]');
      await click(['[data-view=normal]','[data-view=infra]','[data-view=heat]'][checks%3]);
      await click(checks%2?'[data-action=inside]':'[data-action=camera]');
      await click(checks%3?'[data-tab=system]':'[data-tab=finance]');
    }
    await new Promise(resolve=>setTimeout(resolve,Math.min(45000,duration*1000)));
    last=decode(await read());
    assert.equal(last.rooms,4);assert.equal(last.rigs.length,g.rigs.length);
    assert.ok(Math.abs(finance(last).cashDrift)<.01);
    assert.deepEqual(errors,[]);
    if(checks>1&&checks%5===0){
      const prior=last.hour;
      await page.reload();await page.locator('canvas').waitFor();
      assert.equal(await page.locator('[data-action=eco]').getAttribute('aria-pressed'),'true');
      assert.ok(decode(await read()).hour>=prior);
      await click('[data-speed="4"]');
    }
    checks++;
    console.log('Soak '+Math.round((performance.now()-start)/1000)+' s; day '+(1+Math.floor(last.hour/24))+'; '+last.rigs.length+' GPUs; check '+checks);
  }
  assert.ok(last.hour>startHour);
  console.log('Soak completed: '+checks+' checks, '+Math.round(last.hour-startHour)+' game hours, no browser errors or finance drift.');
}finally{await browser.close();}
