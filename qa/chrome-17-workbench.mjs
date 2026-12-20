import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {advance,decode,dispatch,encode,finance,newGame,rigSpec} from '../sim.mjs';
import {workshopPresets} from '../workshop.mjs';
import {partCounts} from '../parts-catalog.mjs';

const [bundle,out,oldFile='/tmp/rackroom17/base/legacy.json']=process.argv.slice(2);
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const result={browser:b.version(),catalog:partCounts,fits:[],verification:[]};
async function open(seed){
  const c=await b.newContext({viewport:{width:1460,height:940},offline:true});
  const p=await c.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  p.on('dialog',d=>d.accept());
  await p.addInitScript(saved=>{
    if(!sessionStorage.getItem('qa17')){
      localStorage.setItem('rackroom.save.2',saved);sessionStorage.setItem('qa17','1');
    }
    let clock=performance.now(), pump=null;
    Object.defineProperty(performance,'now',{value:()=>clock});
    Object.defineProperty(document,'hidden',{value:false});
    const native=setInterval.bind(window);
    window.setInterval=(cb,ms,...a)=>{
      if(ms===125&&!pump){pump=()=>cb(...a);return 123456;}
      return native(cb,ms,...a);
    };
    globalThis.workshopAdvance=count=>{for(let i=0;i<count;i++){clock+=312.5;pump();}};
  },seed);
  await p.goto(pathToFileURL(bundle).href);
  const click=selector=>p.locator(selector).click({timeout:5000});
  const button=(action,key)=>click('[data-action="'+action+'"]'+(key===undefined?'':'[data-key="'+key+'"]'));
  const tab=key=>click('[data-tab='+key+']');
  const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('rackroom.save.2')).game);
  const pause=()=>click('[data-speed="0"]');
  const tick=async hours=>{
    await click('[data-speed="4"]');await p.evaluate(n=>window.workshopAdvance(n),Math.round(hours*8));
    await pause();await p.evaluate(()=>window.workshopAdvance(12));
  };
  const snap=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:90});
  await pause();
  return {c,p,errors,click,button,tab,read,pause,tick,snap};
}
const act=(g,action,args={})=>assert.equal(dispatch(g,action,args),null,action);
const currentCashValid=g=>assert.ok(Math.abs(finance(g).cashDrift)<1e-7);
try{
  const fresh=newGame();fresh.cash=fresh.openingCash=7000;
  fresh.marks.sold=fresh.marks.mined=true;
  const a=await open(encode(fresh));
  await a.tab('shop');await a.button('switch','workbench');
  assert.equal(await a.p.locator('.work-cards article').count(),12);
  await a.button('wCategory','gpu');await a.snap('catalog');
  for(const key of ['gpu-flint-01','gpu-flint-02']){
    await a.p.locator('[data-workshop-input=query]').fill(key);
    await a.button('wCompare',key);
  }
  await a.p.getByRole('region',{name:'Сравнение деталей'}).scrollIntoViewIfNeeded();
  await a.snap('compare');
  await a.button('wMode','builder');await a.p.getByText('Загрузить пресет',{exact:true}).click();await a.button('wPreset','mining');
  await a.snap('pc-draft');
  await a.button('wBuildBuy');
  let saved=await a.read();assert.equal(saved.workshop.builds.length,1);
  await a.button('wMode','stock');await a.button('wInstall','1');
  saved=await a.read();assert.equal(saved.rigs[0].kind,'workshop-1');assert.equal(saved.rigs[0].room,0);
  const starting=rigSpec(saved,saved.rigs[0]);
  await a.tab('shop');await a.click('[data-slot="0"]');await a.button('toggleMining');
  await a.tick(3);const mined=await a.read();assert.ok(mined.alt>0);
  await a.snap('pc-active');
  await a.button('toggleMining');await a.button('switch','workbench');await a.button('wMode','stock');await a.button('wEdit','1');
  await a.button('wChooseSlot','gpus:0');
  await a.p.locator('[data-workshop-input=query]').fill('gpu-flint-02');await a.button('wUse','gpu-flint-02');
  await a.button('wBuildBuy');
  saved=await a.read();
  assert.equal(saved.workshop.builds[0].config.gpus[0],'gpu-flint-02');
  const upgraded=rigSpec(saved,saved.rigs[0]);
  assert.notEqual(starting.rate,upgraded.rate);
  assert.notEqual(starting.kw,upgraded.kw);
  await a.tick(.625);
  await a.tab('shop');await a.click('[data-slot="0"]');await a.button('toggleMining');
  await a.tick(3);const minedAfter=await a.read();
  assert.ok(minedAfter.rigs[0].temp>23);
  currentCashValid(minedAfter);
  result.fits.push({preset:'mining',beforeRate:starting.rate,afterRate:upgraded.rate,beforeKw:starting.kw,afterKw:upgraded.kw});
  assert.deepEqual(a.errors,[]);await a.c.close();

  const hall=newGame();hall.cash=hall.openingCash=26000;hall.marks.sold=hall.marks.mined=true;
  act(hall,'hall');
  for(const [slot,kind] of ['rack','feed','cool','net','ups','rack','cool'].entries())act(hall,'build',{kind,slot});
  const h=await open(encode(hall));
  for(const [i,preset] of ['training','api','storage'].entries()){
    await h.tab('shop');
    await h.click('[data-u="'+i*4+'"]');
    await h.button('switch','workbench');
    await h.button('wMode','builder');
    const presetButton=h.p.locator('[data-action=wPreset][data-key="'+preset+'"]');
    const pickPreset=async()=>{
      if(!await presetButton.isVisible())await h.p.getByText('Загрузить пресет',{exact:true}).click();
      await h.button('wPreset',preset);
    };
    await pickPreset();
    if(preset==='api'){
      await h.button('wChooseSlot','cpu');
      await h.p.locator('[data-workshop-input=query]').fill('cpu-m5-4s');await h.button('wUse','cpu-m5-4s');
      await h.p.getByText('Сокеты процессора и платы не совпадают.',{exact:false}).first().waitFor();
      assert.equal(await h.p.locator('[data-action=wBuild]').isEnabled(),false);
      await pickPreset();
      await h.button('wChooseSlot','psu');
      await h.p.locator('[data-workshop-input=query]').fill('psu-rack-800');await h.button('wUse','psu-rack-800');
      await h.p.getByText('Блоку питания не хватает запаса для пиковой нагрузки.',{exact:false}).first().waitFor();
      assert.equal(await h.p.locator('[data-action=wBuild]').isEnabled(),false);
      await pickPreset();
    }
    await h.button('wBuildBuy');
    await h.button('wMode','stock');await h.button('wInstall',String(i+1));
    const game=await h.read(), r=game.rigs.at(-1), spec=rigSpec(game,r);
    assert.equal(r.u,i*4);
    assert.equal(spec.u,4);
    result.fits.push({preset,u:spec.u,kw:spec.kw,vram:spec.vram,ramGb:spec.ramGb,raid:spec.raid});
  }
  const fitted=await h.read();
  assert.equal(fitted.rigs.length,3);assert.equal(rigSpec(fitted,fitted.rigs[2]).vram,0);
  await h.snap('rack-inventory');
  await h.tab('shop');await h.button('inspectRig','3');await h.button('openStorage','3');
  await h.button('workshopVolume');
  const storage=await h.read();assert.ok(storage.workshopStorage[0].volumeGb>=16);
  await h.snap('storage-volume');
  await h.p.reload();await h.pause();
  assert.equal((await h.read()).workshop.builds.length,3);
  assert.deepEqual(h.errors,[]);await h.c.close();
  result.verification.push('four-builds-from-ui','stable-rack-u','cpu-only-storage','swap-and-output','reload');

  const disks=newGame();disks.cash=disks.openingCash=10000;
  act(disks,'hall');
  for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act(disks,'build',{kind,slot});
  const shelf=disks.systems[1].units.find(x=>x.kind==='rack').id;
  for(const [index,drives] of [['drive-slip-08','drive-slip-08'],Array(4).fill('drive-spindle-01')].entries()){
    act(disks,'workshopBuild',{name:index?'Резерв':'Данные клиента',config:{...workshopPresets.storage.config,drives},buyMissing:true});
    act(disks,'workshopInstall',{id:index+1,rack:shelf,u:index*4});
  }
  act(disks,'workshopVolume',{rigId:1,sizeGb:240});act(disks,'workshopBackup',{rigId:1,targetId:2});advance(disks,2);
  act(disks,'workshopSign',{rigId:1});
  const store=disks.workshopStorage.find(row=>row.rigId===1);store.wear=[1e6,1e6];store.lost=true;advance(disks,2);
  const rescue=await open(encode(disks));
  await rescue.tab('shop');await rescue.button('inspectRig','1');await rescue.button('openStorage','1');
  await rescue.p.getByText('Рабочие данные потеряны.',{exact:false}).waitFor();await rescue.snap('drive-outage');
  await rescue.button('workshopRebuild','0');await rescue.tick(3);await rescue.button('workshopRestore');await rescue.tick(3);
  const recovered=await rescue.read();
  assert.equal(recovered.workshopStorage.find(x=>x.rigId===1).lost,false);
  assert.ok(recovered.workshopContracts[0].down>=2);
  assert.deepEqual(rescue.errors,[]);await rescue.snap('drive-recovery');await rescue.c.close();
  result.verification.push('socket-rejection','psu-peak-rejection','disk-failure-and-restore');
  const legacy=await open(await readFile(oldFile,'utf8'));
  const original=await legacy.read();
  assert.ok(original.contracts.length&&original.models.some(m=>m.phase==='live'));
  await legacy.button('journal');await legacy.p.locator('#import-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
  await legacy.p.getByText('Файл не загружен.',{exact:false}).waitFor();await legacy.p.keyboard.press('Escape');
  assert.deepEqual(await legacy.read(),original);
  await legacy.p.reload();await legacy.pause();assert.deepEqual(await legacy.read(),original);
  assert.deepEqual(legacy.errors,[]);await legacy.c.close();
  result.verification.push('active-1.6-save','bad-import-atomic','offline-no-network');
  await writeFile(out+'/evidence.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await b.close();}
