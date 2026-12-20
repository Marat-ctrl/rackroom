import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright-core';

const [baseline,out]=process.argv.slice(2);
assert.ok(baseline&&out,'Pass baseline source directory and output directory');
const scratch=await mkdtemp(join(tmpdir(),'rackroom-materials-'));
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const report={browser:browser.version(),viewport:[1280,850],offline:true};
try{
  for(const name of ['before','after']){
    const js=await build({bundle:true,format:'iife',write:false,stdin:{resolveDir:process.cwd(),contents:`
      import {createRoom} from './room.mjs';
      import {newGame,dispatch} from './sim.mjs';
      const draw=createRoom(document.querySelector('main'),()=>{});
      const g=newGame();
      g.cash=12000;
      const garage=structuredClone(g);
      for(const [kind,args] of [['hall',{}],['build',{kind:'rack',slot:0}],['buy',{kind:'gpu-server',slot:0,u:0}]]) {
        const error=dispatch(g,kind,args);
        if(error) throw Error(error);
      }
      window.show=(shot,eco)=>{
        const state=shot==='bench'?garage:g;
        draw.update(state,null,'normal',eco?'eco':'normal',[],{});
        if(shot==='rack') draw.inspect(g.systems[g.room].units[0].id);
        else draw.fixtureView([3.9,1.56,-1.69],[2.12,.88,-3.02]);
      };
      window.show('bench',false);
    `},plugins:[{name:'materials-fixture',setup(api){
      api.onLoad({filter:/(look|interiors|room)\.mjs$/},async ({path})=>{
        const file=basename(path);
        if(!['look.mjs','interiors.mjs','room.mjs'].includes(file))return;
        let contents=await readFile(name==='before'&&file!=='room.mjs'?join(baseline,file):path,'utf8');
        if(file==='room.mjs'){
          const anchor='return {update,focus,focusDelivery,inspect,inside,walk,';
          assert.ok(contents.includes(anchor));
          contents=contents.replace(anchor,'return {fixtureView(position,target){controls.target.set(...target);camera.position.set(...position);controls.update();requestDraw();},update,focus,focusDelivery,inspect,inside,walk,');
        }
        return {contents,loader:'js'};
      });
    }}]});
    const html=join(scratch,name+'.html');
    await writeFile(html,`<!doctype html><meta charset="utf-8"><style>body{margin:0}main{width:100vw;height:100vh}canvas{display:block;width:100%;height:100%}</style><main></main><script>${js.outputFiles[0].text.replaceAll('</script','<\\/script')}</script>`);
    const context=await browser.newContext({viewport:{width:1280,height:850},offline:true});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(String(error)));
    page.on('request',req=>{if(/^https?:/.test(req.url())) errors.push(req.url());});
    await page.goto(pathToFileURL(html).href);
    for(const [shot,mode] of [['bench','normal'],['rack','normal'],['rack','eco']]){
      await page.evaluate(([shot,mode])=>window.show(shot,mode==='eco'),[shot,mode]);
      await page.waitForTimeout(360);
      await page.screenshot({path:join(out,`${name}-${shot}-${mode}.jpg`),quality:92});
    }
    assert.deepEqual(errors,[]);
    await context.close();
  }
  await writeFile(join(out,'materials.json'),JSON.stringify(report,null,2));
}finally{
  await browser.close();
  await rm(scratch,{recursive:true,force:true});
}
