import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {advance,dispatch,encode,newGame} from '../sim.mjs';
import {garageArchiveDisk} from '../garage-client.mjs';

const [bundle,out='/tmp/rackroom23-internet',baseline]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const fixture=newGame({start:'bedroom'});
fixture.cash=fixture.openingCash=285;
fixture.marks.sold=true;
const act=(kind,args={})=>assert.equal(dispatch(fixture,kind,args),null);
act('garage');
act('clientAccept');
act('shopAdd',{id:garageArchiveDisk,store:'used'});
act('shopCheckout',{key:fixture.net.shops.revision});
advance(fixture,5.25);
act('clientReserve',{key:'used'});
advance(fixture,10);
assert.equal(fixture.garageClient.current.stage,'invoice');
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const open=async file=>{
  const ctx=await browser.newContext({viewport:{width:1510,height:940},offline:true,reducedMotion:'reduce'});
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  await p.addInitScript(saved=>{
    localStorage.setItem('rackroom.save.2',saved);
    const set=window.setInterval.bind(window);
    window.setInterval=(cb,ms,...a)=>ms===125?123456:set(cb,ms,...a);
  },encode(fixture));
  await p.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
  await p.locator('[data-front-action=continue]').click();
  await p.locator('[data-action=internet]:visible').first().click();
  return {ctx,p,errors,screen:name=>p.screenshot({path:out+'/'+name+'.jpg',quality:90})};
};
try{
  if(baseline){
    const before=await open(baseline);
    await before.p.locator('.net-tabs [data-net-page=used]').click();
    await before.screen('store-before');
    assert.deepEqual(before.errors,[]);
    await before.ctx.close();
  }
  const {p,errors,screen}=await open(bundle);
  const primary=key=>p.locator('.net-tabs [data-net-page='+key+']');
  const stores=key=>p.locator('.net-store-nav [data-net-page='+key+']');
  const form=key=>p.locator('#internet form[data-net-action='+key+']');
  const root=p.locator('#internet .net-page');
  const search=form('worldSearch');
  assert.match(await p.locator('.net-launchpad').innerText(),/500 позиций/);
  assert.equal(await p.locator('.net-tabs button').count(),4);
  await search.locator('[name=store]').selectOption('used');
  await search.locator('button').click();
  assert.equal(await p.locator('.net-part').count(),10);
  assert.match(await p.locator('.net-part-facts').first().innerText(),/Состояние.*[\s\S]*Всего.*[\s\S]*Доставка/);
  assert.equal(await p.locator('.net-part img').first().getAttribute('loading'),'lazy');
  await p.waitForFunction(()=>document.querySelector('.net-part img')?.naturalWidth>0);
  await screen('store-after');
  const shopQuery=form('shopFilter').locator('[name=query]');
  await shopQuery.fill('черновик фильтра');
  const product=p.locator('.net-part [data-net-action=shopAdd]:not([disabled])').first();
  const part=await product.getAttribute('data-id');
  await product.click();
  const scroll=await root.evaluate(node=>{node.scrollTop=650;return node.scrollTop;});
  assert.ok(scroll>100);
  await primary('bank').click();
  assert.match(await p.locator('.net-bank-summary').innerText(),/Доступно сейчас[\s\S]*70,00[\s\S]*ещё не зачислено/);
  await screen('accounts');
  await p.locator('.net-head [data-net-action=netBack]').click();
  assert.equal(await shopQuery.inputValue(),'черновик фильтра');
  assert.equal(await root.evaluate(node=>node.scrollTop),scroll);
  await stores('retail').click();await stores('used').click();
  assert.equal(await shopQuery.inputValue(),'черновик фильтра');
  assert.equal(await root.evaluate(node=>node.scrollTop),scroll);
  assert.match(await p.locator('[data-net-page=delivery]').last().innerText(),/Корзина · 1 шт./);
  await primary('delivery').click();
  assert.equal(await form('shopQty').locator('input[name=id]').inputValue(),part);
  assert.match(await p.locator('.net-order-rows').innerText(),/Доставлено на склад: 1 шт./);
  await screen('orders');
  await p.setViewportSize({width:390,height:844});
  assert.equal(await root.evaluate(node=>node.scrollWidth<=node.clientWidth),true);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/evidence.json',JSON.stringify({browser:browser.version(),offline:true,primaryTabs:4,catalog:500,
    lazyImages:true,filterAndScrollRestored:true,cartPreserved:true,deliveredToStock:true,availableVsPending:true,narrow390:true},null,2));
}finally{await browser.close();}
