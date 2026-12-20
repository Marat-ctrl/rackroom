import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {newGame,dispatch,encode,decode,advance,finance} from '../sim.mjs';
const [bundle,out]=process.argv.slice(2);
const g=newGame();
g.cash=g.openingCash=320000;g.marks.sold=g.marks.mined=true;
const act=(cmd,args={})=>assert.equal(dispatch(g,cmd,args),null);
for(let hall=0;hall<4;hall++){
  act(hall?'expand':'hall',{layout:'large'});
  for(const [index,kind] of ['feed','feed','cool','cool','net','ups'].entries())act('build',{kind,slot:10+index,
    ...kind==='feed'?{variant:'feed-high'}:kind==='cool'?{variant:'cool-row'}:{}});
  for(let slot=0;slot<10;slot++){
    act('build',{kind:'rack',slot,rotation:slot>=5?2:0});
    const rack=g.systems[g.room].units.find(u=>u.slot===slot);
    for(const [u,kind] of [[0,'gpu-inference'],[6,'gpu-compact'],[8,'gpu-compact'],[10,'gpu-compact']])act('buy',{kind,rack:rack.id,u});
    act('mode',{id:g.nextId-1,mode:'mine'});
  }
  act('setPowerMode',{enabled:true});
}
assert.equal(g.rigs.length,160);
const origin=encode(g);
const trial=decode(origin);
advance(trial,168);
assert.ok(decode(encode(trial)));
assert.ok(Math.abs(finance(trial).cashDrift)<1e-5);
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const result={browser:b.version(),hardware:g.rigs.length,halls:4,simulatedHours:168,modes:{}};
try{
  const c=await b.newContext({viewport:{width:1710,height:1021},deviceScaleFactor:2,offline:true});
  const p=await c.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  await p.addInitScript(saved=>{
    localStorage.setItem('rackroom.save.2',saved);
    let draws=0,frames=[];
    const native=WebGL2RenderingContext.prototype.drawElementsInstanced;
    WebGL2RenderingContext.prototype.drawElementsInstanced=function(...args){draws++;return native.apply(this,args);};
    const raf=requestAnimationFrame.bind(globalThis);
    globalThis.requestAnimationFrame=cb=>raf(time=>{
      const before=draws;cb(time);if(draws>before)frames.push(time);
    });
    globalThis.qaStart=()=>{frames=[];};
    globalThis.qaFrames=()=>frames;
  },origin);
  await p.goto(pathToFileURL(bundle).href);
  await p.locator('[data-speed="0"]').click();
  const canvas=p.locator('canvas');
  const box=await canvas.boundingBox();
  assert.ok(box);
  result.renderer=await canvas.evaluate(e=>{
    const gl=e.getContext('webgl2'),x=gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(x?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
  });
  const rounded=x=>Math.round(x*100)/100;
  for(const mode of ['normal','eco']){
    if(mode==='eco')await p.locator('[data-action=eco]').click();
    await p.locator('[data-action=camera]').click();await p.waitForTimeout(600);
    const x=box.x+box.width*.62,y=box.y+box.height*.52;
    await p.mouse.move(x,y);await p.mouse.down();
    await p.evaluate(()=>qaStart());
    for(let i=1;i<=29;i++){
      await p.mouse.move(x+Math.sin(i*.18)*100,y+Math.cos(i*.19)*35);
      await p.waitForTimeout(76);
    }
    await p.mouse.up();
    const frames=await p.evaluate(()=>qaFrames());
    const series=frames.slice(1).map((t,i)=>t-frames[i]).sort((a,b)=>a-b);
    assert.ok(series.length>=25);
    result.modes[mode]={frames:frames.length,durationMs:rounded(frames.at(-1)-frames[0]),fps:rounded((frames.length-1)*1000/(frames.at(-1)-frames[0])),
      p50:rounded(series[Math.ceil(series.length*.50)-1]),p95:rounded(series[Math.ceil(series.length*.95)-1])};
  }
  assert.deepEqual(errors,[]);
  await writeFile(out,JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
}finally{await b.close();}
