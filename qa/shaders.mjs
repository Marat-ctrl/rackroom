import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {newGame,advance,dispatch,encode} from '../sim.mjs';
function act(g,k,a){assert.equal(dispatch(g,k,a),null);}
function garage(){
  const g=newGame({start:'garage'});g.cash=g.openingCash=4500;
  if(process.argv[5]==='legacy'){act(g,'buy',{kind:'gpu-used',slot:0});act(g,'buy',{kind:'gpu-efficient',slot:1});}
  else for(const [x,kind] of [[-3.1,'gpu-used'],[0,'gpu-efficient']])
    act(g,'freeBuy',{type:'rig',kind,support:'floor',x,z:-1.7});
  act(g,'freeBuy',{type:'rig',kind:'asic',support:'floor',x:-3,z:1.25});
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
  g.marks.sold=true;g.marks.rented=true;g.marks.served=true;return g;
}
function bedroom(){
  const g=newGame({start:'bedroom'});act(g,'buy',{kind:'gpu-used',slot:0});return g;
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
  for(const [name,state] of [['bedroom',bedroom()],['garage',garage()],['hall',hall()]]){
    if(process.argv[4]&&!process.argv[4].includes(name))continue;
    const page=await b.newPage({viewport:{width:1440,height:940},deviceScaleFactor:1});
    page.on('pageerror',err=>errors.push(String(err)));
    page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
    await page.addInitScript(text=>{if(!localStorage.getItem('rackroom.save.2'))localStorage.setItem('rackroom.save.2',text);},encode(state));
    page.setDefaultTimeout(60000);
    await page.goto(url);await page.click('[data-front-action=continue]');
    await page.waitForTimeout(500);

    if(await page.locator('dialog[open]').count())await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.querySelector('#front-screen').hidden||document.querySelector('[data-front-action=retry]'));
    assert.equal(await page.locator('#front-screen').isVisible(),false,await page.locator('#front-screen').innerText());
    await page.click('[data-speed="0"]');
    await page.click('[data-action=toggleInspector]');
    await page.waitForTimeout(1000);
    await capture(page,name);
    if(name==='bedroom'){
      await page.click('[data-action=inspect]');
      await page.waitForTimeout(1000);
      await capture(page,'tower');
      await page.click('[data-action=camera]');
    }
    await page.click('[data-action=inside]');
    await page.waitForTimeout(800);
    await capture(page,name+'-inside');
    if(process.argv[5]==='legacy'){
      await page.click('[data-action=toggleInspector]');
      await page.click('[data-action=eco]');
      await page.waitForTimeout(650);
      await capture(page,name+'-eco');
      await page.click('[data-action=eco]');
      await page.waitForTimeout(650);
    }
    console.log(name,errors.length,errors[0]?.slice(0,800));
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{await b.close();}
