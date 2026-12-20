import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {decode,dispatch,encode,finance,newGame,roomLoad} from '../sim.mjs';
import {garageArchiveDisk} from '../garage-client.mjs';

const [bundle,out='/tmp/rack20-evidence']=process.argv.slice(2);
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const report={browser:b.version(),offline:true};
async function setup(seed,controlled,colorScheme='light'){
  const c=await b.newContext({viewport:{width:1510,height:940},offline:true,colorScheme,reducedMotion:'reduce'});
  const p=await c.newPage(),error=[];
  p.on('pageerror',err=>error.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))error.push(req.url());});
  await p.addInitScript(({saved,controlled})=>{
    if(!sessionStorage.getItem('cycle-test')){localStorage.setItem('rackroom.save.2',saved);sessionStorage.setItem('cycle-test','1');}
    if(!controlled)return;
    let clock=performance.now(),run=null;
    Object.defineProperty(performance,'now',{value:()=>clock});
    const interval=setInterval.bind(window);
    window.setInterval=(cb,ms,...a)=>{if(ms===125&&!run){run=()=>cb(...a);return 123456;}return interval(cb,ms,...a);};
    window.qaCycle=count=>{for(let i=0;i<count;i++){clock+=312.5;run();}};
  },{saved:encode(seed),controlled});
  await p.goto(pathToFileURL(bundle).href,{waitUntil:'domcontentloaded'});
  const go=async()=>{
    await p.locator('[data-front-action=continue]').click({timeout:6500});
    await p.locator('#front-screen[hidden]').waitFor({state:'attached'});
  };await go();
  const act=(type,key)=>p.locator('[data-action="'+type+'"]'+(key===undefined?'':'[data-key="'+key+'"]')).first().click({timeout:6500});
  const read=()=>p.evaluate(()=>localStorage.getItem('rackroom.save.2')).then(decode);
  const speed=level=>p.locator('#internet[open] [data-net-speed="'+level+'"],body:not(:has(#internet[open])) [data-speed="'+level+'"]').click({timeout:6500});
  const tick=async hours=>{
    await speed(4);
    await p.evaluate(n=>qaCycle(n),Math.round(hours*8));
    await speed(0);
    await p.evaluate(()=>qaCycle(12));
  };
  const nav=async()=>{
    await p.locator('[data-tab=rent]').click();
    await act('switch','garageClient');
  };
  const snap=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:90});
  return {c,p,go,act,read,tick,speed,nav,snap,error};
}
try{
  const fresh=newGame({start:'bedroom'});fresh.cash=fresh.openingCash=285;
  assert.equal(dispatch(fresh,'buy',{kind:'gpu-used',slot:0}),null);
  fresh.marks.sold=true;
  const x=await setup(fresh,true);
  await x.act('garage');
  await x.p.getByText('Собрать архив к утру', {exact:false}).first().waitFor();
  await x.snap('01-заказ');
  const opening=(await x.read()).cash;
  await x.act('clientAccept');
  assert.equal((await x.read()).cash,opening+22);
  await x.act('clientShop','used');
  const offer=x.p.locator('.net-part [data-net-action=shopAdd][data-id='+garageArchiveDisk+']');
  assert.equal(await x.p.locator('.net-part').count(),1);
  await offer.click();
  await x.p.locator('form[data-net-action=shopCheckout] button[type=submit]').click();
  assert.equal((await x.read()).workshop?.stock[garageArchiveDisk]??0,0);
  await x.tick(5.25);
  const landed=await x.read();
  assert.equal(landed.workshop.stock[garageArchiveDisk],1);
  assert.ok(landed.workshop.usedDrives[garageArchiveDisk][0]>=.45);
  await x.p.keyboard.press('Escape');
  await x.act('clientReserve','used');
  let live=await x.read();
  assert.equal(live.garageClient.current.stage,'processing');
  assert.equal(live.workshop.stock[garageArchiveDisk],undefined);
  assert.ok(roomLoad(live).kw>=.18);
  const before=live.garageClient.current.remaining;
  await x.p.locator('[data-tab=system]').click();await x.act('power');
  await x.tick(.5);
  live=await x.read();
  assert.equal(live.garageClient.current.remaining,before);
  await x.act('power');
  await x.nav();
  await x.tick(2);
  assert.ok((await x.read()).last.power>=.18);
  await x.snap('02-в-работе');
  await x.tick(10);
  live=await x.read();
  assert.equal(live.garageClient.current.stage,'invoice');
  const invoice=live.garageClient.current;
  await x.tick(Math.max(0,invoice.expected+.50-live.hour));
  await x.p.getByText('Оплату задержали',{exact:true}).waitFor();
  await x.snap('03-задержка-оплаты');
  live=await x.read();
  assert.equal(live.garageClient.fulfilled,0);
  assert.ok(live.net.world.inbox.some(r=>r.id.endsWith('-late')));
  assert.equal(live.ledger.filter(r=>r.label.startsWith('Аренда: Студия')).length,0);
  await x.p.reload();await x.go();await x.nav();
  assert.equal((await x.read()).garageClient.current.stage,'invoice');
  await x.tick(invoice.due-(await x.read()).hour+1);
  live=await x.read();
  assert.equal(live.garageClient.current.stage,'paid');assert.equal(live.garageClient.reputation,1);
  assert.equal(live.workshop.stock[garageArchiveDisk],1);
  assert.ok(live.workshop.usedDrives[garageArchiveDisk][0]>landed.workshop.usedDrives[garageArchiveDisk][0]);
  assert.equal(live.ledger.find(r=>r.label.startsWith('Аренда: Студия')).sum,70);
  assert.equal(live.ledger.filter(r=>r.label.startsWith('Аренда: Студия')).length,1);
  assert.ok(Math.abs(finance(live).cashDrift)<1e-8);
  assert.ok(await x.p.locator('[data-action=clientRepeat]').isVisible());
  await x.snap('04-повторный-заказ');
  await x.p.locator('[data-tab=system]').click();await x.act('switch','career');
  for(const path of ['mining','rental','ai'])await x.act('careerJoin',path);
  live=await x.read();assert.deepEqual(Object.keys(live.career).sort(),['ai','mining','rental','version']);
  await x.snap('05-специализации');
  report.studio={advance:22,settled:70,rep:1,usedDrive:landed.workshop.usedDrives[garageArchiveDisk][0],
    wearAfter:live.workshop.usedDrives[garageArchiveDisk][0],temporaryPowerLoss:true,invoiceSurvivedReload:true,
    checkedPaths:Object.keys(live.career).filter(x=>x!=='version')};
  assert.deepEqual(x.error,[]);await x.c.close();

  const home=newGame({start:'bedroom'});home.cash=home.openingCash=700;
  assert.equal(dispatch(home,'buy',{kind:'gpu-used',slot:0}),null);
  home.maintenance={parts:{fan:1,psu:0,drive:0},wear:{1:{fan:32,psu:98,drive:97}},jobs:[],history:[],failures:[]};
  const y=await setup(home,false,'dark');
  await y.act('walkThird');
  const canvas=y.p.locator('canvas');
  assert.equal(await canvas.getAttribute('aria-label'),'Прогулка от третьего лица');
  await y.p.keyboard.down('KeyW');
  try{await y.p.locator('#walk-nearby:visible').waitFor({timeout:4700});}
  finally{await y.p.keyboard.up('KeyW');}
  await y.p.keyboard.press('KeyE');
  await y.p.getByText('Доступ открыт.',{exact:true}).waitFor({timeout:4500});
  assert.equal(await canvas.getAttribute('aria-label'),'Прогулка от третьего лица');
  await y.snap('06-осмотр');
  await y.p.locator('[data-speed="0"]').click();
  await y.act('walkReplace','1');live=await y.read();
  assert.equal(live.maintenance.parts.fan,0);
  assert.equal(live.maintenance.jobs.length,1);
  assert.equal(live.maintenance.jobs[0].kind,'fan');
  await y.p.locator('[data-speed="4"]').click();
  await y.p.waitForFunction(()=>JSON.parse(localStorage.getItem('rackroom.save.2')).game.maintenance.history.length>0,undefined,{timeout:10000});
  live=await y.read();
  assert.ok(live.maintenance.wear[1].fan>=99);
  assert.equal(live.maintenance.history[0].kind,'fan');
  await y.p.locator('[data-speed="0"]').click();
  await y.snap('07-замена');
  assert.deepEqual(y.error,[]);await y.c.close();
  report.walkup={thirdPerson:true,caseOpened:true,replaced:'fan',conditionBefore:32,conditionAfter:live.maintenance.wear[1].fan,
    installedSpareConsumed:true};
  await writeFile(out+'/evidence.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await b.close();}
