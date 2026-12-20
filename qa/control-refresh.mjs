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
const shot=name=>p.screenshot({path:'screenshots/hardware/'+name+'.jpg',quality:90});
await p.goto(pathToFileURL(process.argv[2]||'dist/Rackroom.html').href);
await p.click('[data-front-action=new]');
await p.click('[data-action=starterFocus]');
await p.click('.starter-product button');
await p.waitForTimeout(1700);

await p.click('[data-action=toggleMining]');
await p.click('[data-speed="0"]');


const front=key=>p.click('[data-front-action='+key+']');
await p.click('[data-action=openPause]');
await front('settings');
await p.click('[data-front-setting=instant]');
await p.click('[data-front-setting=compact]');
await p.selectOption('[data-front-setting=sensitivity]','1.5');
await p.locator('[data-volume]').fill('37');
assert.equal(await p.textContent('.volume-setting output'),'37%');
await front('back');
await front('settings');
assert.equal(await p.inputValue('[data-volume]'),'37');
await shot('settings');
await front('back');
await front('admin');
await shot('admin');
await front('adminAsk');await front('adminConfirm');
await p.waitForSelector('.admin-box p:text("Добавлено")');
await front('adminStop');await front('back');await front('resume');
await p.click('.mast [data-key=desktop]');
await p.click('.os-grid [data-os=wiki]');
await shot('wiki');
await p.click('[data-net-action=wikiArticle][data-id=inspect-pc]');
await p.click('[data-net-action=wikiPin]');
await p.click('[data-net-action=wikiIndex]');
await p.click('[data-net-action=wikiTopic][data-id="1"]');
await p.waitForSelector('[data-net-action=wikiArticle][data-id=inspect-pc]');
await p.click('[data-net-action=wikiArticle][data-id=inspect-pc]');
await p.click('[data-net-action=wikiJump]');
await p.waitForSelector('#internet #inspector');
assert.deepEqual(errors,[]);
}finally{await browser.close()}
