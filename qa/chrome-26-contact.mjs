import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [folder='docs/hardware-contact']=process.argv.slice(2);
const out=resolve(folder);
const manifest=JSON.parse(await readFile(join(out,'manifest.json'),'utf8'));
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try{
  const context=await browser.newContext({offline:true,viewport:{width:1440,height:620},deviceScaleFactor:1});
  const page=await context.newPage(), errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  for(const entry of manifest.categories){
    entry.clipped=[];
    for(let i=1;i<=entry.pages;i++){
      const base=entry.category+(entry.pages>1?'-'+i:'');
      await page.goto(pathToFileURL(join(out,base+'.html')).href);
      assert.ok(await page.locator('figure svg').count());
      assert.equal(await page.locator('parsererror').count(),0);
      entry.clipped.push(...await page.locator('figure svg').evaluateAll(svgs=>svgs.flatMap(svg=>{
        const part=svg.querySelector(':scope > g');
        const {x,y,width,height}=part.getBBox();
        const transform=part.transform.baseVal.consolidate().matrix;
        const extent=[[x,y],[x+width,y],[x,y+height],[x+width,y+height]].map(([a,b])=>new DOMPoint(a,b).matrixTransform(transform));
        return extent.some(p=>p.x<0||p.y<0||p.x>250||p.y>134)?[svg.closest('figure').dataset.part]:[];
      })));
    }
    if(manifest.mode==='full')continue;
    const client=await context.newCDPSession(page);
    const shot=await client.send('Page.captureScreenshot',{format:'webp',quality:90,captureBeyondViewport:true});
    await writeFile(join(out,entry.category+'.webp'),Buffer.from(shot.data,'base64'));
    await client.detach();
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(manifest.categories.flatMap(({clipped})=>clipped),[]);
  await writeFile(join(out,'chrome.json'),JSON.stringify({
    browser:browser.version(),offline:true,samples:manifest.categories.map(({category,clipped})=>({category,clipped}))
  },null,2)+'\n');
  console.log(await readFile(join(out,'chrome.json'),'utf8'));
}finally{await browser.close();}
