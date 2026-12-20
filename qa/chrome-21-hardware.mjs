import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {decode} from '../sim.mjs';
const [before,after,fixture,out]=process.argv.slice(2);
const seed=await readFile(fixture,'utf8'), old=decode(seed), modules=old.systems[old.room].units;
const rack=modules.find(m=>m.kind==='rack'), feed=modules.find(m=>m.kind==='feed'&&m.slot>=0)??modules.find(m=>m.kind==='net'&&m.slot>=0);
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const report={browser:b.version(),offline:true};
try{
  for(const [name,bundle] of [['before',before],['after',after]]){
    const c=await b.newContext({viewport:{width:1500,height:925},offline:true,colorScheme:'dark'});
    const p=await c.newPage(),errors=[];
    p.on('pageerror',err=>errors.push(String(err)));
    p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
    await p.addInitScript(saved=>localStorage.setItem('rackroom.save.2',saved),seed);
    await p.goto(pathToFileURL(bundle).href);await p.locator('[data-front-action=continue]').click();
    await p.locator('#front-screen[hidden]').waitFor({state:'attached'});
    await mkdir(out+'/'+name,{recursive:true});
    const action=id=>p.locator('[data-action='+id+']').first().click();
    const tile=slot=>p.locator('[data-yard-slot="'+slot+'"]').click();
    const capture=async id=>{await p.waitForTimeout(380);await p.screenshot({path:out+'/'+name+'/'+id+'.jpg',quality:90});};
    await p.locator('[data-tab=build]').click();
    await tile(rack.slot);await action('inspect');await capture('rack-front');
    await action('inspectRear');await capture('rack-rear');
    if(feed){await tile(feed.slot);await action('inspect');await capture('engineering');}
    await action('walkThird');
    await p.waitForTimeout(250);
    const canvas=p.locator('canvas'), room=await canvas.boundingBox();
    await p.mouse.move(room.x+room.width*.40,room.y+room.height*.5);
    for(let i=0;i<5;i++)await p.mouse.wheel(0,-100);
    await capture('technician');
    await p.keyboard.press('Escape');
    await action('eco');assert.equal(await p.locator('body').evaluate(el=>el.classList.contains('eco')),true);
    await tile(rack.slot);await action('inspect');await capture('rack-eco');
    assert.deepEqual(errors,[]);
    report[name]={rack:rack.id,engineering:feed?.id??null,walk:true,eco:true};
    await c.close();
  }
  await writeFile(out+'/evidence.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await b.close();}
