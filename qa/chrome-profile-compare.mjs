import {chromium} from 'playwright-core';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const directory=process.argv[2]??'/tmp/rackroom13/chrome';
const browser=await chromium.launch({
  executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding'],
});
const context=await browser.newContext({viewport:{width:1710,height:1021},deviceScaleFactor:2});
const page=await context.newPage();
const output={before:null,after:null};
try{
  for(const name of Object.keys(output)){
    await page.goto('http://127.0.0.1:4769/'+name);
    const ready=page.getByText(/COMPLETE .*CAPTURED/);
    await ready.waitFor({timeout:90000});
    const gfx=await page.evaluate(()=>{
      const gl=document.querySelector('canvas').getContext('webgl2');
      const info=gl?.getExtension('WEBGL_debug_renderer_info');
      return {renderer:gl?.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)??null,
        vendor:gl?.getParameter(info?.UNMASKED_VENDOR_WEBGL??gl.VENDOR)??null};
    });
    const data=JSON.parse(await readFile(join(directory,name+'-result.json'),'utf8'));
    assert.equal(data.results.length,6);
    assert.deepEqual(data.errors,[]);
    output[name]={...data,...gfx};
    console.log(name,JSON.stringify(output[name]));
  }
  assert.deepEqual(output.before.viewport,output.after.viewport);
  assert.equal(output.before.dpr,output.after.dpr);
  assert.equal(output.before.renderer,output.after.renderer);
}finally{await browser.close();}
