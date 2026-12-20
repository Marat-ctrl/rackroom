import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {decode,dispatch,encode,newGame} from '../sim.mjs';
const [launcher,out]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const errors=[];
try{
  const fresh=await browser.newContext({viewport:{width:1510,height:940},offline:true,colorScheme:'dark'});
  const p=await fresh.newPage();
  const watch=page=>{
    page.on('pageerror',err=>errors.push(String(err)));
    page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  };
  watch(p);
  const open=async (page,action)=>{
    await page.goto(pathToFileURL(launcher).href);
    await page.locator('[data-front-action='+action+']').click();
    await page.locator('#front-screen[hidden]').waitFor({state:'attached'});
    await page.locator('[data-speed="0"]').click();
  };
  const pageSave=page=>page.evaluate(()=>localStorage.getItem('rackroom.save.2')).then(decode);
  const show=async page=>{
    await page.locator('.tabs [data-tab=system]').click();
    await page.locator('[data-action=switch][data-key=achievements]').first().click();
  };
  await open(p,'new');
  await p.locator('[data-action=buy][data-key=gpu-used]').first().click();
  await show(p);
  const badge=p.locator('[data-achievement=first-rig]');
  await badge.waitFor();
  assert.match(await badge.getAttribute('class'),/is-earned/);
  const earnedBefore=(await pageSave(p)).achievements.earned['first-rig'];
  assert.equal(earnedBefore,0);
  await p.locator('[data-action=achievementFilter][data-key=earned]').click();
  assert.equal(await p.locator('.achievement-card').count(),1);
  await p.screenshot({path:out+'/01-first-rig.jpg',quality:90});
  await open(p,'continue');await show(p);
  assert.equal((await pageSave(p)).achievements.earned['first-rig'],earnedBefore);
  assert.match(await badge.getAttribute('class'),/is-earned/);
  await p.locator('[data-action=achievementFilter][data-key=pending]').click();
  assert.equal(await p.locator('.achievement-card').count(),14);
  assert.equal(await badge.count(),0);
  await p.locator('[data-action=achievementFilter][data-key=all]').click();
  assert.equal(await p.locator('.achievement-card').count(),15);
  await p.screenshot({path:out+'/02-collection.jpg',quality:90});
  const second=await browser.newContext({viewport:{width:1510,height:940},offline:true,colorScheme:'dark'});
  const old=await second.newPage();watch(old);
  const before=newGame({start:'bedroom'});dispatch(before,'buy',{kind:'gpu-used',slot:0});
  delete before.achievements;
  await old.addInitScript(saved=>{
    if(location.pathname.endsWith('/dist/Rackroom.html'))localStorage.setItem('rackroom.save.2',saved);
  },encode(before));
  await open(old,'continue');await show(old);
  assert.match(await old.locator('[data-achievement=first-rig]').innerText(),/Ранее получено/);
  assert.doesNotMatch(await old.locator('#message').textContent(),/Достижение/);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/evidence.json',JSON.stringify({browser:browser.version(),offline:true,
    firstPurchase:true,filter:true,afterReload:true,quietLegacy:true},null,2));
}finally{await browser.close();}
