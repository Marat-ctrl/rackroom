import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {newGame,dispatch,encode,advance} from '../sim.mjs';
function act(g,a,p={}){assert.equal(dispatch(g,a,p),null);}
const g=newGame();g.cash=6000;g.openingCash=6000;act(g,'hall');
for(const [slot,kind] of ['rack','rack','cool','feed','net','ups','rack','rack'].entries())act(g,'build',{kind,slot});
const spots=g.systems[g.room].units.filter(u=>u.kind==='rack');
for(const r of spots){
  act(g,'buy',{kind:'gpu-used',rack:r.id,u:0});
  act(g,'buy',{kind:'asic',rack:r.id,u:4});
}
act(g,'mode',{mode:'mine',id:1});
advance(g,1);
const url=new URL('../dist/Rackroom.html',import.meta.url).href;
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1060,height:720},deviceScaleFactor:2,offline:true});
const errors=[];
page.on('pageerror',err=>errors.push(String(err)));
page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
try{
  await page.addInitScript(text=>{
    if(!localStorage.getItem('rackroom.save.2'))localStorage.setItem('rackroom.save.2',text);
    window.qaGpu={draws:0,triangles:0,frames:0};
    for(const [name,count,instances] of [['drawElements',1,-1],['drawArrays',2,-1],['drawElementsInstanced',1,4],['drawArraysInstanced',2,3]]){
      const base=WebGL2RenderingContext.prototype[name];
      WebGL2RenderingContext.prototype[name]=function(...args){
        window.qaGpu.draws++;
        if(args[0]===this.TRIANGLES)window.qaGpu.triangles+=args[count]*(instances<0?1:args[instances])/3;
        return base.apply(this,args);
      };
    }
  },encode(g));
  await page.goto(url);await page.locator('canvas').waitFor();
  await page.locator('[data-speed="0"]').click();
  await page.waitForTimeout(1000);
  const measure=async()=>{
    await page.evaluate(()=>{window.qaGpu.draws=0;window.qaGpu.triangles=0;});
    await page.locator('[data-action=camera]').click();
    await page.waitForTimeout(850);
    return page.evaluate(()=>{
      const c=document.querySelector('canvas');return {...window.qaGpu,pixels:c.width*c.height,aspect:c.width/c.height};
    });
  };
  const full=await measure();
  await page.locator('[data-action=eco]').click();
  await page.waitForTimeout(650);
  const eco=await measure();
  assert.ok(full.pixels>eco.pixels*1.8);
  assert.ok(full.triangles>0&&eco.triangles>0);
  await page.evaluate(()=>{window.qaGpu.draws=0;});
  await page.waitForTimeout(1500);
  assert.ok(await page.evaluate(()=>window.qaGpu.draws)<=1,'Stable paused camera avoids repeated draw calls');
  await page.locator('[data-action=inside]').click();
  await page.waitForTimeout(500);
  await page.locator('[data-action=inspect]').click();
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({standardPixels:full.pixels,ecoPixels:eco.pixels,
    reduction:100*(1-eco.pixels/full.pixels),note:'Same hall and CSS viewport. Offline. Idle paused camera stops drawing; not an FPS, CPU, or RAM measurement.'},null,2));
}finally{await browser.close();}
