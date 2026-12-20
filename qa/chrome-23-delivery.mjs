import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import {mkdir} from 'node:fs/promises';
import {advance,dispatch,encode,newGame} from '../sim.mjs';
import {deliveryArea} from '../bedroom.mjs';

const [bundle,out='/tmp/rackroom23-scene']=process.argv.slice(2);
await mkdir(out,{recursive:true});
const seed=newGame({start:'bedroom'});
assert.equal(dispatch(seed,'usedGpuOrder',{}),null);
advance(seed,2);
assert.equal(seed.usedGpu.phase,'delivered');
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try{
  const c=await browser.newContext({viewport:{width:1510,height:940},offline:true,colorScheme:'dark'});
  const p=await c.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  await p.addInitScript(saved=>{
    localStorage.setItem('rackroom.save.2',saved);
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
    window.projectPoint=({x,y,z})=>{
      if(!mats.projectionMatrix||!mats.viewMatrix)return null;
      const apply=(m,v)=>[0,1,2,3].map(i=>m[i]*v[0]+m[i+4]*v[1]+m[i+8]*v[2]+m[i+12]*v[3]);
      const vec=apply(mats.projectionMatrix,apply(mats.viewMatrix,[x,y,z,1]));
      const r=document.querySelector('#stage canvas').getBoundingClientRect();
      return {x:r.x+(vec[0]/vec[3]+1)/2*r.width,y:r.y+(1-vec[1]/vec[3])/2*r.height};
    };
  },encode(seed));
  await p.goto(pathToFileURL(bundle).href);await p.locator('[data-front-action=continue]').click();
  await p.locator('#front-screen[hidden]').waitFor({state:'attached'});
  await p.locator('[data-speed="0"]').click();
  const phase=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rackroom.save.2')).game.usedGpu.phase);
  const position=async state=>{
    const bounds=deliveryArea(state);
    const point={x:bounds.x,y:bounds.y+bounds.height*.6,z:bounds.z};
    await p.waitForFunction(point=>window.projectPoint(point),point);
    return p.evaluate(point=>window.projectPoint(point),point);
  };
  const screen=async tag=>p.screenshot({path:out+'/'+tag+'.jpg',quality:90});
  await screen('01-delivered');
  let hit=await position('delivered');
  await p.mouse.move(hit.x,hit.y);
  assert.equal(await p.locator('#stage canvas').evaluate(el=>el.style.cursor),'pointer');
  await p.mouse.click(hit.x,hit.y);
  assert.equal(await phase(),'open');
  await screen('02-unpacked');
  hit=await position('open');
  await p.mouse.click(hit.x,hit.y);
  assert.equal(await phase(),'installed');
  await screen('03-installed');
  await p.locator('[data-action=usedGpuTest]').first().click();
  assert.equal(await phase(),'testing');
  await screen('04-testing');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({browser:browser.version(),offline:true,directBoxHit:true,directCardHit:true,install:true,testButton:true}));
}finally{await browser.close();}
