import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {decode,dispatch,encode,finance,newGame} from '../sim.mjs';
const [launcher,out,fixture]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const report={browser:browser.version(),offline:true};
async function ui(seed){
  const c=await browser.newContext({viewport:{width:1510,height:940},offline:true,colorScheme:'dark',reducedMotion:'reduce'});
  const p=await c.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  if(seed)await p.addInitScript(saved=>{
    if(location.pathname.endsWith('/dist/Rackroom.html')&&!sessionStorage.getItem('rack22Seed')){
      localStorage.setItem('rackroom.save.2',saved);sessionStorage.setItem('rack22Seed','1');
    }
  },typeof seed==='string'?seed:encode(seed));
  const open=async starting=>{
    await p.locator('[data-front-action='+starting+']').click();
    await p.locator('#front-screen[hidden]').waitFor({state:'attached'});
  };
  await p.goto(pathToFileURL(launcher).href);await p.waitForURL(/\/dist\/Rackroom\.html$/);
  await open(seed?'continue':'new');
  const action=(id,key)=>p.locator('[data-action='+id+']'+(key===undefined?'':'[data-key="'+key+'"]')).first().click();
  const speed=n=>p.locator('[data-speed="'+n+'"]').click();
  const read=()=>p.evaluate(()=>localStorage.getItem('rackroom.save.2')).then(decode);
  const scene=()=>p.locator('canvas').waitFor();
  const snap=id=>p.screenshot({path:out+'/'+id+'.jpg',quality:90});
  return {c,p,open,action,speed,read,scene,snap,errors};
}
try{
  const room=await ui();
  const {p,action,speed,read,snap}=room;
  await speed(0);
  await p.locator('[data-action=internet]:visible').first().click();
  if(await p.locator('.net-tabs [data-net-page=used]').count())await p.locator('.net-tabs [data-net-page=used]').click();else await p.locator('.net-page [data-net-page=used]').first().click();
  await p.locator('[data-net-action=usedGpuOrder]').click();
  assert.equal((await read()).usedGpu.phase,'ordered');
  assert.equal((await read()).cash,124);
  await speed(4);
  await p.locator('[data-action=usedGpuOpen]').waitFor();
  await speed(0);await snap('01-delivered');
  await action('usedGpuOpen');await snap('02-unboxed');
  await action('usedGpuInstall');await action('usedGpuTest');
  await p.reload();await room.open('continue');
  await speed(4);
  await p.locator('[data-action=usedGpuRepair]').waitFor();
  await speed(0);await snap('03-diagnostic');
  await action('usedGpuLimit');
  await action('usedGpuMine');await speed(4);
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('rackroom.save.2')).game.alt>0,undefined,{timeout:13000});
  await speed(0);
  const home=await read();
  assert.equal(home.usedGpu.phase,'limited');assert.equal(home.rigs[0].mode,'mine');assert.equal(home.rigs[0].usedGpuLimited,true);
  assert.ok(Math.abs(finance(home).cashDrift)<1e-8);
  assert.deepEqual(room.errors,[]);await room.c.close();report.homeOrderAndService=true;

  const late=newGame();late.cash=late.openingCash=9000;late.marks.sold=true;
  const act=(name,args)=>assert.equal(dispatch(late,name,args),null,name);
  act('hall',{});
  for(const [slot,kind] of ['rack','feed','cool','net'].entries())act('build',{kind,slot,zone:0});
  const rack=late.systems[late.room].units[0].id;
  act('buy',{kind:'gpu-server',rack,u:0});act('buy',{kind:'gpu-server',rack,u:8});
  const lab=await ui(late);
  const tab=async key=>{if(await lab.p.locator('[data-tab=business]').count())await lab.p.locator('[data-tab=business]').click();await lab.p.locator('[data-tab='+key+']:visible').first().click();};
  await lab.speed(0);await tab('models');
  await lab.p.locator('#model-name').fill('Лампа');
  await lab.p.locator('[data-gpu="1"]').check();await lab.p.locator('[data-gpu="2"]').check();
  assert.equal(await lab.p.locator('#model-name').inputValue(),'Лампа');
  await lab.action('train');assert.equal((await lab.read()).models[0].name,'Лампа');
  await lab.speed(4);await lab.p.locator('[data-action=deploy]').waitFor({timeout:26000});await lab.speed(0);
  const mode=lab.p.locator('#model-billing-mode');
  await mode.click();const choices=lab.p.getByRole('listbox');
  await choices.getByRole('option',{name:/Подписка и API/i}).click();
  await lab.p.locator('#model-api-price').fill('0.60');
  await lab.p.locator('#model-subscription-price').fill('12');
  await lab.p.locator('#model-subscription-quota').fill('50');
  await lab.action('modelPricing');
  assert.equal((await lab.read()).models[0].billing.mode,'both');
  await lab.snap('04-pricing');
  await lab.p.locator('[data-gpu="1"]').check();
  await lab.action('deploy');await lab.speed(4);
  await lab.p.waitForFunction(()=>{
    const b=JSON.parse(localStorage.getItem('rackroom.save.2')).game.models[0]?.billing;
    return b?.apiEarned>0&&b.subscriptionEarned>0;
  },undefined,{timeout:16000});
  await lab.speed(0);await lab.snap('05-ai-live');
  const state=await lab.read(), first=state.models[0];
  assert.ok(Math.abs(first.earned-first.billing.apiEarned-first.billing.subscriptionEarned)<1e-8);
  assert.ok(Math.abs(finance(state).cashDrift)<1e-8);
  await lab.action('modelRevision');
  assert.equal(await lab.p.locator('#model-name').inputValue(),'Лампа');
  await lab.p.locator('[data-gpu="2"]').check();await lab.action('train');
  const rev=(await lab.read()).models;
  assert.equal(rev[0].phase,'live');assert.equal(rev[1].version,2);assert.equal(rev[1].name,'Лампа');
  assert.deepEqual(lab.errors,[]);await lab.c.close();report.aiTrainingPricingAndRevision=true;
  if(fixture){
    const old=await readFile(fixture,'utf8'), oldState=decode(old);
    const previous=await ui(old);
    const now=await previous.read();
    assert.deepEqual(now.rigs,oldState.rigs);assert.deepEqual(now.contracts,oldState.contracts);assert.equal(now.cash,oldState.cash);
    assert.deepEqual(previous.errors,[]);await previous.c.close();report.legacy=true;
  }
  await writeFile(out+'/evidence.json',JSON.stringify(report,null,2));
  console.log(report);
}finally{await browser.close();}
