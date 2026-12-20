import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {newGame,dispatch,encode,advance} from '../sim.mjs';
function act(g,a,p={}){assert.equal(dispatch(g,a,p),null);}
const g=newGame();g.cash=7800;g.openingCash=7800;
for(let i=0;i<2;i++){
  act(g,i?'expand':'hall');
  for(const [slot,kind] of ['rack','feed','cool','net','ups','rack'].entries())act(g,'build',{kind,slot});
  const rack=g.systems[g.room].units[0].id;
  act(g,'buy',{kind:'gpu-used',rack,u:0});
  act(g,'buy',{kind:'asic',rack,u:4});
  act(g,'mode',{mode:'mine',id:g.nextId-1});
}
advance(g,3);
const url=process.env.QA_URL??new URL('../dist/Rackroom.html',import.meta.url).href;
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:980,height:710},offline:true});
const errors=[];
page.on('pageerror',err=>errors.push(String(err)));
const cdp=await page.context().newCDPSession(page);
try{
  await cdp.send('Performance.enable');
  await cdp.send('HeapProfiler.enable');
  await page.addInitScript(saved=>localStorage.setItem('rackroom.save.2',saved),encode(g));
  await page.goto(url);await page.locator('canvas').waitFor();
  await page.locator('[data-speed="0"]').click();
  await page.locator('[data-action=eco]').click();
  const cycle=async n=>{
    await page.evaluate(async count=>{
      const wait=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      for(let i=0;i<count;i++){
        document.querySelector('[data-room="'+(i%2+1)+'"]').click();
        document.querySelector('[data-view="'+['normal','heat','mode','infra'][i%4]+'"]').click();
        document.querySelector('[data-tab=system]').click();
        await wait();
      }
    },n);
  };
  const measure=async()=>{
    await cdp.send('HeapProfiler.collectGarbage');
    const {metrics}=await cdp.send('Performance.getMetrics');
    return Object.fromEntries(metrics.filter(m=>['JSHeapUsedSize','Nodes','LayoutCount'].includes(m.name)).map(m=>[m.name,m.value]));
  };
  await cycle(24);
  const a=await measure();
  await cycle(120);
  const b=await measure();
  assert.ok(b.JSHeapUsedSize<a.JSHeapUsedSize+8*1024*1024,'Retained heap grew by over 8 MiB');
  assert.ok(b.Nodes<a.Nodes+350,'Retained DOM grew by over 350 nodes');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({warm:a,after120:b,note:'Retained JS heap after GC in an isolated Chrome fixture; not browser, GPU or system memory.'},null,2));
}finally{await browser.close();}
