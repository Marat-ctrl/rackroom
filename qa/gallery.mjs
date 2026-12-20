import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const url=new URL('../screenshots/Сравнение.html',import.meta.url).href;
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:940},offline:true});
const errors=[];
page.on('pageerror',err=>errors.push(String(err)));
try{
  await page.goto(url);
  for(const id of ['garage','hall','rack','heat','camera']){
    const section=page.locator('#'+id);
    await section.scrollIntoViewIfNeeded();
    const images=section.locator('img');
    assert.equal(await images.count(),2);
    for(const image of await images.all()){
      await image.evaluate(img=>img.decode());
      assert.ok(await image.evaluate(img=>img.naturalWidth===1440));
    }
    if(['garage','hall'].includes(id))await section.screenshot({path:'screenshots/graphics/compare-'+id+'.png',animations:'disabled'});
  }
  assert.deepEqual(errors,[]);
  console.log('Offline screenshot comparison: ten full-resolution gallery links, matched garage and hall cards.');
}finally{await browser.close();}
