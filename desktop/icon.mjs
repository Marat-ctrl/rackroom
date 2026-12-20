import {chromium} from 'playwright-core';
import {icon} from '../os-icons.mjs';
import {mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const base='Rackroom.iconset';
await mkdir(base,{recursive:true});
const b=await chromium.launch({channel:'chrome'});
try{
const p=await b.newPage();
await p.setContent(`<style>body{margin:0;color:white;display:grid;place-items:center}main{margin-top:7vw;width:86vw;height:86vw;display:grid;place-items:center;background:radial-gradient(ellipse at 90% 100%,#1bb8a4,transparent 65%),linear-gradient(140deg,#377fe2,#162c65 65%);border-radius:23%;box-shadow:0 3vw 5vw #08112344,inset 0 1vw 1vw #ffffff36}svg{width:75%;height:75%;filter:drop-shadow(0 2vw 1vw #09184255)}</style><main>${icon('desktop')}</main>`);
for(const s of [16,32,128,256,512])for(const scale of [1,2]){
 await p.setViewportSize({width:s*scale,height:s*scale});
 await p.screenshot({path:base+'/icon_'+s+'x'+s+(scale===2?'@2x':'')+'.png',omitBackground:true});
}
execFileSync('iconutil',['-c','icns',base]);
}finally{await b.close()}
