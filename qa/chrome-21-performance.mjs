import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const [before,after,fixture,out]=process.argv.slice(2);
const seed=await readFile(fixture,'utf8');
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const data={browser:b.version(),viewport:[1710,1021],dpr:2,rows:[]};
try{
  for(const [name,bundle,mode] of [['2.0',before,'glass'],['2.1',after,'glass'],['2.1',after,'preview']]){
    const c=await b.newContext({viewport:{width:1710,height:1021},deviceScaleFactor:2,offline:true});
    const p=await c.newPage(),errors=[];
    p.on('pageerror',err=>errors.push(String(err)));
    await p.addInitScript(saved=>{
      localStorage.setItem('rackroom.save.2',saved);
      let calls=0,times=[];
      const render=WebGL2RenderingContext.prototype.drawElementsInstanced;
      WebGL2RenderingContext.prototype.drawElementsInstanced=function(...args){calls++;return render.apply(this,args);};
      const raf=requestAnimationFrame.bind(globalThis);
      globalThis.requestAnimationFrame=cb=>raf(time=>{
        const before=calls;cb(time);if(calls>before)times.push(time);
      });
      globalThis.qaStart=()=>{times=[];};
      globalThis.qaTimes=()=>times;
    },seed);
    await p.goto(pathToFileURL(bundle).href);
    await p.locator('[data-front-action=continue]').click();
    await p.locator('[data-speed="0"]:visible').click();
    const canvas=p.locator('canvas');
    const renderer=await canvas.evaluate(e=>{
      const gl=e.getContext('webgl2'),info=gl.getExtension('WEBGL_debug_renderer_info');
      return gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER);
    });
    const glassButton=p.locator('[data-action=glass]');
    if((await glassButton.getAttribute('aria-pressed')==='true')!==(mode!=='solid'))await glassButton.click();
    if(mode==='preview'){
      await p.locator('[data-tab=build]').click();
      await p.locator('[data-action=switch][data-key=freeBuild]').click();
      await p.locator('[data-action=freeChooseUnit][data-key=rack]').click();
    }
    const box=await canvas.boundingBox();
    assert.ok(box);
    for(const eco of [false,true]){
      if(eco)await p.locator('[data-action=eco]').click();
      await p.locator('[data-action=camera]').click();await p.waitForTimeout(500);
      const x=750,y=450;
      await p.mouse.move(x,y);if(mode!=='preview')await p.mouse.down();
      await p.evaluate(()=>qaStart());
      if(mode==='preview'){
        await p.evaluate(async ({x,y})=>{
          const canvas=document.querySelector('#stage canvas');
          for(let i=1;i<=270;i++){
            await new Promise(resolve=>requestAnimationFrame(resolve));
            canvas.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,isPrimary:true,pointerType:'mouse',
              clientX:x+Math.sin(i*.08)*100,clientY:y+Math.cos(i*.07)*35}));
          }
        },{x,y});
      }else{
        for(let i=1;i<=60;i++){
          await p.mouse.move(x+Math.sin(i*.18)*100,y+Math.cos(i*.19)*35);
          await p.waitForTimeout(75);
        }
      }
      if(mode!=='preview')await p.mouse.up();
      const filter=await p.locator('.stage-tools').evaluate(el=>getComputedStyle(el).backdropFilter);
      assert.equal(filter==='none',eco);
      const f=await p.evaluate(()=>qaTimes()),span=f.at(-1)-f[0];
      const d=f.slice(1).map((t,i)=>t-f[i]).sort((a,b)=>a-b);
      assert.ok(d.length>=24);
      if(mode==='preview')assert.ok(await p.locator('#free-placement-status').isVisible());
      const round=x=>Math.round(x*100)/100;
      data.rows.push({name,mode,eco,filter,renderer,ms:round(span),fps:round(1000*(f.length-1)/span),
        p50:round(d[Math.ceil(d.length*.50)-1]),p95:round(d[Math.ceil(d.length*.95)-1])});
    }
    assert.deepEqual(errors,[]);
    await c.close();
  }
  await writeFile(out,JSON.stringify(data,null,2));console.log(JSON.stringify(data));
}finally{await b.close();}
