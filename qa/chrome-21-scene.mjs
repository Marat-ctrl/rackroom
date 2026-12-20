import assert from 'node:assert/strict';
import {writeFile,mkdtemp,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright-core';

const target=await mkdtemp(join(tmpdir(),'rack-scene-'));
const out=await build({stdin:{resolveDir:process.cwd(),contents:`
  import {createRoom} from './room.mjs';
  import {newGame} from './sim.mjs';
  import {previewFreePlacement} from './free-placement.mjs';
  const g=newGame({start:'bedroom'}), scene=createRoom(document.querySelector('main'),()=>{});
  window.hovers=[];window.clicks=[]; window.picks=[];
  const controls={freePlace:{active:true,kind:'rig',type:'gpu-used',yaw:0,
    preview:point=>previewFreePlacement(g,{...point,type:'rig',kind:'gpu-used',quick:true})},
    onFreeHover:p=>{if(p)window.hovers.push(p)},onFreeClick:p=>window.clicks.push(p)};
  const repaint=()=>scene.update(g,null,'normal','eco',[],controls);
  window.switchGarage=()=>{
    g.systems.push({site:'garage',power:true});
    g.room=g.systems.length-1;
    g.rigs.push({id:5,room:g.room,kind:'gpu-used',slot:104,mode:'mine',placement:{x:2,z:-3.19,y:.9265,yaw:0,surface:'bench'}});
    repaint();
    scene.focus(5);
  };
  window.focusRack=()=>scene.focus(2);
  window.switchHall=()=>{
    g.systems.push({units:[{id:2,kind:'rack',slot:0,rotation:0,placement:{x:-2,z:0,y:0,yaw:.7,surface:'floor'}}],layout:'compact',power:true});
    g.room=g.systems.length-1;
    g.rigs.push({id:3,room:g.room,kind:'gpu-used',slot:107,mode:'idle',placement:{x:1.75,z:1.6,y:0,yaw:.8,surface:'floor'}});
    g.rigs.push({id:4,room:g.room,kind:'gpu-used',slot:0,u:4,rack:2,mode:'idle'});
    controls.freePlace.active=false;
    controls.onRig=(id,slot)=>window.picks.push([id,slot]);
    controls.onUnit=(id,slot)=>window.picks.push([id,slot]);
    repaint();
    scene.focus(3);
  };
  repaint();
`},write:false,bundle:true,format:'iife',logLevel:'silent'});
const file=join(target,'placement.html');
await writeFile(file,`<!doctype html><meta charset="utf-8"><style>body{margin:0}main{width:100vw;height:100vh}canvas{display:block;width:100%;height:100%}</style><main></main><script>${out.outputFiles[0].text.replaceAll('</script','<\\/script')}</script>`);
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:960,height:680}});
const errors=[];
page.on('pageerror',error=>errors.push(String(error)));
try{
  await page.goto(pathToFileURL(file).href);
  for(let y=230;y<=480;y+=50)for(let x=350;x<=600;x+=50)await page.mouse.move(x,y);
  const pts=await page.evaluate(()=>window.hovers);
  assert.ok(pts.some(p=>p.support==='floor'));
  assert.ok(pts.some(p=>p.support==='desk'));
  await page.mouse.click(480,380);
  await page.mouse.move(480,380);await page.mouse.down();await page.mouse.move(510,410);await page.mouse.up();
  assert.equal(await page.evaluate(()=>window.clicks.length),1,'a drag never commits');
  await page.evaluate(()=>window.switchGarage());
  await page.waitForTimeout(500);
  let benchPixel=null;
  for(let y=340;y<=565;y+=15){
    await page.mouse.move(480,y);
    if(await page.evaluate(()=>window.hovers.at(-1)?.support==='bench')){benchPixel=y;break;}
  }
  assert.ok(benchPixel,'garage ray reaches real bench top');
  await page.mouse.click(480,benchPixel);
  assert.equal(await page.evaluate(()=>window.clicks.at(-1)?.support),'bench');
  await page.evaluate(()=>window.switchHall());
  await page.waitForTimeout(500);
  await page.mouse.click(480,340);
  assert.deepEqual(await page.evaluate(()=>window.picks),[[3,107]],'standalone hall rig at its true spot is pickable');
  await page.evaluate(()=>window.focusRack());
  await page.waitForTimeout(500);
  await page.mouse.click(480,340);
  assert.deepEqual(await page.evaluate(()=>window.picks),[[3,107],[2,0]],'moved hall rack retains identity at its new coordinates');
  assert.deepEqual(errors,[]);
  console.log('Chrome: desk, floor and bench rays; no drag commit; standalone hall rig and angled rack selected at true positions.');
}finally{await browser.close();await unlink(file);}
