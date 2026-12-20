import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {newGame,dispatch,encode,decode,advance} from '../sim.mjs';
const seed=newGame({start:'garage'});seed.cash=seed.openingCash=15000;
function use(action,args){assert.equal(dispatch(seed,action,args),null)}
use('hall');
for(const [slot,kind] of ['feed','cool','net','ups'].entries())use('build',{kind,slot:slot+1});
use('freeBuy',{type:'rig',kind:'gpu-server',support:'floor',x:1.75,z:1.5});
use('train',{key:'text',name:'Лоцман',quality:'clean',ids:[1]});
advance(seed,12);
use('deploy',{modelId:1,ids:[1]});
use('modelPricing',{modelId:1,mode:'both',apiPrice:.64,subscriptionPrice:14,quota:40});
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
  const p=await b.newPage({offline:true,viewport:{width:1540,height:940},reducedMotion:'reduce'});
  const errors=[];
  p.setDefaultTimeout(40000);
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  await p.addInitScript(saved=>localStorage.setItem('rackroom.save.2',saved),encode(seed));
  const read=async()=>decode(await p.evaluate(()=>localStorage.getItem('rackroom.save.2')));
  const shot=name=>p.screenshot({path:'screenshots/rackos/'+name+'.jpg',quality:90});
  await p.goto(pathToFileURL('dist/Rackroom.html').href);
  await p.click('[data-front-action=continue]');
  await p.click('.mast [data-key=desktop]');
  await p.click('.os-grid [data-os=control]');
  await p.click('.control-nav [data-tab=models]');
  await p.click('[data-action=modelSelect]');
  await p.click('[data-action=issueKey][data-key="0"]');
  assert.equal((await read()).models[0].keys[0].serial,1);
  await p.locator('.key-clients').scrollIntoViewIfNeeded();
  await shot('api-keys');
  await p.click('.os-dock [data-os=desktop]');
  await p.click('.os-grid [data-os=home]');
  await p.locator('.net-page [data-net-page=casino]').first().click();
  async function spend(action,amount){
    const f=p.locator('form[data-net-action='+action+']');
    await f.locator('input[name=amount]').fill(String(amount));
    await f.locator('button').click();
  }
  await spend('worldCasinoDeposit',12);
  await shot('club');
  for(const id of ['color','sum','lotto','reels','wheel','suit','race','dice','plinko']){
    await p.click('[data-table='+id+']');
    await spend('worldCasinoPlay',1);
    assert.equal((await read()).net.world.casino.rounds[0]?.game,id);
    if(id==='reels')await shot('reels');
  }
  assert.deepEqual(errors,[]);
}finally{await b.close()}
