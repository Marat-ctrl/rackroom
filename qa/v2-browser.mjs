import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {readFile,mkdir} from 'node:fs/promises';
import {newGame as legacyGame, dispatch as oldAction, advance as oldAdvance, encode as oldExport} from '../backups/sim-v1.mjs';

const realtime=process.env.QA_REALTIME==='1';
const url=process.env.QA_URL??new URL('../dist/Rackroom.html',import.meta.url).href;
const captures=realtime?'screenshots/realtime':'screenshots';
const wallStart=performance.now();
const browser=await chromium.launch({
  executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']
});
const page=await browser.newPage({viewport:{width:1440,height:940}});
const errors=[];
function listen(target){
  target.on('pageerror',e=>errors.push(String(e)));
  target.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
}
listen(page);
const click=(s)=>page.locator(s).first().click({timeout:3500});
const sequence=async(...selectors)=>{for(const selector of selectors)await click(selector);};
const snapshot=()=>page.evaluate(()=>{
  for(const key of ['rackroom.save.2','rackroom.save.1']){
    const text=localStorage.getItem(key);if(text){const parsed=JSON.parse(text);if(parsed.version===2)return parsed.game;}
  }
  return null;
});
const requireState=async(check,label)=>{
  const state=await snapshot();
  assert.ok(state&&check(state),label+'; '+JSON.stringify(state&&{cash:state.cash,hour:state.hour,room:state.room,
    rigs:state.rigs.map(r=>[r.id,r.kind,r.room,r.mode]),contracts:state.contracts,models:state.models?.map(m=>[m.id,m.phase,m.work,m.requests])}));
  return state;
};
const wait=async ms=>realtime?new Promise(resolve=>setTimeout(resolve,ms)):page.clock.runFor(ms);
async function runHours(hours){
  if(realtime){
    const target=(await snapshot()).hour+hours;
    await click('[data-speed="1"]');
    await page.waitForFunction(hour=>JSON.parse(localStorage.getItem('rackroom.save.2')).game.hour>=hour,target,{timeout:(hours+3)*13500,polling:1500});
  }else{
    await click('[data-speed="4"]');await page.clock.runFor(hours*2500+350);
  }
  await click('[data-speed="0"]');await wait(3500);
  if(realtime)console.log('Real-time checkpoint: game hour '+(await snapshot()).hour+'; wall '+Math.round((performance.now()-wallStart)/1000)+' s');
}
async function place(key,slot){
  await sequence('[data-action="unitKind"][data-key="'+key+'"]','[data-yard-slot="'+slot+'"]','[data-action="placeUnit"]');
  await requireState(s=>s.systems[s.room].units.some(u=>u.kind===key&&u.slot===slot),'Placed '+key);
}
async function rackShop(slot){
  await sequence('[data-tab="build"]','[data-yard-slot="'+slot+'"]','[data-action="rackShop"]');
}
async function buyRig(u){
  await sequence('[data-u="'+u+'"]','[data-action="buy"][data-key="gpu-used"]');
}
async function chooseModel(id){
  const button=page.locator('[data-action="modelSelect"][data-key="'+id+'"]').first();
  if(await button.count())await button.click();
}
const file=(name,text)=>({name,mimeType:'application/json',buffer:Buffer.from(text)});
async function importFile(name,text){
  await page.locator('#import-file').setInputFiles(file(name,text));
}
function migratedFixture(){
  const g=legacyGame();g.cash=3000;
  function doAction(t,args={}){assert.equal(oldAction(g,t,args),null);}
  doAction('hall');doAction('buy',{kind:'gpu-used',slot:0});doAction('buy',{kind:'gpu-used',slot:1});
  doAction('train',{key:'text',quality:'standard',ids:[1]});oldAdvance(g,34);doAction('deploy',{ids:[1]});
  doAction('contract',{key:'gpu',ids:[2]});
  return oldExport(g);
}
await mkdir(captures,{recursive:true});
try{
  if(!realtime)await page.clock.install();await page.goto(url);await page.locator('canvas').waitFor();
  await sequence('[data-speed="0"]','[data-slot="0"]','[data-action="buy"][data-key="gpu-used"]','[data-action="toggleMining"]',
    '[data-slot="1"]','[data-action="buy"][data-key="gpu-used"]','[data-action="toggleMining"]');
  await runHours(60);
  await requireState(s=>s.alt>600,'Garage earns coins with no debug funds');
  await sequence('[data-action="swap"]','[data-action="sellCoins"]','[data-tab="system"]','[data-action="hall"]','[data-tab="build"]');
  await requireState(s=>s.stage===1&&s.systems[s.room].units.length===0,'First hall begins empty, inventory remains in the garage');
  await place('rack',0);await place('feed',1);await place('cool',2);await place('net',3);
  await wait(4600);
  await page.screenshot({path:captures+'/03-construction.png',animations:'disabled'});
  await rackShop(0);await buyRig(0);await rackShop(0);await buyRig(4);await rackShop(0);await buyRig(8);
  const mounted=await requireState(s=>s.rigs.filter(r=>r.room===s.room).length===3,'Three independently mounted 4U devices');
  const ids=mounted.rigs.filter(r=>r.room===mounted.room).map(r=>r.id);
  await click('[data-tab="rent"]');
  await page.locator('input[data-lease-gpu="'+ids[0]+'"]').check();
  await click('[data-action="signOffer"]');
  await requireState(s=>s.contracts.some(x=>x.ids.includes(ids[0])),'Contract acquires designated GPU');
  await click('[data-tab="models"]');
  await page.locator('input[data-gpu="'+ids[1]+'"]').check();
  await click('[data-action="train"]');
  const started=await requireState(s=>s.models.some(m=>m.phase==='training'),'Starts first model');
  const firstModel=started.models[0].id;
  await runHours(43);
  await requireState(s=>s.models[0].phase==='ready'&&s.ledger.some(row=>row.label.startsWith('Аренда:')),'Model evaluated and client paid');
  await chooseModel(firstModel);
  await page.locator('input[data-gpu="'+ids[1]+'"]').check();
  await click('[data-action="deploy"]');
  await requireState(s=>s.models[0].phase==='live','Sends first model to production');
  const newModel=page.locator('[data-action="modelForm"],[data-action="modelNew"],[data-action="newModel"],[data-action="newProject"],[data-action="modelSelect"][data-key="new"]').first();
  if(await newModel.count())await newModel.click();
  await page.locator('input[data-gpu="'+ids[2]+'"]').check();
  await click('[data-action="train"]');
  await runHours(10);
  await requireState(s=>s.models[0].phase==='live'&&s.models[0].requests>0&&s.models[1].phase==='training','Live and training models use independent GPU slots');
  await chooseModel(firstModel);
  await page.screenshot({path:captures+'/04-operations.png',animations:'disabled'});
  await click('[data-action="finance"],[data-action="report"],[data-tab="finance"]');
  await page.screenshot({path:captures+'/05-economy.png',animations:'disabled'});
  await click('[data-action="journal"]');
  const grabbed=page.waitForEvent('download');
  await click('[data-action="export"]');
  const exportFile=await grabbed, exported=await readFile(await exportFile.path(),'utf8');
  assert.equal(JSON.parse(exported).version,2);
  assert.equal(JSON.parse(exported).game.models.length,2);
  const paused=await snapshot();
  await wait(6000);assert.equal((await snapshot()).hour,paused.hour);
  await importFile('broken.json','{}');
  await page.getByText('Файл не загружен.',{exact:false}).first().waitFor({timeout:3500});
  assert.deepEqual(await snapshot(),paused);
  await importFile('rackroom.json',exported);await click('[data-action="applyImport"]');
  await page.reload();await click('[data-speed="0"]');
  await requireState(s=>s.models.length===2&&s.models[0].phase==='live','Reload keeps both model states');
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal mobile overflow');

  const eco=await browser.newPage({viewport:{width:1060,height:720},deviceScaleFactor:2});
  listen(eco);
  await eco.addInitScript(text=>{if(!localStorage.getItem('rackroom.save.2'))localStorage.setItem('rackroom.save.2',text);},exported);
  await eco.goto(url);await eco.locator('canvas').waitFor();
  await eco.locator('[data-speed="0"]').click();
  const canvasSize=()=>eco.locator('canvas').evaluate(canvas=>({pixels:canvas.width*canvas.height,width:canvas.clientWidth,height:canvas.clientHeight}));
  const full=await canvasSize();
  await eco.locator('[data-action="eco"]').click();
  const reduced=await canvasSize();
  assert.equal(full.width,reduced.width);assert.equal(full.height,reduced.height);
  assert.ok(reduced.pixels<full.pixels,'Eco reduces rendered pixels while preserving the same scene viewport');
  console.log('Same hall, DPR 2: '+full.pixels+' rendered pixels (standard), '+reduced.pixels+' (Eco). FPS and RAM not measured.');
  await eco.close();

  const legacyText=migratedFixture();
  const legacy=await browser.newPage({viewport:{width:1100,height:840}});
  listen(legacy);if(!realtime)await legacy.clock.install();
  await legacy.addInitScript(text=>{if(!localStorage.getItem('rackroom.save.1'))localStorage.setItem('rackroom.save.1',text);},legacyText);
  await legacy.goto(url);await legacy.locator('canvas').waitFor();
  await legacy.locator('[data-speed="0"]').click();
  if(realtime)await wait(3500);else await legacy.clock.runFor(3500);
  const migrated=await legacy.evaluate(()=>{
    for(const k of ['rackroom.save.2','rackroom.save.1']){
      const wrapper=JSON.parse(localStorage.getItem(k));if(wrapper?.version===2)return wrapper.game;
    }
  });
  assert.equal(await legacy.evaluate(()=>localStorage.getItem('rackroom.save.1')),legacyText);
  assert.equal(migrated.models[0].phase,'live');assert.equal(migrated.contracts.length,1);
  assert.ok(migrated.systems.some(s=>s.units?.some(u=>u.kind==='rack')));
  assert.deepEqual(errors,[]);
  if(realtime)console.log('Normal-speed time to all milestones: '+Math.round((performance.now()-wallStart)/1000)+' s including construction, checks and import.');
  console.log('Chrome file://: unsubsidized garage, empty hall, four installed modules, 24U rack, GPU lease, SLA payment, parallel model workloads, three screenshots, pause, export, rejected import, valid import, reload, legacy autoload, mobile width.');
} finally {await browser.close();}
