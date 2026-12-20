import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
const p=await browser.newPage({offline:true,viewport:{width:1440,height:900}});
p.setDefaultTimeout(30000);
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
p.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,400))});
const shot=name=>p.screenshot({path:'screenshots/rackos/'+name+'.jpg',quality:90});
await p.goto(pathToFileURL(process.argv[2]||'dist/Rackroom.html').href);
await p.click('[data-front-action=new]');
await p.click('[data-action=starterFocus]');
await p.click('.starter-product button');
await p.waitForTimeout(1700);
await shot(process.argv[2]?'before':'after');
if(!process.argv[2]){
await p.mouse.click(731,350);
await p.waitForSelector('.os-grid');
await shot('desktop');
if(process.env.RACK_GALLERY==='1'){
  await p.click('.os-grid [data-os=notes]');
  await p.fill('.os-tool textarea','План на сегодня\n\n1. Проверить нагрев GPU\n2. Сравнить тарифы\n3. Рассчитать доход за сутки');
  await p.click('.os-dock [data-os=calc]');
  for(const key of ['2','4','×','6','='])await p.locator('.os-tool>div').getByRole('button',{name:key,exact:true}).click();
  await shot('tools');
  for(let i=0;i<2;i++)await p.locator('.os-tool [title=Закрыть]').first().click();
  for(const key of ['retail','bank','inbox','providers','wiki','bench','upgrade','news']){
    await p.click('.os-grid [data-os='+key+']');
    await p.waitForSelector('[data-net-view='+key+']');
    await shot(key);
    await p.click('.os-dock [data-os=desktop]');
  }
}
await p.click('.os-grid [data-os=search]');
await p.fill('.os-window input','Flint');
if(process.env.RACK_GALLERY==='1')await shot('search');
await p.click('[data-os-part]');
await p.waitForSelector('[data-net-view=wiki]');
await p.click('.os-dock [data-os=tube]');
await p.click('[data-clip="1"]');
await p.waitForFunction(()=>document.querySelector('video').currentTime>0.1);
await shot('tube');
await p.setViewportSize({width:390,height:844});
await p.click('.os-dock [data-os=desktop]');
await shot('mobile');
await p.click('.os-grid [data-os=retail]');
await p.waitForSelector('[data-net-view=retail]');
await p.keyboard.press('Escape');
await p.waitForSelector('#internet',{state:'hidden'});
}
assert.deepEqual(errors,[]);
}finally{await browser.close()}
