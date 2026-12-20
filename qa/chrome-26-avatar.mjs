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

  await canvas.focus();
  await p.keyboard.down('KeyW');
  await p.waitForTimeout(730);
  await p.keyboard.up('KeyW');
  await p.waitForTimeout(200);
  await p.screenshot({path:out+'/01-walk.jpg',quality:92});
  await p.keyboard.down('ShiftLeft');
  await p.keyboard.down('KeyW');
  await p.waitForTimeout(350);
  await p.screenshot({path:out+'/02-sprint.jpg',quality:92});
  await p.keyboard.up('KeyW');
  await p.keyboard.up('ShiftLeft');
  await p.waitForTimeout(200);
  await p.mouse.move(scene.x+scene.width*.28,scene.y+scene.height*.49);
  await p.mouse.down();
  await p.mouse.move(scene.x+scene.width*.28+480,scene.y+scene.height*.49-50,{steps:18});
  await p.mouse.up();
  for(let i=0;i<8;i++)await p.mouse.wheel(0,-95);
  await p.waitForTimeout(300);
  await p.screenshot({path:out+'/03-close.jpg',quality:92});
  assert.equal(await canvas.getAttribute('aria-label'),'Прогулка от третьего лица');
  assert.deepEqual(errors,[]);
  const report={browser:b.version(),offline:true,sprintAndOrbit:'keys used; reviewed from evidence',userSaveTouched:false};
  await writeFile(out+'/evidence.json',JSON.stringify(report,null,2));
  console.log(report);
}finally{await b.close();}
