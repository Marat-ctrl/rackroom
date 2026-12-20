import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {newGame,dispatch,encode} from '../sim.mjs';
function act(g,a,p={}){assert.equal(dispatch(g,a,p),null);}
const g=newGame();
g.cash=1800;g.openingCash=1800;
act(g,'hall');
for(const [slot,kind] of ['rack','feed','cool','net'].entries())act(g,'build',{kind,slot});
const rack=g.systems[g.room].units[0].id;
act(g,'buy',{kind:'gpu-used',rack,u:0});
act(g,'buy',{kind:'gpu-efficient',rack,u:8});
const url=process.env.QA_URL??new URL('../dist/Rackroom.html',import.meta.url).href;
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:940},offline:true});
const errors=[];
const seen=new Set();
page.on('pageerror',err=>errors.push(String(err)));
const click=s=>page.locator(s).first().click({timeout:4000});
try{
  await page.addInitScript(saved=>localStorage.setItem('rackroom.save.2',saved),encode(g));
  await page.goto(url);await page.locator('canvas').waitFor();
  await click('[data-speed="0"]');await click('[data-yard-slot="0"]');await click('[data-action=rackShop]');
  await click('[data-action=inspect]');
  const frame=await page.locator('canvas').boundingBox();
  assert.ok(frame);
  for(const ys of [.46,.49,.53,.58,.62,.66,.69,.72,.76,.80,.83,.86]){
    if(seen.size===2)break;
    for(const xs of [.45,.49,.53,.56]){
      if(!await page.locator('[data-action=inspectRig]').count()){
        await click('[data-tab=build]');await click('[data-yard-slot="0"]');await click('[data-action=rackShop]');
      }
      await page.mouse.click(frame.x+frame.width*xs,frame.y+frame.height*ys);
      const picked=page.locator('#panel .focus-block h2');
      if(await picked.count())seen.add(await picked.textContent());
    }
  }
  assert.ok(seen.has('GPU Б/У')&&seen.has('GPU 16 ГБ'),JSON.stringify([...seen]));
  assert.deepEqual(errors,[]);
  console.log('Chrome: two physically separate mounted GPUs are both selectable from the rack close-up.');
}finally{await browser.close();}
