import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {dispatch,encode,newGame} from '../sim.mjs';
const [bundle,out='/tmp/rack25-walk-evidence']=process.argv.slice(2);
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const errors=[];
try{
  const c=await b.newContext({viewport:{width:1510,height:940},offline:true,colorScheme:'dark'});
  const p=await c.newPage();
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  const fixture=newGame();fixture.cash=fixture.openingCash=12000;
  const act=(kind,args={})=>assert.equal(dispatch(fixture,kind,args),null);
  act('hall');
  for(const [slot,kind] of [[9,'rack'],[0,'feed'],[1,'cool'],[2,'net']])act('build',{kind,slot});
  act('buy',{kind:'gpu-server',slot:9,u:0});
  act('mode',{id:1,mode:'mine'});
  fixture.systems[1].power=false;
  await p.addInitScript(saved=>{
    localStorage.setItem('rackroom.save.2',saved);
    localStorage.setItem('rackroom.interface.1',JSON.stringify({sound:true}));
    window.qaFan=0;
    const oscillator=AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator=function(...args){
      const o=oscillator.apply(this,args);const start=o.start;
      o.start=function(...args){
        if(o.type==='triangle'&&o.frequency.value===73)qaFan++;
        return start.apply(this,args);
      };
      return o;
    };
  },encode(fixture));
  await p.goto(pathToFileURL(bundle).href,{waitUntil:'domcontentloaded'});
  await p.locator('[data-front-action=continue]').click();
  await p.locator('[data-speed="0"]:visible').click();
  await p.locator('[data-action=walkThird]').click();
  const hint=p.locator('#walk-nearby'),canvas=p.locator('#stage canvas');
  await hint.waitFor({state:'visible'});
  assert.match(await hint.textContent(),/Стойка 10: нет питания/);
  assert.equal(await p.evaluate(()=>qaFan),0);
  const scene=await canvas.boundingBox();
  await p.mouse.move(scene.x+scene.width*.42,scene.y+scene.height*.49);
  await p.mouse.down();
  await p.mouse.move(scene.x+scene.width*.42-79,scene.y+scene.height*.49,{steps:10});
  await p.mouse.up();
  assert.match(await hint.textContent(),/Стойка 10: нет питания/);
  await p.screenshot({path:out+'/01-rack-warning.jpg',quality:90});
  await canvas.focus();await p.keyboard.press('KeyE');
  assert.match(await p.locator('#panel').innerText(),/Стойка 10[\s\S]*Причина: нет питания/);
  assert.equal(await canvas.getAttribute('aria-label'),'Прогулка от третьего лица');
  await p.screenshot({path:out+'/02-walk-diagnostics.jpg',quality:90});
  await p.locator('#panel [data-action=power]').click();
  assert.match(await hint.textContent(),/Стойка 10: работает/);
  await p.waitForFunction(()=>qaFan>0);
  await canvas.focus();await p.keyboard.press('KeyE');
  assert.match(await hint.textContent(),/Закрыть/);
  await p.screenshot({path:out+'/03-recovered-rack.jpg',quality:90});
  assert.deepEqual(errors,[]);
  const report={browser:b.version(),offline:true,nearbyFault:'нет питания',routeOpened:true,thirdPersonPreserved:true,healthyFan:true,healthyRackOpened:true};
  await writeFile(out+'/evidence.json',JSON.stringify(report,null,2));
  console.log(report);
}finally{await b.close();}
