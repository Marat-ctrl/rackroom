import {_electron as electron} from 'playwright-core';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const app=await electron.launch({executablePath:process.argv[2]||'node_modules/electron/dist/Electron.app/Contents/MacOS/Electron',args:process.argv[2]?['--user-data-dir='+await mkdtemp(join(tmpdir(),'rackqa'))]:['.'],env:{...process.env,RACK_TEST_PROFILE:await mkdtemp(join(tmpdir(),'rackqa'))}});
try{
const p=await app.firstWindow();
p.on('pageerror',e=>console.error(e.message));
p.setDefaultTimeout(45000);
await p.click('[data-front-action=new]');
await p.click('[data-action=starterFocus]');
await p.click('.starter-product button');
await p.click('#internet [data-action=toggleMining]');
await p.waitForFunction(()=>document.querySelector('[data-action=toggleMining]')?.textContent.includes('Остановить'));
await p.click('.control-nav [data-tab=coinDesk]');
await p.waitForSelector('#internet [data-action=swap]');
await p.click('.control-nav [data-tab=shop]');
await p.click('#internet [data-action=toggleMining]');
await p.waitForFunction(()=>document.querySelector('[data-action=toggleMining]')?.textContent.includes('Майнить'));
await p.click('#internet [data-action=toggleMining]');
await p.click('.os-dock [data-os=desktop]');
const snap=async name=>{await p.waitForTimeout(500);const data=await app.evaluate(async({BrowserWindow})=>(await BrowserWindow.getAllWindows()[0].capturePage()).toJPEG(85).toString('base64'));await (await import('node:fs/promises')).writeFile('../screenshots/rackos/'+name+'.jpg',Buffer.from(data,'base64'))};
await snap('mac');
await p.click('.os-dock [data-os=control]');
await snap('control');
await p.click('.os-dock [data-os=notes]');
await p.fill('.os-tool textarea','QA');
await p.click('.os-tool [title=Свернуть]');
await p.click('.os-dock [data-os=notes]');
assert.equal(await p.inputValue('.os-tool textarea'),'QA');
await p.click('.os-tool [title=Закрыть]');
if(process.env.RACK_DESK_ONLY==='1'){
  assert.ok(await p.evaluate(()=>document.body.classList.contains('desk-camera')));
  await p.click('#internet [data-action=openFree]');
  await p.waitForSelector('[data-action=freeChooseRig][data-key=asic]');
  await p.click('[data-action=freeChooseRig][data-key=asic]');
  await p.click('[data-action=freeCancel]');
  await p.waitForFunction(()=>!document.body.classList.contains('desk-camera'));
  await p.click('.mast [data-key=desktop]');
  await p.waitForSelector('.os-grid');
  await snap('seated-mac');
  assert.ok(await p.evaluate(()=>document.body.classList.contains('desk-camera')));
}else{
for(const id of ['google','youtube']){
await p.click('.os-dock [data-os='+id+']');
await p.waitForTimeout(3800);
console.log(await app.evaluate(({webContents})=>webContents.getAllWebContents().map(w=>[w.getTitle(),w.getURL().slice(0,90)])));

if(id==='youtube'){
await p.fill('.os-web input','https://www.youtube.com/watch?v=jNQXAC9IVRw');
await p.press('.os-web input','Enter');
let played=false;
for(let attempt=0;attempt<12;attempt++){
  await p.waitForTimeout(3000);
  const state=await app.evaluate(async({webContents},attempt)=>{
    const w=webContents.getAllWebContents().find(w=>w.getURL().includes('youtube.com'));
    if(!w)return null;
    const status=await w.executeJavaScript(`(()=>{const v=document.querySelector('video');return v?[v.currentTime,v.paused,v.readyState]:null})()`);
    if(attempt%3===0&&status?.[1]&&status[2]>=2){
      w.focus();
      w.sendInputEvent({type:'keyDown',keyCode:'K'});
      w.sendInputEvent({type:'keyUp',keyCode:'K'});
    }
    return status;
  },attempt);
  console.log('YouTube',state);
  if(state&&state[0]>2&&!state[1]){played=true;break}
}
assert.ok(played,'YouTube playback did not advance');
}
}
await p.click('[data-web=expand]');
await p.waitForTimeout(500);
}
await p.click('.os-dock [data-os=desktop]');
await p.keyboard.press('Escape');
await p.waitForTimeout(1600);
assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].contentView.children.length),0);
}finally{await app.close()}
