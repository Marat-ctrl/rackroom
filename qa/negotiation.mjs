import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {newGame,dispatch,encode,decode,offers,finance} from '../sim.mjs';
function act(g,a,p={}){assert.equal(dispatch(g,a,p),null);}
const g=newGame();g.cash=4000;g.openingCash=4000;act(g,'hall');
for(const [slot,kind] of ['rack','feed','cool','net'].entries())act(g,'build',{kind,slot});
const rack=g.systems[g.room].units[0].id;
for(const u of [0,4,8])act(g,'buy',{kind:'gpu-used',rack,u});
const gpu=offers(g).find(o=>o.key==='gpu');
const url=process.env.QA_URL??new URL('../dist/Rackroom.html',import.meta.url).href;
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1060,height:840},offline:true});
const errors=[];
page.on('pageerror',err=>errors.push(String(err)));
const get=async()=>decode(await page.evaluate(()=>localStorage.getItem('rackroom.save.2')));
const click=s=>page.locator(s).first().click({timeout:4000});
try{
  await page.addInitScript(saved=>localStorage.setItem('rackroom.save.2',saved),encode(g));
  await page.goto(url);await page.locator('canvas').waitFor();
  await click('[data-speed="0"]');await click('[data-tab=rent]');
  await page.locator('#lease-quantity').fill('2');
  await page.locator('#lease-pay').fill(String(Math.floor(gpu.budget*2*1.08)));
  await page.locator('[data-lease-gpu="1"]').check();await page.locator('[data-lease-gpu="2"]').check();
  await click('[data-action=quoteOffer]');
  await page.getByText('Встречная цена',{exact:false}).first().waitFor();
  await click('[data-action=signCounter]');
  const active=await get();
  assert.equal(active.contracts.length,1);assert.deepEqual(active.contracts[0].ids,[1,2]);
  assert.equal(active.contracts[0].offer.pay,gpu.budget*2);
  assert.equal(active.cash,g.cash,'No advance payment');
  await click('[data-tab=models]');
  assert.equal(await page.locator('[data-gpu="1"],[data-gpu="2"]').count(),0);
  assert.equal(await page.locator('[data-gpu="3"]').count(),1);
  await click('[data-tab=rent]');
  page.once('dialog',d=>d.accept());
  await click('[data-action=endLease]');
  const gone=await get();
  assert.equal(gone.contracts.length,0);
  assert.equal(gone.rigs.filter(r=>r.mode==='rent').length,0);
  assert.equal(gone.operations.rental.penalty,Math.round(active.contracts[0].offer.pay*.18));
  assert.ok(Math.abs(finance(gone).cashDrift)<1e-8);
  assert.deepEqual(errors,[]);
  console.log('Chrome: two-GPU counteroffer negotiated, outstanding hardware locked, early exit discharged both GPUs and charged correct penalty.');
}finally{await browser.close();}
