import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {dispatch,encode,newGame} from '../sim.mjs';

const [bundle,out='/tmp/rack25-bench-ui-proof']=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const g=newGame({start:'bedroom'});
assert.equal(dispatch(g,'buy',{kind:'gpu-used',slot:0}),null);
try{
  const c=await browser.newContext({viewport:{width:1510,height:940},offline:true,colorScheme:'dark'});
  await c.addInitScript(saved=>{
    if(!localStorage.getItem('rackroom.save.2'))localStorage.setItem('rackroom.save.2',saved);
  },encode(g));
  const p=await c.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  await p.goto(pathToFileURL(bundle).href);await p.locator('[data-front-action=continue]').click();
  const open=async()=>{
    await p.locator('[data-speed="0"]:visible').click();
    await p.locator('.mast [data-action=internet]').click();
    await p.locator('[data-net-action=netHome]').click();
    await p.locator('[data-net-page=bench]:visible').first().click();
  };
  await open();
  const form=p.locator('[data-net-action=benchStart]');
  assert.equal(await form.locator('[name=profile] option').count(),4);
  await p.screenshot({path:out+'/01-site.jpg',quality:90});
  await form.locator('[name=rigId]').selectOption('1');await form.locator('[name=profile]').selectOption('api');
  await form.locator('[name=length]').selectOption('short');
  await form.locator('button').click();
  await p.locator('.bench-active').waitFor();
  await p.reload();await p.locator('[data-front-action=continue]').click();await open();
  await p.locator('.bench-active').waitFor();
  await p.locator('[data-net-speed="4"]').click();
  await p.locator('.bench-report').waitFor({timeout:30000});
  await p.locator('[data-net-speed="0"]').click();
  const report=p.locator('.bench-report');
  assert.match(await report.innerText(),/Сетевой предел с тарифом/);
  assert.match(await report.innerText(),/p95 задержки/);
  assert.ok(await report.locator('svg[role=img]').count());
  await report.scrollIntoViewIfNeeded();
  await p.screenshot({path:out+'/02-api-report.jpg',quality:90});
  await p.reload();await p.locator('[data-front-action=continue]').click();
  await open();await p.locator('.bench-report').waitFor();
  await p.setViewportSize({width:390,height:844});
  assert.ok(await p.locator('#internet').evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1));
  assert.deepEqual(errors,[]);
  await writeFile(out+'/evidence.json',JSON.stringify({browser:browser.version(),offline:true,
    runApi:true,actualGraph:true,localPlusNetwork:true,activeAndFinishedReload:true,narrow390:true},null,2));
}finally{await browser.close();}
