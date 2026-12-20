import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {newGame,dispatch,encode,advance} from '../sim.mjs';
const [bundle,out,kind='after',loaded='/tmp/rackroom16/base/loaded-hall.json']=process.argv.slice(2);
await mkdir(out,{recursive:true});
const home=newGame({start:'bedroom'}),garage=newGame();
garage.cash=garage.openingCash=4000;
for(const slot of [0,1,3]){
  assert.equal(dispatch(garage,'buy',{kind:slot===1?'gpu-efficient':'gpu-used',slot}),null);
  assert.equal(dispatch(garage,'mode',{mode:'mine',id:garage.nextId-1}),null);
}
advance(garage,3);
const seeds={home:encode(home),garage:encode(garage),hall:await readFile(loaded,'utf8')};
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const errors=[],requests=[];
try{
  for(const [name,seed] of Object.entries(seeds)){
    const c=await b.newContext({viewport:{width:1460,height:940},offline:true});
    const p=await c.newPage();
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url());});
    await p.addInitScript(saved=>localStorage.setItem('rackroom.save.2',saved),seed);
    await p.goto(pathToFileURL(bundle).href);
    const click=selector=>p.locator(selector).click({timeout:4000});
    const snap=label=>p.screenshot({path:out+'/'+label+'.jpg',quality:90});
    await click('[data-speed="0"]');
    await p.locator('canvas').waitFor();
    await snap(name);
    if(name==='hall'){
      await click('[data-view=heat]');await snap('heat');
      await click('[data-view=infra]');await snap('power');
      await click('[data-view=normal]');
      await click('[data-yard-slot="0"]');await click('[data-action=rackShop]');
      await click('[data-action=inspect]');await snap('rack');
      if(kind==='after'){
        await click('[data-action=inspectRear]');await snap('rack-back');
        await click('[data-action=camera]');
        for(const view of ['airflow','network'])await click('[data-view='+view+']');
        const panel=p.locator('#panel'), width=await p.locator('canvas').evaluate(e=>e.clientWidth);
        await click('[data-action=toggleInspector]');
        await p.waitForTimeout(300);
        assert.ok(await p.locator('canvas').evaluate(e=>e.clientWidth)>width);
        assert.ok(!(await panel.isVisible()));
        await click('[data-action=toggleInspector]');
        await click('[data-action=walk]');
        assert.equal(await p.locator('[data-action=walk]').getAttribute('aria-pressed'),'true');
        await p.keyboard.press('Escape');
        await p.setViewportSize({width:1920,height:1080});
        await click('[data-tab=system]');await snap('full-hd');
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      }
    }
    await c.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  await writeFile(out+'/evidence.json',JSON.stringify({browser:b.version(),offline:true,requests,errors},null,2));
}finally{await b.close();}
