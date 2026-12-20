import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {newGame,dispatch,encode,decode,advance,finance} from '../sim.mjs';
const [bundle,fixture,out]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const report={browser:b.version(),offline:true};
function funded(start='garage'){
  const g=newGame({start});g.cash=g.openingCash=6500;return g;
}
async function ui(seed){
  const c=await b.newContext({viewport:{width:1540,height:940},offline:true,colorScheme:'light',reducedMotion:'reduce'});
  const p=await c.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  await p.addInitScript(saved=>{
    if(!sessionStorage.getItem('freeqa')){localStorage.setItem('rackroom.save.2',saved);sessionStorage.setItem('freeqa','1');}
    const gl=WebGL2RenderingContext.prototype, locate=gl.getUniformLocation, write=gl.uniformMatrix4fv;
    const tagged=new WeakMap(), mats={};
    gl.getUniformLocation=function(program,name){
      const ret=locate.apply(this,arguments);
      if(ret&&['viewMatrix','projectionMatrix'].includes(name))tagged.set(ret,name);
      return ret;
    };
    gl.uniformMatrix4fv=function(loc,...rest){
      if(tagged.has(loc))mats[tagged.get(loc)]=Array.from(rest[1]);
      return write.apply(this,[loc,...rest]);
    };
    window.qaProj=({x,y,z})=>{
      if(!mats.projectionMatrix||!mats.viewMatrix)return null;
      const apply=(m,v)=>[0,1,2,3].map(i=>m[i]*v[0]+m[i+4]*v[1]+m[i+8]*v[2]+m[i+12]*v[3]);
      const vec=apply(mats.projectionMatrix,apply(mats.viewMatrix,[x,y,z,1]));
      const r=document.querySelector('#stage canvas').getBoundingClientRect();
      return {x:r.x+(vec[0]/vec[3]+1)/2*r.width,y:r.y+(1-vec[1]/vec[3])/2*r.height};
    };
  },typeof seed==='string'?seed:encode(seed));
  await p.goto(pathToFileURL(bundle).href);await p.locator('[data-front-action=continue]').click({timeout:6000});
  await p.locator('#front-screen[hidden]').waitFor({state:'attached'});
  const click=selector=>p.locator(selector).click({timeout:5000});
  const act=(name,key)=>click('[data-action='+name+']'+(key===undefined?'':'[data-key="'+key+'"]'));
  const inspect=()=>p.evaluate(()=>localStorage.getItem('rackroom.save.2')).then(decode);
  const snap=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:90});
  const ref=()=>p.locator('#free-placement-status');
  const move=async xyz=>{
    await p.waitForFunction(xyz=>!!qaProj(xyz),xyz,{timeout:4500});
    const {x,y}=await p.evaluate(xyz=>qaProj(xyz),xyz);
    await p.mouse.move(x,y);
    return {x,y};
  };
  const select=async xyz=>{
    const point=await move(xyz);
    assert.equal(await ref().getAttribute('data-valid'),'true',await ref().textContent());
    await p.mouse.click(point.x,point.y);
    await p.locator('[data-action=freeConfirm]:enabled').waitFor();
  };
  const free=async hall=>{
    await click('[data-tab=build]');
    if(hall)await act('switch','freeBuild');
  };
  return {c,p,act,inspect,snap,move,select,free,ref,errors};
}
try{
  const home=await ui(funded('bedroom'));
  await home.free(false);
  await home.act('freeChooseRig','gpu-used');
  await home.act('freeSnap');
  await home.select({x:.36,y:.73,z:-.82});
  await home.snap('desk-preview');
  await home.act('freeConfirm');
  let g=await home.inspect();
  assert.equal(g.rigs[0].placement.surface,'desk');
  const first=g.cash;
  await home.act('freeChooseRig','gpu-used');
  await home.move({x:.36,y:.73,z:-.82});
  assert.equal(await home.ref().getAttribute('data-valid'),'false');
  await home.p.keyboard.press('Escape');
  assert.equal((await home.inspect()).cash,first);
  await home.p.reload();await home.p.locator('[data-front-action=continue]').click();
  await home.p.locator('#front-screen[hidden]').waitFor({state:'attached'});
  assert.equal((await home.inspect()).rigs[0].placement.surface,'desk');
  await home.snap('desk-installed');
  await home.p.locator('[data-tab=shop]').click();
  await home.act('switch','workbench');
  await home.act('wMode','builder');
  const raid=home.p.locator('[data-workshop-input=raid]');
  await raid.click();
  const menu=home.p.getByRole('listbox');
  await menu.waitFor();
  assert.match(await menu.textContent(),/RAID 1/);
  await home.snap('raid-in-game');
  await home.p.keyboard.press('ArrowDown');await home.p.keyboard.press('Enter');
  assert.equal(await raid.inputValue(),'mirror');
  report.homeDesk=true;report.noDoublePurchase=true;report.raidKeyboard=true;
  assert.deepEqual(home.errors,[]);await home.c.close();

  const garage=funded();
  assert.equal(dispatch(garage,'buy',{kind:'gpu-used',slot:0}),null);
  const z=await ui(garage);
  await z.free(false);await z.act('freeMoveRig','1');await z.act('freeSnap');
  await z.select({x:1.55,y:0,z:.18});
  await z.snap('garage-preview');
  await z.act('freeConfirm');
  g=await z.inspect();
  assert.equal(g.rigs[0].id,1);assert.equal(g.rigs[0].placement.surface,'floor');
  await z.act('freeUndo');
  assert.equal(Object.hasOwn((await z.inspect()).rigs[0],'placement'),false);
  assert.ok(Math.abs(finance(await z.inspect()).cashDrift)<1e-8);
  assert.deepEqual(z.errors,[]);await z.c.close();report.garageMoveUndo=true;

  const late=funded(), act=(type,args)=>assert.equal(dispatch(late,type,args),null,type);
  act('buy',{kind:'gpu-used',slot:0});act('mode',{id:1,mode:'mine'});
  advance(late,1);act('swap');act('sellCoins');act('hall');
  const near=await ui(late);
  await near.free(true);await near.act('freeChooseUnit','rack');await near.act('freeRotate');
  await near.select({x:-2.75,y:0,z:1.5});
  await near.act('freeConfirm');
  const rack=(await near.inspect()).systems[1].units[0];
  assert.ok(Math.abs(rack.placement.yaw-Math.PI/2)<1e-6);
  await near.act('walkThird');
  await near.p.keyboard.down('KeyW');await near.p.waitForTimeout(500);await near.p.keyboard.up('KeyW');
  assert.equal(await near.p.locator('canvas').getAttribute('aria-label'),'Прогулка от третьего лица');
  await near.snap('hall-walk');
  assert.deepEqual(near.errors,[]);await near.c.close();report.hallRackRotate=true;

  const old=await readFile(fixture,'utf8'), oldState=decode(old);
  const check=await ui(old);
  const preserved=await check.inspect();
  assert.deepEqual(preserved.rigs,oldState.rigs);assert.deepEqual(preserved.contracts,oldState.contracts);
  assert.equal(preserved.cash,oldState.cash);
  assert.deepEqual(check.errors,[]);await check.c.close();report.oldSave=true;
  await writeFile(out+'/evidence.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await b.close();}
