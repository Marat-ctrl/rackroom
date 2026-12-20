import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {encode,newGame,finance} from '../sim.mjs';
const [bundle,out,loaded='/tmp/rackroom16/base/loaded-hall.json']=process.argv.slice(2);
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const results={browser:b.version()};
async function open(seed){
  const c=await b.newContext({viewport:{width:1460,height:940},offline:true});
  const p=await c.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('dialog',d=>d.accept());
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  await p.addInitScript(saved=>{
    if(!sessionStorage.getItem('qa16')){
      sessionStorage.setItem('qa16','1');
      localStorage.setItem('rackroom.save.2',saved);
    }
    let clock=performance.now(), pump=null;
    Object.defineProperty(performance,'now',{value:()=>clock});
    Object.defineProperty(document,'hidden',{value:false});
    const native=setInterval.bind(window);
    window.setInterval=(cb,ms,...a)=>{
      if(ms===125&&!pump){pump=()=>cb(...a);return 123456;}
      return native(cb,ms,...a);
    };
    globalThis.qaAdvance=count=>{for(let i=0;i<count;i++){clock+=312.5;pump();}};
  },seed);
  await p.goto(pathToFileURL(bundle).href);
  const click=selector=>p.locator(selector).click({timeout:6000});
  const button=(action,key)=>click('[data-action="'+action+'"]'+(key===undefined?'':'[data-key="'+key+'"]'));
  const tab=key=>click('[data-tab='+key+']');
  const read=(key='rackroom.save.2')=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key);
  const pause=()=>click('[data-speed="0"]');
  const tick=async hours=>{
    await click('[data-speed="4"]');await p.evaluate(n=>window.qaAdvance(n),Math.round(hours*8));
    await pause();await p.evaluate(()=>window.qaAdvance(10));
  };
  const snap=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:90});
  await pause();
  return {c,p,errors,click,button,tab,read,pause,tick,snap};
}
try{
  const fresh=newGame();
  fresh.cash=fresh.openingCash=6500;fresh.hour=62;fresh.marks.sold=fresh.marks.mined=true;
  const a=await open(encode(fresh));
  await a.tab('system');await a.button('pickLayout','retrofit');await a.button('hall');
  for(const [slot,kind] of [[0,'feed-high'],[1,'cool-row'],[2,'net'],[3,'rack']]){
    await a.button('unitKind',kind);await a.click('[data-yard-slot="'+slot+'"]');await a.button('placeUnit');
  }
  await a.click('[data-yard-slot="3"]');await a.button('rackShop');
  await a.click('[data-u="0"]');await a.button('buy','gpu-compact');
  await a.click('[data-u="2"]');await a.button('buy','gpu-compact');
  await a.button('inspect');await a.snap('new-hardware');
  const placed=await a.read();
  assert.equal(placed.systems[1].layout,'retrofit');
  assert.equal(placed.systems[1].units.find(u=>u.kind==='feed').variant,'feed-high');
  assert.deepEqual(placed.rigs.map(r=>r.u),[0,2]);
  await a.tab('rent');await a.button('openSpecial');
  await a.p.locator('[data-special-rig="0"][value="1"]').check();
  await a.p.locator('[data-special-rig="0"][value="2"]').check();
  await a.snap('contract-before');
  await a.button('specialSign');
  const signed=await a.read();
  assert.equal(signed.specialContracts[0].phase,'active');
  assert.deepEqual(signed.rigs.map(r=>r.mode),['rent','rent']);
  await a.tick(7.5);await a.button('powerAlert');
  await a.p.locator('.dispatch-incident.live').waitFor();
  await a.snap('contract-outage');
  await a.tick(11);
  const paid=await a.read();
  assert.equal(paid.specialContracts[0].phase,'complete');
  assert.ok(paid.specialContracts[0].down>=1.5);
  assert.equal(paid.specialContracts[0].payout,560);
  assert.ok(Math.abs(finance(paid).cashDrift)<1e-7);
  await a.tab('rent');await a.button('openSpecial');await a.snap('contract-paid');
  assert.deepEqual(a.errors,[]);
  await a.c.close();
  results.contract={payout:paid.specialContracts[0].payout,outage:paid.specialContracts[0].down,cashDrift:finance(paid).cashDrift};

  const initial=await readFile(loaded,'utf8');
  const x=await open(initial);
  const baseline=await x.read();
  await x.button('journal');await x.p.locator('#import-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
  await x.p.getByText('Файл не загружен.',{exact:false}).waitFor();await x.p.keyboard.press('Escape');
  assert.deepEqual(await x.read(),baseline);
  await x.tab('system');await x.button('switch','challenges');
  await x.button('challengeEnter','heat-week');await x.snap('heat-week-start');
  await x.tab('system');await x.button('openDispatch');await x.button('dispatchMode','critical');
  await x.tick(25);
  await x.p.reload();await x.pause();
  const heatKey='rackroom.scenario.heat-week.1';
  assert.equal((await x.read(heatKey)).challenge.id,'heat-week');
  await x.tick(144);
  const heat=await x.read(heatKey);
  assert.equal(heat.challenge.status,'won');
  assert.equal((await x.p.evaluate(()=>JSON.parse(localStorage.getItem('rackroom.score.heat-week.1')))).id,'heat-week');
  await x.snap('heat-week-won');
  await x.button('challengeExit');assert.deepEqual(await x.read(),baseline);
  await x.button('switch','challenges');await x.button('challengeEnter','live-move');await x.snap('live-move-start');
  const moveKey='rackroom.scenario.live-move.1';
  const migrate=await x.read(moveKey);
  assert.equal(migrate.challenge.id,'live-move');
  await x.tick(15);
  await x.button('enterpriseLaunch',migrate.challenge.programId);
  await x.button('enterpriseHandover',migrate.challenge.programId);
  await x.tick(41);
  const moved=await x.read(moveKey);
  assert.equal(moved.challenge.status,'won');
  assert.equal(moved.challenge.downtime,0);
  assert.ok(moved.challenge.paid>0);
  await x.snap('live-move-won');
  await x.button('challengeExit');assert.deepEqual(await x.read(),baseline);
  assert.deepEqual(x.errors,[]);
  await x.c.close();
  results.challenges={heat:heat.challenge.status,heatDowntime:heat.challenge.downtime,move:moved.challenge.status,moveDowntime:moved.challenge.downtime,movePaid:moved.challenge.paid,isolatedBoth:true};
  await writeFile(out+'/evidence.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await b.close();}
