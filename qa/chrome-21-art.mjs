import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {advance,decode,dispatch,encode,newGame} from '../sim.mjs';

const [bundle,fixture,out]=process.argv.slice(2);
if(!bundle||!fixture||!out)throw Error('Usage: chrome-21-art.mjs BUNDLE FIXTURE OUTPUT');
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const starter=newGame({start:'bedroom'}), captures=[];
starter.cash=starter.openingCash=1500;
const apply=(action,args)=>assert.equal(dispatch(starter,action,args),null);
apply('buy',{kind:'gpu-used',slot:0});
apply('mode',{id:1,mode:'mine'});
advance(starter,3);
apply('swap');
apply('sellCoins');
apply('garage');
apply('buy',{kind:'gpu-used',slot:0});
apply('buy',{kind:'gpu-efficient',slot:4});
apply('buy',{kind:'gpu-used',slot:2});
for(const id of [2,3,4])apply('mode',{id,mode:'mine'});
advance(starter,1);
const hall=decode(await readFile(fixture,'utf8'));
hall.room=hall.systems.length-1;

try{
  for(const [name,state,room] of [['home',starter,0],['garage',starter,1],['hall',hall,hall.room]]){
    const c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,offline:true,colorScheme:'dark'});
    const p=await c.newPage(),errors=[];
    p.on('pageerror',err=>errors.push(String(err)));
    p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url());});
    await p.addInitScript(saved=>{
      localStorage.setItem('rackroom.save.2',saved);
      localStorage.setItem('rackroom.graphics.1','standard');
    },encode({...state,room}));
    await p.goto(pathToFileURL(bundle).href);
    const start=p.locator('[data-front-action=continue]:visible');
    if(await p.locator('#front-screen').count())await start.first().click({timeout:8000});
    await p.locator('[data-speed="0"]:visible').click({timeout:8000});
    if(name!=='hall'){
      await p.locator('[data-room="'+(1-room)+'"]').click();
      await p.locator('[data-room="'+room+'"]').click();
    }
    await p.locator('[data-action=toggleInspector]').click();
    await p.locator('[data-action=inside]').click();
    await p.waitForTimeout(500);
    await p.screenshot({path:out+'/'+name+'-game.jpg',quality:90});
    await p.addStyleTag({content:`
      body{margin:0!important;height:100dvh!important;display:block!important;overflow:hidden!important;background:#19262c!important}
      body > *:not(main),main > :not(.floor),.floor > :not(#stage){visibility:hidden!important;pointer-events:none!important}
      main,.floor{position:fixed!important;inset:0!important;width:100vw!important;height:100dvh!important}
    `});
    await p.setViewportSize({width:1280,height:820});
    if(name==='hall'){
      await p.mouse.move(640,510);await p.mouse.down();
      await p.mouse.move(702,509,{steps:10});await p.mouse.up();
    }
    await p.waitForTimeout(650);
    await p.screenshot({path:out+'/'+name+'-clean.jpg',quality:92});
    const client=await c.newCDPSession(p);
    const photo=await client.send('Page.captureScreenshot',{format:'webp',quality:83,fromSurface:true,
      clip:{x:0,y:name==='hall'?100:24,width:1280,height:name==='hall'?720:778,scale:.82}});
    const webp=Buffer.from(photo.data,'base64');
    assert.equal(webp.subarray(8,12).toString(),'WEBP');
    assert.ok(webp.length>5000&&webp.length<180000);
    await writeFile(out+'/'+name+'.webp',webp);

    captures.push({name,room,active:state.rigs.filter(r=>r.room===room&&r.mode!=='idle').length,webpBytes:webp.length});
    assert.deepEqual(errors,[]);
    if(name==='home'){
      await p.reload();
      if(await p.locator('#front-screen').count())await p.locator('[data-front-action=continue]:visible').first().click({timeout:8000});
      await p.locator('[data-speed="0"]:visible').click();
      await p.locator('[data-action=walk]').click();
      await p.keyboard.down('KeyW');
      const near=p.locator('#walk-nearby:visible');
      try{await near.waitFor({timeout:4800});}finally{await p.keyboard.up('KeyW');}
      await p.keyboard.press('KeyE');
      await p.waitForTimeout(340);
      assert.match(await near.innerText(),/Закрыть/i);
      await p.keyboard.down('KeyD');
      try{await p.waitForTimeout(510);}finally{await p.keyboard.up('KeyD');}
      const canvas=p.locator('#stage canvas');
      const bounds=await canvas.boundingBox();
      await p.mouse.move(bounds.x+bounds.width*.5,bounds.y+bounds.height*.5);await p.mouse.down();
      await p.mouse.move(bounds.x+bounds.width*.5+6,bounds.y+bounds.height*.5+46,{steps:10});await p.mouse.up();
      await p.waitForTimeout(280);
      await p.screenshot({path:out+'/home-case-open-verified.jpg',quality:94});
      await p.addStyleTag({content:'body > *:not(main), main > :not(.floor), .floor > :not(#stage){visibility:hidden!important}'});
      await p.screenshot({path:out+'/home-case-open.jpg',quality:94});
      captures.at(-1).caseOpen=true;
    }
    await c.close();
  }
  
  await writeFile(out+'/evidence.json',JSON.stringify({browser:b.version(),offline:true,captures},null,2));
  console.log(JSON.stringify(captures));
}finally{await b.close();}
