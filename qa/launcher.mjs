import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const url=process.argv[2]?pathToFileURL(process.argv[2]).href:new URL('../Играть.html',import.meta.url).href;
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:940},offline:true});
const errors=[], network=[];
page.on('pageerror',err=>errors.push(String(err)));
page.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
try{
  await page.goto(url);await page.waitForURL(/\/dist\/Rackroom\.html$/);
  if(await page.locator('#front-screen').count()){
    await page.locator('[data-front-action=new]').click();
    await page.locator('#front-screen[hidden]').waitFor({state:'attached'});
  }
  await page.locator('canvas').waitFor();
  await page.locator('[data-speed="0"]').click();
  for(const [width,height] of [[1920,1080],[1440,940],[1024,750],[800,600],[390,844],[320,640]]){
    await page.setViewportSize({width,height});
    await page.locator('[data-tab=system]').click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Unexpected lateral scrolling at '+width);
    await page.locator('[data-tab=shop]').click();
    assert.ok(await page.locator('[data-action=inside]').isVisible(),'Interior camera is hidden at '+width);
  }
  assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
  console.log('Offline launcher resolves to the same playable file; six viewport widths checked (320–1920 pixels).');
}finally{await browser.close();}
