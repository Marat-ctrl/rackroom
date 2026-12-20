import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import {advance,dispatch,encode,newGame} from '../sim.mjs';
const [bundle,out,stage='before']=process.argv.slice(2);
await mkdir(out,{recursive:true});
const home=newGame({start:'bedroom'});
assert.equal(dispatch(home,'usedGpuOrder'),null);
advance(home,2);
const hall=newGame();hall.cash=hall.openingCash=12000;
const act=(kind,args={})=>assert.equal(dispatch(hall,kind,args),null);
act('hall');
for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot});
act('buy',{kind:'gpu-server',slot:0,u:0});
act('train',{key:'text',name:'Лампа',quality:'standard',ids:[1]});
advance(hall,8);
act('modelPricing',{modelId:1,mode:'both',apiPrice:.54,subscriptionPrice:14.04,quota:40});
act('deploy',{modelId:1,ids:[1]});
advance(hall,4);
const outage=structuredClone(hall);
outage.systems[1].power=false;
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const errors=[];
async function ui(fixture,theme){
  const c=await b.newContext({viewport:{width:1510,height:940},offline:true,colorScheme:theme,reducedMotion:'reduce'});
  const p=await c.newPage();
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  await p.addInitScript(saved=>localStorage.setItem('rackroom.save.2',saved),encode(fixture));
  await p.goto(pathToFileURL(bundle).href);
  await p.locator('[data-front-action=continue]').click();
  await p.locator('[data-speed="0"]:visible').click();
  const action=(id,key)=>p.locator('[data-action='+id+']'+(key===undefined?'':'[data-key="'+key+'"]')).first().click();
  const tab=async id=>{if(stage!=='before'&&['rent','models','finance'].includes(id))await p.locator('[data-tab=business]').click();await p.locator('[data-tab='+id+']:visible').first().click();};
  const capture=async name=>{await p.waitForTimeout(320);await p.screenshot({path:out+'/'+name+'.jpg',quality:90});};
  return {c,p,action,tab,capture};
}
try{
  const a=await ui(home,'light');await a.capture('01-home');
  await a.action('internet');if(stage==='before')await a.p.locator('.net-tabs [data-net-page=used]').click();else await a.p.locator('.net-page [data-net-page=used]').first().click();await a.capture('02-shop');await a.c.close();

  const f=await ui(outage,'dark');await f.action('powerAlert');await f.capture('03-outage');await f.c.close();

  const m=await ui(hall,'dark');await m.tab('models');await m.action('modelSelect','1');
  const billing=m.p.getByRole('heading',{name:stage==='before'?'Продажа доступа':'Продажи',exact:true}).first();
  if(await billing.count())await billing.scrollIntoViewIfNeeded();
  await m.capture('04-sales');await m.c.close();
  assert.deepEqual(errors,[]);
  await writeFile(out+'/evidence.json',JSON.stringify({browser:b.version(),offline:true,stage,errors},null,2));
}finally{await b.close();}
