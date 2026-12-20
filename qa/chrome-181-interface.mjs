import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const [bundle,fixture,out='/tmp/rack181-evidence',mode='check']=process.argv.slice(2);
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const seed=await readFile(fixture,'utf8');
const errors=[], measurements=[];
try{
  const c=await b.newContext({viewport:{width:1460,height:940},offline:true,colorScheme:'light'});
  const p=await c.newPage();
  p.on('pageerror',err=>errors.push(String(err)));
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
  await p.addInitScript(saved=>{
    localStorage.setItem('rackroom.save.2',saved);
    let at=performance.now(), pump=null;
    Object.defineProperty(performance,'now',{value:()=>at});
    const interval=window.setInterval.bind(window);
    window.setInterval=(cb,ms,...a)=>{if(ms===125&&!pump){pump=()=>cb(...a);return 123456;}return interval(cb,ms,...a);};
    window.qaTick=()=>{for(let i=0;i<32;i++){at+=312.5;pump();}};
  },seed);
  const click=selector=>p.locator(selector).click({timeout:4000});
  const snap=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:90});
  const go=page=>click('#internet .net-tabs [data-net-page='+page+']');
  await p.goto(pathToFileURL(bundle).href);
  await p.waitForURL(/\/dist\/Rackroom\.html$/);
  if(await p.locator('#front-screen').count()){
    await p.locator('[data-front-action=continue]').click();
    await p.locator('#front-screen[hidden]').waitFor({state:'attached'});
  }
await click('[data-speed="0"]');
  await click('[data-view=heat]');
  for(const [w,h] of [[1920,1080],[1460,940],[1140,740],[950,660],[820,660],[700,600],[390,740],[320,640]]){
    await p.setViewportSize({width:w,height:h});
    const geometry=await p.evaluate(()=>{
      const r=id=>document.querySelector(id).getBoundingClientRect();
      const dock=r('.stage-tools'), tips=r('#instructions'), legend=r('#view-legend'), mast=r('.mast'), stage=r('.floor'), inspector=r('#inspector');
      const intersect=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
      return {tipsDock:intersect(tips,dock),legendDock:intersect(legend,dock),tipsLegend:intersect(tips,legend),
        dockOffscreen:innerWidth>740?Math.max(0,dock.bottom-innerHeight):0,dockInspector:intersect(dock,inspector),legendInspector:intersect(legend,inspector),stageBehindMast:Math.max(0,mast.bottom-stage.top),docX:document.documentElement.scrollWidth>innerWidth};
    });
    measurements.push({w,h,...geometry});
  }
  await p.setViewportSize({width:1460,height:940});
  await p.locator('[data-action=internet]').first().click();await go('bank');
  const bank=key=>p.locator('form[data-net-action='+key+']');
  const open=id=>bank('bankOpen').filter({has:p.locator('input[name=account][value='+id+']')}).locator('button').click();
  await open('relay-current');await open('north-current');
  const transfer=bank('bankTransfer');
  await transfer.locator('[name=to]').selectOption('north-current');
  await transfer.locator('[name=amount]').fill('35.75');
  await transfer.locator('button').focus();
  await click('#internet [data-net-speed="4"]');
  await p.evaluate(()=>qaTick());
  const draft={to:await transfer.locator('[name=to]').inputValue(),amount:await transfer.locator('[name=amount]').inputValue()};
  await click('#internet [data-net-speed="0"]');
  await go('retail');
  await p.waitForFunction(()=>[...document.querySelectorAll('.net-part img')].every(i=>i.complete&&i.naturalWidth>0));
  await snap('retail');
  const hasImages=await p.locator('.net-part .part-art').count();
  await go('home');
  await p.waitForFunction(()=>[...document.querySelectorAll('.net-page img')].every(i=>i.complete&&i.naturalWidth>0));
  await snap('home');
  const homeImages=await p.locator('.net-page .site-art').count();
  for(const [w,h] of [[820,650],[515,635],[390,700],[320,640]]){
    await p.setViewportSize({width:w,height:h});await go('retail');
    const net=await p.locator('#internet').evaluate(d=>{
      const content=d.querySelector('.net-page'), head=d.querySelector('.net-head'), tabs=d.querySelector('.net-tabs');
      return {hasX:d.scrollWidth>d.clientWidth+1,visiblePage:content.clientHeight, head:head.clientHeight,tabs:tabs.clientHeight};
    });
    measurements.push({w,h,dialog:net});
  }
  await p.setViewportSize({width:1460,height:940});
  await go('home');await p.keyboard.press('Escape');
  await click('[data-action=walkThird]');
  const walkHelpVisible=await p.locator('.camera-note').isVisible();
  await p.keyboard.press('Escape');
  await p.getByRole('button',{name:'Железо',exact:true}).click();
  await click('[data-action=switch][data-key=workbench]');
  const workImages=await p.locator('.work-part .part-art').count();
  await p.waitForFunction(()=>[...document.querySelectorAll('.work-part img')].every(i=>i.complete&&i.naturalWidth>0));
  await snap('workshop');
  const report={browser:b.version(),offline:true,draft,hasImages,homeImages,workImages,walkHelpVisible,measurements,errors};
  await writeFile(out+'/evidence.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
  if(mode==='check'){
    assert.deepEqual(errors,[]);
    assert.deepEqual(draft,{to:'north-current',amount:'35.75'});
    assert.ok(hasImages>=5&&homeImages>=1&&workImages>=1);
    assert.ok(walkHelpVisible);
    for(const m of measurements){
      if(m.dialog){assert.ok(!m.dialog.hasX&&m.dialog.visiblePage>=250,JSON.stringify(m));continue;}
      assert.ok(m.tipsDock<=1&&m.legendDock<=1&&m.tipsLegend<=1&&m.dockOffscreen<=1&&m.dockInspector<=1&&m.legendInspector<=1&&!m.docX,JSON.stringify(m));
    }
  }
  await c.close();
}finally{await b.close();}
