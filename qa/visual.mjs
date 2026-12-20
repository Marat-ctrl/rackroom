import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {newGame,advance,dispatch,encode} from '../sim.mjs';
function act(g,k,a){assert.equal(dispatch(g,k,a),null);}
function garage(){
  const g=newGame();
  act(g,'buy',{kind:'gpu-used',slot:0});act(g,'mode',{mode:'mine',id:1});
  advance(g,19);act(g,'swap');act(g,'sellCoins');
  act(g,'buy',{kind:'gpu-efficient',slot:1});act(g,'mode',{mode:'mine',id:2});
  advance(g,2);
  return g;
}
function hall(){
  const g=newGame();g.cash=9300;g.openingCash=9300;
  act(g,'hall');
  const units=['rack','rack','net','cool','rack','rack','feed','ups','rack','rack'];
  for(const [slot,kind] of units.entries())act(g,'build',{kind,slot,rotation:[0,1,2,3].includes(slot)?0:2});
  const racks=g.systems[g.room].units.filter(x=>x.kind==='rack');
  for(const [idx,rack] of racks.entries()){
    for(const [u,kind] of [[0,'gpu-used'],[4,idx===0?'asic':'gpu-efficient'],[8,'gpu-server']]){
      act(g,'buy',{kind,rack:rack.id,u});
      if(idx<2)act(g,'mode',{mode:'mine',id:g.nextId-1});
    }
  }
  advance(g,3);g.marks.sold=true;g.marks.rented=true;g.marks.served=true;return g;
}
const preview=process.argv[2]??'dist/Rackroom.html';
const prefix=process.argv[3]??'after';
const url=pathToFileURL(resolve(preview)).href;
await mkdir('screenshots/graphics',{recursive:true});
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];
const capture=async (page,slug)=>page.screenshot({path:'screenshots/graphics/'+prefix+'-'+slug+'.png',animations:'disabled'});
try{
  for(const [name,state] of [['garage',garage()],['hall',hall()]]){
    const page=await b.newPage({viewport:{width:1440,height:940},deviceScaleFactor:1});
    page.on('pageerror',err=>errors.push(String(err)));
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
    await page.addInitScript(text=>{if(!localStorage.getItem('rackroom.save.2'))localStorage.setItem('rackroom.save.2',text);},encode(state));
    await page.goto(url);await page.locator('canvas').waitFor();
    await page.locator('[data-speed="0"]').click();
    if(name==='hall')await page.locator('[data-view=normal]').click();
    await capture(page,name);
    if(await page.locator('[data-action=inside]').count()){
      await page.locator('[data-action=inside]').click();
      await capture(page,name+'-inside');
      await page.locator('[data-action=camera]').click();
    }
    if(name==='hall'){
      await page.locator('[data-yard-slot="0"]').click();
      await page.locator('[data-action=rackShop]').click();
      await page.locator('[data-action=inspectRig]').first().click();
      await page.locator('[data-action=focus]').click();
      await capture(page,'rack');
      if(await page.locator('[data-action=inspect]').count()){
        await page.locator('[data-action=inspect]').click();
        await capture(page,'rack-eye');
      }
      await page.locator('[data-action=camera]').click();
      await page.locator('[data-view=heat]').click();
      await capture(page,'heat');
      await page.locator('[data-view=infra]').click();
      await capture(page,'utilities');
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Captured '+prefix+' garage, hall, rack, heat, utilities on matching Chrome viewports.');
}finally{await b.close();}
