import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {newGame,dispatch,encode,advance} from '../sim.mjs';
const seed=newGame();
seed.cash=1600;seed.openingCash=1600;
for(const [action,args] of [['hall',{}],['build',{kind:'rack',slot:0}],['build',{kind:'feed',slot:1}],['build',{kind:'cool',slot:2}],['build',{kind:'net',slot:3}]]){
  assert.equal(dispatch(seed,action,args),null);
}
const rack=seed.systems[seed.room].units[0];
assert.equal(dispatch(seed,'buy',{kind:'gpu-used',rack:rack.id,u:0}),null);
assert.equal(dispatch(seed,'mode',{mode:'mine',id:1}),null);
advance(seed,1);
const url=process.env.QA_URL??new URL('../dist/Rackroom.html',import.meta.url).href;
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1140,height:770},offline:true});
const errors=[];
page.on('pageerror',err=>errors.push(String(err)));
try{
  await page.addInitScript(saved=>localStorage.setItem('rackroom.save.2',saved),encode(seed));
  await page.goto(url);await page.locator('canvas').waitFor();
  await page.locator('[data-speed="0"]').click();
  await page.locator('[data-action=inside]').click();
  await page.locator('[data-action=eco]').click();
  const supported=await page.evaluate(()=>{
    const canvas=document.querySelector('canvas'), gl=canvas.getContext('webgl2');
    window.releaseFixture=gl.getExtension('WEBGL_lose_context');
    window.releaseFixture?.loseContext();return Boolean(window.releaseFixture);
  });
  assert.equal(supported,true,'Chrome driver exposes the standard test extension');
  await page.locator('canvas[aria-label="Переподключение 3D-графики"]').waitFor();
  await page.evaluate(()=>window.releaseFixture.restoreContext());
  await page.locator('canvas[aria-label="Интерактивная 3D-схема зала"]').waitFor({timeout:12000});
  await page.locator('[data-action=camera]').click();
  await page.locator('[data-yard-slot="0"]').click();
  await page.locator('[data-action=rackShop]').click();
  assert.equal(await page.locator('[data-u="0"]').getAttribute('aria-label'),'Юнит 1, GPU Б/У');
  assert.deepEqual(errors,[]);
  console.log('Chrome: a simulated WebGL context loss restored 3D and preserved mounted hardware and selection.');
}finally{await browser.close();}
