import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {newGame,dispatch,encode,decode} from '../sim.mjs';
const [bundle='dist/Rackroom.html',out='screenshots/placement']=process.argv.slice(2);
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});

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
  await p.goto(pathToFileURL(bundle).href);await p.locator('[data-front-action=continue]').click({timeout:45000});
  await p.locator('#front-screen[hidden]').waitFor({state:'attached'});
  const click=selector=>p.locator(selector).click({timeout:45000});
  const act=(name,key)=>click('[data-action='+name+']'+(key===undefined?'':'[data-key="'+key+'"]'));
  const inspect=()=>p.evaluate(()=>localStorage.getItem('rackroom.save.2')).then(decode);
  const snap=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:90});
  const ref=()=>p.locator('#free-placement-status');
  const move=async xyz=>{
    await p.waitForFunction(xyz=>!!qaProj(xyz),xyz,{timeout:45000});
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
  return {p,act,inspect,snap,select,errors};
}
try{
  const seed=funded('bedroom');
  dispatch(seed,'buy',{kind:'gpu-used',slot:0});
  const home=await ui(seed);
  await home.p.click('#free-shortcut');
  await home.act('moveFurniture','desk');
  await home.act('freeRotate');
  await home.select({x:1.75,y:0,z:-.25});
  await home.act('freeConfirm');
  await home.p.waitForTimeout(500);
  await home.snap('desk-moved');
  await home.p.click('.mast [data-key=desktop]');
  await home.p.waitForSelector('.os-grid');
  await home.snap('desk-os');
  await home.p.keyboard.press('Escape');
  await home.act('freeUndo');
  await home.act('homePower');
  await home.act('freeChooseRig','asic');
  await home.select({x:1.75,y:0,z:1.5});
  await home.snap('preview');
  await home.act('freeConfirm');
  assert.equal((await home.inspect()).rigs[1].placement.surface,'floor');
  await home.snap('installed');
  await home.act('managePlaced','2');
  await home.snap('manage');
  await home.act('toggleMining');
  assert.equal((await home.inspect()).rigs[1].mode,'mine');
  await home.p.reload();
  await home.p.click('[data-front-action=continue]');
  await home.p.waitForSelector('#front-screen[hidden]',{state:'attached'});
  assert.equal((await home.inspect()).rigs[1].mode,'mine');
  assert.deepEqual(home.errors,[]);
  await home.snap('mining');
  await home.p.context().close();
  for(const site of ['garage','hall']){
    const save=funded();
    if(site==='hall')assert.equal(dispatch(save,'hall'),null);
    const room=await ui(save);
    await room.p.click('#free-shortcut');
    await room.act('moveFurniture',site==='hall'?'cart':'shelf');
    await room.select({x:-2,y:0,z:1.5});
    await room.act('freeConfirm');
    await room.act('freeChooseRig','gpu-server');
    await room.select({x:1.75,y:0,z:1.5});
    await room.act('freeConfirm');
    await room.p.waitForTimeout(800);
    assert.equal((await room.inspect()).rigs[0].placement.surface,'floor');
    await room.snap(site);
    assert.deepEqual(room.errors,[]);
    await room.p.context().close();
  }
  console.log('OK');
}finally{await b.close()}
