import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {encode,newGame} from '../sim.mjs';
const [bundle,fixture,out]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const seed=await readFile(fixture,'utf8'), result=[];
try{
  for(const [name,save] of [['bedroom',encode(newGame({start:'bedroom'}))],['facilities',seed]]){
    const c=await b.newContext({viewport:{width:1540,height:910},deviceScaleFactor:1,offline:true,colorScheme:'dark'});
    const p=await c.newPage(),errors=[];
    p.on('pageerror',err=>errors.push(String(err)));
    p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
    await p.addInitScript(saved=>{
      localStorage.setItem('rackroom.save.2',saved);
      const gl=WebGL2RenderingContext.prototype, locate=gl.getUniformLocation, write=gl.uniformMatrix4fv;
      const views=new WeakSet();let camera=null;
      gl.getUniformLocation=function(program,name){
        const result=locate.apply(this,arguments);
        if(result&&name==='viewMatrix')views.add(result);
        return result;
      };
      gl.uniformMatrix4fv=function(loc,transpose,values){
        if(views.has(loc))camera=Array.from(values).slice(12,15);
        return write.apply(this,arguments);
      };
      window.walkCamera=()=>camera;
    },save);
    await p.goto(pathToFileURL(bundle).href);
  await p.waitForURL(/\/dist\/Rackroom\.html$/);
  if(await p.locator('#front-screen').count()){
    await p.locator('[data-front-action=continue]').click();
    await p.locator('#front-screen[hidden]').waitFor({state:'attached'});
  }

    const canvas=p.locator('#stage canvas'), click=selector=>p.locator(selector).click({timeout:5000});
    await click('[data-speed="0"]:visible');
    if(name==='facilities')await click('[data-room="0"]');
    await click('[data-action=walkThird]');
    assert.equal(await canvas.getAttribute('aria-label'),'Прогулка от третьего лица');
    await p.waitForTimeout(330);
    const read=()=>p.evaluate(()=>window.walkCamera());
    const before=await read();
    assert.equal(before?.length,3);
    await p.keyboard.down('KeyW');await p.waitForTimeout(530);await p.keyboard.up('KeyW');
    await p.waitForTimeout(230);
    const after=await read();
    assert.ok(Math.hypot(...after.map((v,i)=>v-before[i]))>.15,name+' movement did not change camera');
    const box=await canvas.boundingBox();
    await p.mouse.move(box.x+box.width*.34,box.y+box.height*.52);
    await p.mouse.down();await p.mouse.move(box.x+box.width*.34+70,box.y+box.height*.52-14,{steps:10});await p.mouse.up();
    await p.waitForTimeout(400);
    const turned=await read();
    assert.ok(Math.hypot(...turned.map((v,i)=>v-after[i]))>.10);
    await p.screenshot({path:out+'/'+name+'-third-person.jpg',quality:90});
    let hallCount=0;
    if(name==='facilities'){
      const rooms=JSON.parse(seed).game.systems;
      for(let i=1;i<rooms.length;i++){
        await click('[data-room="'+i+'"]');
        assert.equal(await canvas.getAttribute('aria-label'),'Прогулка от третьего лица');
        await p.waitForTimeout(270);
        let a=await read();await p.keyboard.down('KeyA');await p.waitForTimeout(450);await p.keyboard.up('KeyA');
        const b=await read();assert.ok(Math.hypot(...b.map((v,i)=>v-a[i]))>.10);
        if(Array.isArray(rooms[i].units))hallCount++;
      }
      await p.screenshot({path:out+'/hall-third-person.jpg',quality:90});
    }
    await click('[data-action=walk]');
    assert.equal(await canvas.getAttribute('aria-label'),'Ходьба по площадке');
    await p.keyboard.press('Escape');
    assert.equal(await canvas.getAttribute('aria-label'),'Интерактивная 3D-схема зала');
    assert.deepEqual(errors,[]);
    result.push({scene:name,walked:true,turned:true,preservedAcrossHalls:hallCount,escaped:true,firstPerson:true});
    await c.close();
  }
  await writeFile(out+'/evidence.json',JSON.stringify({result,browser:b.version(),offline:true},null,2));
  console.log('Chrome: third-person movement, drag, every fixture hall, first-person toggle, Escape.');
}finally{await b.close();}
