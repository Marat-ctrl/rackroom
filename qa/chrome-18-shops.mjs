import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {newGame,encode,finance} from '../sim.mjs';
import {workshopPresets,receiveWorkshopStock} from '../workshop.mjs';
import {shopOrderStatus,shopQuote} from '../net-shops.mjs';

const [bundle,out='/tmp/rackroom18/shop-evidence']=process.argv.slice(2);
if(!bundle)throw new Error('Provide the staged launcher HTML path.');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const result={browser:browser.version(),offline:true,checks:[]};
const gpu='gpu-flint-01', drive='drive-shale-01', slot='workshop-1';

async function open(game){
  const c=await browser.newContext({viewport:{width:1460,height:940},offline:true});
  const p=await c.newPage(), failures=[];
  p.on('pageerror',err=>failures.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))failures.push(req.url());});
  await p.addInitScript(saved=>{
    if(!sessionStorage.getItem('shop-fixture')){
      localStorage.setItem('rackroom.save.2',saved);sessionStorage.setItem('shop-fixture','1');
    }
    let clock=performance.now(), pump=null;
    Object.defineProperty(performance,'now',{value:()=>clock});
    Object.defineProperty(document,'hidden',{value:false});
    const interval=setInterval.bind(window);
    window.setInterval=(cb,ms,...a)=>{
      if(ms===125&&!pump){pump=()=>cb(...a);return 123456;}
      return interval(cb,ms,...a);
    };
    globalThis.shopAdvance=count=>{for(let i=0;i<count;i++){clock+=312.5;pump();}};
  },encode(game));
  await p.goto(pathToFileURL(bundle).href,{waitUntil:'domcontentloaded'});
  await p.waitForURL(/\/dist\/Rackroom\.html$/);
  if(await p.locator('#front-screen').count()){
    await p.locator('[data-front-action=continue]').click();
    await p.locator('#front-screen[hidden]').waitFor({state:'attached'});
  }

  const click=selector=>p.locator(selector).click({timeout:5000});
  const action=(act,id,scope=p)=>scope.locator('[data-net-action="'+act+'"]'+(id===undefined?'':'[data-id="'+id+'"]')).click({timeout:5000});
  const old=(action,key)=>click('[data-action="'+action+'"]'+(key===undefined?'':'[data-key="'+key+'"]'));
  const tab=key=>click('[data-tab='+key+']');
  const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rackroom.save.2')).game);
  const speed=async level=>await p.locator(await p.locator('#internet[open]').count()? '#internet [data-net-speed="'+level+'"]':'[data-speed="'+level+'"]:visible').click({timeout:5000});
  const pause=()=>speed(0);
  const tick=async hours=>{
    await speed(4);await p.evaluate(n=>window.shopAdvance(n),Math.round(hours*8));
    await pause();await p.evaluate(()=>window.shopAdvance(12));
  };
  const page=async name=>{
    if(!await p.locator('#internet[open]').count())await p.locator('[data-action="internet"]').first().click({timeout:5000});
    await p.locator('#internet .net-tabs [data-net-page="'+name+'"]').click({timeout:5000});
  };
  const close=()=>action('netClose');
  const find=async(id)=>{
    const form=p.locator('form[data-net-action=shopFilter]');
    await form.getByRole('searchbox').fill(id);
    await form.getByRole('button',{name:'Найти'}).click();
  };
  const submit=selector=>p.locator('form[data-net-action="'+selector+'"] button[type=submit]').first().click({timeout:5000});
  const snap=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:90});
  await pause();
  return {c,p,click,action,old,tab,read,pause,tick,page,close,find,submit,snap,failures};
}
const sum=(g,id)=>g.workshop?.stock?.[id]??0;
const resultState=g=>assert.ok(Math.abs(finance(g).cashDrift)<1e-6);
try{
  const fresh=newGame({start:'bedroom'}), setup=workshopPresets.mining.config;
  fresh.cash=fresh.openingCash=700;
  for(const id of [setup.cpu,setup.board,setup.psu,setup.cooling,setup.case,...setup.ram,...setup.drives])assert.ok(receiveWorkshopStock(fresh,id,null));
  const home=await open(fresh);
  await home.page('retail');
  await home.snap('retail');
  const firstProduct=await home.p.locator('.net-part h3').first().textContent();
  await home.p.locator('[data-net-action=shopPage][data-page="1"]').click();
  assert.notEqual(await home.p.locator('.net-part h3').first().textContent(),firstProduct);
  await home.find(gpu);
  await home.action('shopCompare',gpu);
  await home.find('gpu-flint-02');
  await home.action('shopCompare','gpu-flint-02');
  assert.equal(await home.p.locator('.net-table tbody tr').count(),2);
  await home.snap('retail-comparison');
  await home.find(gpu);await home.action('shopAdd',gpu);
  assert.equal((await home.read()).net.shops.cart[0].partId,gpu);
  await home.p.reload();
  if(await home.p.locator('#front-screen').count()){await home.p.locator('[data-front-action=continue]').click();await home.p.locator('#front-screen[hidden]').waitFor({state:'attached'});}
  await home.pause();await home.page('delivery');
  assert.equal((await home.read()).net.shops.cart[0].partId,gpu);
  await home.submit('shopCheckout');
  const before=await home.read(), first=before.net.shops.orders[0];
  assert.equal(first.partId,gpu);assert.equal(sum(before,gpu),0);
  await home.tick(1);
  assert.equal(sum(await home.read(),gpu),0);
  await home.tick(2);
  const delivered=await home.read();
  assert.equal(sum(delivered,gpu),1);
  assert.equal(shopOrderStatus(delivered.net.shops.orders[0],delivered.hour).description,'Доставлен');
  await home.snap('delivery');
  await home.close();await home.tab('shop');await home.old('switch','workbench');
  await home.old('wMode','builder');
  const preset=home.p.locator('[data-action=wPreset][data-key=mining]');
  if(!await preset.isVisible())await home.p.getByText('Загрузить пресет',{exact:true}).click();
  await home.old('wPreset','mining');
  await home.old('wBuild');await home.old('wMode','stock');await home.old('wInstall','1');
  const installed=await home.read();
  assert.equal(installed.rigs[0].kind,slot);assert.equal(sum(installed,gpu),0);
  assert.equal(installed.workshop.builds[0].config.gpus[0],gpu);
  resultState(installed);assert.deepEqual(home.failures,[]);
  await home.p.reload();
  if(await home.p.locator('#front-screen').count()){await home.p.locator('[data-front-action=continue]').click();await home.p.locator('#front-screen[hidden]').waitFor({state:'attached'});}
  await home.pause();
  assert.equal((await home.read()).rigs[0].kind,slot);
  result.checks.push({retail:'GPU arrives only at delivery and installs in the home PC',persistence:'cart then installed rig survived reload'});
  await home.c.close();

  const garage=newGame();garage.cash=garage.openingCash=6000;
  const shop=await open(garage);
  await shop.page('used');await shop.snap('used');await shop.find(drive);
  await shop.action('shopAdd',drive);await shop.submit('shopCheckout');
  await shop.tick(6);
  await shop.page('delivery');
  const checked=await shop.read(), previouslyUsed=checked.net.shops.orders[0];
  assert.equal(previouslyUsed.condition,shopQuote(checked,drive,'used').condition);
  assert.equal(sum(checked,drive),1);assert.deepEqual(checked.workshop.usedDrives[drive],[previouslyUsed.condition]);
  await shop.action('shopReturn',String(previouslyUsed.id));
  const returned=await shop.read();assert.equal(sum(returned,drive),0);assert.equal(returned.net.shops.orders[0].returned,1);assert.equal(returned.workshop.usedDrives[drive],undefined);
  await shop.page('wholesale');await shop.snap('wholesale');await shop.find(gpu);
  await shop.action('shopAdd',gpu);
  await shop.submit('shopCheckout');
  await shop.page('delivery');
  await shop.tick(15);
  const partial=await shop.read(), bulk=partial.net.shops.orders[1];
  assert.equal(sum(partial,gpu),1);assert.equal(shopOrderStatus(bulk,partial.hour).remaining,1);
  await shop.snap('partial-delivery');
  await shop.tick(10);
  const full=await shop.read();assert.equal(sum(full,gpu),2);
  assert.equal(shopOrderStatus(full.net.shops.orders[1],full.hour).remaining,0);
  resultState(full);assert.deepEqual(shop.failures,[]);
  result.checks.push({used:'drive condition recorded and refund successful',wholesale:'both delivery batches triggered independently'});
  await shop.c.close();
  await writeFile(out+'/evidence.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
}finally{await browser.close();}
