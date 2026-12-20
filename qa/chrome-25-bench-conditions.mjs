import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {dispatch,encode,decode,newGame,finance} from '../sim.mjs';
const [bundle,out]=process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const seed=newGame();seed.cash=seed.openingCash=6000;
const add=(kind,args)=>assert.equal(dispatch(seed,kind,args),null);
add('buy',{kind:'gpu-used',slot:0});add('buy',{kind:'gpu-used',slot:1});add('buy',{kind:'gpu-used',slot:2});
add('mode',{id:2,mode:'mine'});add('mode',{id:3,mode:'mine'});
async function run(profile,mutate,{attemptBusy=false,photo}={}){
  const g=structuredClone(seed);mutate(g);
  const c=await browser.newContext({viewport:{width:1510,height:940},offline:true,colorScheme:'dark'});
  const p=await c.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  await p.addInitScript(saved=>{
    localStorage.setItem('rackroom.save.2',saved);
    let clock=performance.now(), pump=null;
    Object.defineProperty(performance,'now',{value:()=>clock});
    Object.defineProperty(document,'hidden',{value:false});
    const native=window.setInterval.bind(window);
    window.setInterval=(cb,ms,...a)=>{
      if(ms===125&&!pump){pump=()=>cb(...a);return 123456;}
      return native(cb,ms,...a);
    };
    globalThis.qaAdvance=count=>{for(let i=0;i<count;i++){clock+=312.5;pump();}};
  },encode(g));
  await p.goto(pathToFileURL(bundle).href);await p.locator('[data-front-action=continue]').click();
  await p.locator('.mast [data-action=internet]').click();
  await p.locator('[data-net-page=bench]:visible').first().click();
  const form=p.locator('[data-net-action=benchStart]');
  if(attemptBusy)assert.ok(await form.locator('option[value="2"]').isDisabled());
  await form.locator('[name=rigId]').selectOption('1');await form.locator('[name=profile]').selectOption(profile);
  await form.locator('[name=length]').selectOption('long');await form.locator('button').click();
  await p.locator('.bench-active').waitFor();
  await p.locator('[data-net-speed="4"]').click();await p.evaluate(()=>qaAdvance(27));
  await p.locator('[data-net-speed="0"]').click();await p.evaluate(()=>qaAdvance(11));
  await p.locator('.bench-report').waitFor();
  const saved=decode(await p.evaluate(()=>localStorage.getItem('rackroom.save.2')));
  assert.ok(Math.abs(finance(saved).cashDrift)<1e-8);
  assert.equal(saved.bench.active,null);
  assert.deepEqual(errors,[]);
  if(photo)await p.screenshot({path:out+'/'+photo+'.jpg',quality:90});
  await c.close();
  return saved.bench.history[0];
}
try{
  const cold=await run('gpu',g=>{g.systems[0].cool=2;},{attemptBusy:true});
  const hot=await run('gpu',()=>{},{photo:'01-hot-gpu'});
  const peak=report=>Math.max(...report.samples.map(s=>s.temp));
  assert.ok(peak(cold)<peak(hot));assert.ok(hot.samples.some(s=>s.throttle>.01));
  const ready=g=>{g.rigs[0].kind='gpu-efficient';g.systems[0].cool=2;g.rigs[1].mode='idle';g.rigs[2].mode='idle';};
  const fast=await run('api',ready);
  const slow=await run('api',g=>{ready(g);g.systems[0].provider={active:'loop-300',nextBill:24,pending:null,suspended:false};},{photo:'02-slow-api'});
  const last=r=>r.samples.at(-1);
  // A higher load is required for 300 Mb/s to be the limiting factor.
  assert.equal(last(fast).local,last(slow).local);
  assert.equal(last(fast).net,1);assert.equal(last(slow).net,.3);
  assert.ok(last(slow).network<last(fast).network);assert.ok(last(slow).value<last(fast).value);
  const result={browser:browser.version(),offline:true,busyRigBlocked:true,cooling:{normalC:peak(cold),hotC:peak(hot)},api:{fast:last(fast),slow:last(slow)}};
  await writeFile(out+'/evidence.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();}
