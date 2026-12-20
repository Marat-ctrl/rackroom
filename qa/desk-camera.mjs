import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
const p=await browser.newPage({offline:true,viewport:{width:1440,height:900}});
p.setDefaultTimeout(60000);
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
p.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,400))});
const shot=name=>p.screenshot({path:'screenshots/models/'+name+'.jpg',quality:90});
await p.goto(pathToFileURL(process.argv[2]||'dist/Rackroom.html').href);
await p.click('[data-front-action=new]');
await p.click('[data-action=starterFocus]');
await p.click('.starter-product button');
await p.waitForTimeout(1700);

await p.click('[data-action=toggleMining]');
await p.click('[data-speed="0"]');
await p.click('.mast [data-key=desktop]');
await p.waitForTimeout(940);
await shot('sitting');
await p.waitForSelector('.os-grid');
await p.waitForTimeout(600);
await shot('screen');
assert.ok(await p.evaluate(()=>document.body.classList.contains('desk-camera')&&document.querySelector('#internet').clientWidth>1200));
await p.click('.os-dock [data-os=control]');
await shot('control');
await p.keyboard.press('Escape');
await p.waitForFunction(()=>!document.body.classList.contains('desk-camera'));
await p.waitForTimeout(500);
await shot('return');
assert.deepEqual(errors,[]);
}finally{await browser.close()}
