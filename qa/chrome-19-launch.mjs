import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {decode} from '../sim.mjs';
const [bundle,fixture,out]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const legacy=await readFile(fixture,'utf8'), report={browser:b.version(),offline:true};
const near=(a,b)=>Math.abs(a-b)<1e-8;
async function setup({seed=null,noWebGL=false,width=1460,height=940}={}){
  const c=await b.newContext({viewport:{width,height},offline:true,acceptDownloads:true,colorScheme:'light',reducedMotion:'reduce'});
  const p=await c.newPage(), requests=[],errors=[];
  p.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url());});
  p.on('pageerror',err=>errors.push(String(err)));
  await p.addInitScript(({seed,noWebGL})=>{
    if(seed!==null&&!sessionStorage.getItem('test19')){localStorage.setItem('rackroom.save.2',seed);sessionStorage.setItem('test19','1');}
    let enabled=!noWebGL;
    const native=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(name,...args){
      if(!enabled&&name==='webgl2')return null;
      return native.apply(this,[name,...args]);
    };
    window.qaRestoreWebGL=()=>{enabled=true;};
    const view=new WeakSet(), gl=WebGL2RenderingContext.prototype, locate=gl.getUniformLocation, write=gl.uniformMatrix4fv;
    let pos=null,count=0;
    gl.getUniformLocation=function(program,name){const result=locate.apply(this,arguments);if(result&&name==='viewMatrix')view.add(result);return result;};
    gl.uniformMatrix4fv=function(loc,...rest){if(view.has(loc)){pos=Array.from(rest[1]).slice(12,15);count++;}return write.apply(this,[loc,...rest]);};
    window.qaFrames=()=>({pos,count});
    window.qaStages=[];
    new MutationObserver(()=>{
      const a=document.querySelector('#front-screen[data-screen=loading] [role=status]')?.textContent;
      if(a&&!window.qaStages.includes(a))window.qaStages.push(a);
    }).observe(document,{subtree:true,attributes:true,childList:true});
  },{seed,noWebGL});
  await p.goto(pathToFileURL(bundle).href,{waitUntil:'domcontentloaded'});
  const read=()=>p.evaluate(()=>localStorage.getItem('rackroom.save.2'));
  const load=()=>read().then(v=>v?decode(v):null);
  const front=action=>p.locator('#front-screen [data-front-action="'+action+'"]');
  const use=action=>p.locator('[data-action="'+action+'"]').first();
  const play=()=>p.locator('#front-screen[hidden]').waitFor({state:'attached',timeout:8500});
  const snap=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:90});
  return {c,p,read,load,front,use,play,snap,errors,requests};
}
try{
  const fresh=await setup();
  await fresh.front('new').waitFor();
  assert.equal(await fresh.p.locator('#stage canvas').count(),0);
  assert.equal(await fresh.front('continue').count(),0);
  assert.equal(await fresh.read(),null);
  await fresh.snap('menu-fresh');
  for(const [w,h] of [[320,640],[390,740],[950,650],[1920,1080]]){
    await fresh.p.setViewportSize({width:w,height:h});
    if(w===1920)await fresh.p.evaluate(()=>document.documentElement.style.zoom='1.25');
    const page=await fresh.p.locator('#front-screen').evaluate(el=>({scroll:el.scrollWidth>el.clientWidth+1,visible:el.querySelector('[data-front-action=new]').getBoundingClientRect().width>0}));
    assert.deepEqual(page,{scroll:false,visible:true});
  }
  await fresh.p.evaluate(()=>document.documentElement.style.zoom='');
  await fresh.p.setViewportSize({width:1460,height:940});
  await fresh.front('settings').click();
  assert.equal(await fresh.p.locator('[data-front-setting=sound]').isChecked(),false);
  await fresh.p.locator('[data-front-setting=theme]').selectOption('dark');
  await fresh.snap('settings-dark');
  await fresh.p.locator('[data-front-setting=theme]').selectOption('light');await fresh.front('back').click();
  // Hold a real loading transition only in QA so Chromium can capture the short-lived screen.
  await fresh.p.evaluate(()=>{
    const native=requestAnimationFrame;
    let hold=true;
    window.qaRelease=()=>{hold=false;};
    window.requestAnimationFrame=cb=>native.call(window,t=>{if(hold)setTimeout(()=>cb(performance.now()),320);else cb(t);});
  });
  const clickNew=fresh.front('new').click();
  await fresh.p.locator('#front-screen[data-screen=loading]').waitFor();
  await fresh.snap('loading');
  await fresh.p.evaluate(()=>qaRelease());
  await clickNew;await fresh.play();
  assert.equal(await fresh.p.locator('.starter-product').count(),2);
  assert.equal((await fresh.load()).cash,250);
  const t0=Date.now();
  await fresh.p.locator('.starter-product [data-key=gpu-used]').click();
  await fresh.use('toggleMining').click();
  const started=Date.now();
  await fresh.p.getByText('Первые результаты',{exact:true}).waitFor();
  await fresh.p.waitForFunction(()=>parseFloat(document.querySelector('.starter-receipt dd').textContent.replace(/[^\d,]/g,'').replace(',','.'))>0,{},{timeout:6500});
  report.firstMiningValueSeconds=(Date.now()-started)/1000;
  await fresh.snap('room-first-income');
  // Continue at the real ×1 clock, no synthetic advancement.
  await fresh.p.waitForFunction(()=>{
    const [wallet]=[...document.querySelectorAll('.metric strong')];
    const estimated=document.querySelector('.starter-receipt dd');
    const number=t=>Number(t.replace(/[^\d,.-]/g,'').replace(',','.'));
    return !!estimated&&number(wallet.textContent)+number(estimated.textContent)>101.3;
  },{},{timeout:33000});
  await fresh.use('swap').click();await fresh.use('sellCoins').click();await fresh.use('garage').click();
  report.firstGarageAtX1Seconds=(Date.now()-t0)/1000;
  const g=await fresh.load();
  assert.equal(g.systems[g.room].site,'garage');
  assert.equal(g.rigs.length,1);
  assert.ok(g.operations.mining.energy>0);
  await fresh.use('walkThird').click();
  await fresh.p.keyboard.down('KeyW');await fresh.p.waitForTimeout(330);await fresh.p.keyboard.up('KeyW');
  await fresh.snap('garage-third-person');
  await fresh.use('openPause').click();
  const before=await fresh.p.evaluate(()=>qaFrames());
  const paused=await fresh.load();
  await fresh.p.keyboard.down('KeyW');await fresh.p.waitForTimeout(1600);await fresh.p.keyboard.up('KeyW');
  assert.deepEqual(await fresh.p.evaluate(()=>qaFrames()),before);assert.equal((await fresh.load()).hour,paused.hour);
  await fresh.snap('pause');
  await fresh.front('resume').click();await fresh.play();
  assert.equal(await fresh.use('walkThird').getAttribute('aria-pressed'),'true');
  await fresh.p.keyboard.press('Escape');
  await fresh.use('openPause').click();await fresh.front('menu').click();
  assert.match(await fresh.p.locator('.front-save-note').textContent(),/Гараж/);
  await fresh.front('new').click();assert.ok(await fresh.front('confirmNew').isVisible());
  const download=fresh.p.waitForEvent('download');await fresh.front('export').click();
  assert.match((await download).suggestedFilename(),/Rackroom.*\.json/);
  assert.equal((await fresh.load()).rigs.length,1);
  await fresh.front('back').click();await fresh.front('continue').click();await fresh.play();
  assert.equal((await fresh.load()).room,g.room);
  assert.deepEqual(fresh.errors,[]);assert.deepEqual(fresh.requests,[]);
  report.loadingStages=await fresh.p.evaluate(()=>qaStages);assert.ok(report.loadingStages.includes('Подготовка площадки'));
  report.loadingStages.push('Первый кадр подтверждён рендерером');
  await fresh.c.close();

  const old=await setup({seed:legacy});
  await old.front('continue').waitFor();
  assert.equal(await old.read(),legacy);assert.equal(await old.p.locator('#stage canvas').count(),0);
  assert.match(await old.p.locator('.front-save-note').textContent(),/Машинный зал.*День/);
  await old.snap('menu-continue');
  await old.front('continue').click();await old.play();
  assert.equal(await old.p.locator('.starter-product').count(),0);
  assert.deepEqual((await old.load()).rigs,decode(legacy).rigs);
  await old.use('journal').click();
  const original=await old.read();
  await old.p.locator('#import-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('bad')});
  await old.p.getByText('Файл не загружен. Текущее сохранение не изменилось.').waitFor();
  assert.equal(await old.read(),original);
  await old.p.keyboard.press('Escape');
  await old.use('openPause').click();await old.front('menu').click();
  await old.front('scenarios').click();
  assert.ok(await old.p.locator('#front-screen .front-scenarios article').count()>=3);
  await old.p.locator('[data-front-action=scenario][data-key="1"]').click();await old.play();
  assert.equal((await old.load()).rigs.length,decode(legacy).rigs.length);
  assert.deepEqual(old.errors,[]);assert.deepEqual(old.requests,[]);
  await old.c.close();
  report.legacySaved=true;report.scenarioSeparate=true;report.pauseNoMovement=true;report.invalidImportUnchanged=true;

  const fallback=await setup({seed:legacy,noWebGL:true});
  await fallback.front('continue').click();
  await fallback.front('ecoRetry').waitFor();
  assert.equal(await fallback.read(),legacy);
  await fallback.snap('graphics-error');
  await fallback.p.evaluate(()=>qaRestoreWebGL());
  await fallback.front('ecoRetry').click();await fallback.play();
  assert.ok(await fallback.p.locator('body').evaluate(el=>el.classList.contains('eco')));
  assert.equal(await fallback.read(),legacy);
  const canLose=await fallback.p.evaluate(()=>{
    const context=document.querySelector('#stage canvas').getContext('webgl2');
    window.qaLost=context.getExtension('WEBGL_lose_context');
    window.qaLost?.loseContext();return !!window.qaLost;
  });
  if(canLose){
    await fallback.p.locator('#front-screen[data-screen=loading]').waitFor();
    await fallback.p.evaluate(()=>qaLost.restoreContext());await fallback.play();
  }
  report.webglFailurePreservedSave=true;report.contextLossTested=canLose;
  assert.deepEqual(fallback.errors,[]);assert.deepEqual(fallback.requests,[]);
  await fallback.c.close();
  await writeFile(out+'/evidence.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await b.close();}
