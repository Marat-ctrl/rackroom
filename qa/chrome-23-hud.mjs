import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {advance,dispatch,encode,newGame} from '../sim.mjs';
const [launcher,out]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const errors=[];
const fixture=newGame();fixture.cash=fixture.openingCash=12000;
const act=(kind,args={})=>assert.equal(dispatch(fixture,kind,args),null);
act('hall');
for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot});
act('buy',{kind:'gpu-server',slot:0,u:0});
act('train',{key:'text',name:'Лампа',quality:'standard',ids:[1]});advance(fixture,8.5);
act('deploy',{modelId:1,ids:[1]});advance(fixture,2);
fixture.systems[1].power=false;
try{
  const c=await browser.newContext({viewport:{width:1536,height:864},deviceScaleFactor:1.25,offline:true,colorScheme:'dark'});
  const p=await c.newPage();
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  await p.addInitScript(saved=>{
    if(location.pathname.endsWith('/dist/Rackroom.html'))localStorage.setItem('rackroom.save.2',saved);
  },encode(fixture));
  await p.goto(pathToFileURL(launcher).href);await p.waitForURL(/\/dist\/Rackroom.html$/);
  await p.locator('[data-front-action=continue]').click();await p.locator('[data-speed="0"]').click();
  const action=(id,key)=>p.locator('[data-action='+id+']'+(key===undefined?'':'[data-key="'+key+'"]')).first().click();
  const paint=()=>p.evaluate(()=>{
    const mast=document.querySelector('.mast'), panel=document.querySelector('#inspector'),stage=document.querySelector('#stage');
    return {fill:getComputedStyle(mast).backgroundColor,border:getComputedStyle(mast).borderBottomWidth,
      canvasTop:stage.getBoundingClientRect().top,below:panel.getBoundingClientRect().top>=mast.getBoundingClientRect().bottom,
      width:document.documentElement.scrollWidth,inner:window.innerWidth,metrics:[...mast.querySelectorAll('.metric')].every(m=>m.getBoundingClientRect().width>0),
      buttons:[...document.querySelectorAll('.tabs [data-tab]')].map(e=>e.textContent)};
  });
  const hud=await paint();
  assert.equal(hud.fill,'rgba(0, 0, 0, 0)');assert.equal(hud.border,'0px');assert.equal(hud.canvasTop,0);
  assert.equal(hud.below,true);assert.equal(hud.metrics,true);assert.deepEqual(hud.buttons,['Железо','Стройка','Зал','Бизнес']);
  await action('openIssue','rack:m1-1');
  assert.match(await p.locator('#panel').innerText(),/Стойка 01[\s\S]*Причина: нет питания/);
  assert.match(await p.locator('#panel').innerText(),/Включить питание зала/);
  await p.screenshot({path:out+'/01-125-dark.jpg',quality:90});
  await p.locator('#panel [data-action=power]').click();
  assert.equal(await p.locator('.hud-notices .issue').count(),0);
  assert.match(await p.locator('#panel').innerText(),/снова в работе/);
  const cash=p.locator('[data-action=hudMetric][data-key=cash]');
  await cash.focus();await p.keyboard.press('Enter');
  assert.match(await p.locator('#panel').innerText(),/Доступно в кассе/);
  await p.locator('.tabs [data-tab=business]').click();
  await p.locator('.business-home [data-tab=models]').click();
  await action('modelSelect','1');
  assert.match(await p.locator('#panel').innerText(),/Обучение[\s\S]*Запуск[\s\S]*Продажи/);
  await p.locator('#theme-choice').click();await p.getByRole('listbox').getByRole('option',{name:'Светлая',exact:true}).click();
  await action('eco');
  assert.equal(await p.locator('html').getAttribute('data-theme'),'light');
  assert.equal(await p.locator('.stage-tools').evaluate(el=>getComputedStyle(el).backdropFilter),'none');
  await p.screenshot({path:out+'/02-125-light-eco.jpg',quality:90});
  for(const [width,height] of [[1920,1080],[390,844],[320,650]]){
    await p.setViewportSize({width,height});await p.waitForTimeout(100);
    const small=await paint();assert.ok(small.width<=small.inner,JSON.stringify(small));assert.equal(small.metrics,true);
  }
  await p.screenshot({path:out+'/03-narrow.jpg',quality:90,fullPage:true});
  assert.deepEqual(errors,[]);
  const report={browser:browser.version(),offline:true,dpr125:true,fullHd:true,narrow:true,alertsAndRecovery:true,keyboard:true,lightDarkEco:true};
  await writeFile(out+'/evidence.json',JSON.stringify(report,null,2));console.log(report);
}finally{await browser.close();}
