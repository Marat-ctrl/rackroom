import {readFile, writeFile} from 'node:fs/promises';

const [bundle, fixture, output, label='1.1']=process.argv.slice(2);
const html=await readFile(bundle,'utf8');
const seed=await readFile(fixture,'utf8');
const prefix='rackroom.profile.'+label;
const isolated=html.replaceAll('rackroom.save.2',prefix+'.current')
  .replaceAll('rackroom.save.1',prefix+'.legacy').replaceAll('rackroom.graphics.1',prefix+'.graphics');
const literal=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const first=`
<script>
  localStorage.setItem(${literal(prefix+'.current')},${literal(seed)});
  localStorage.removeItem(${literal(prefix+'.graphics')});
  window.rackroomProfile={frames:[],calls:0,errors:[],image:null,grab:false};
  const profile=window.rackroomProfile;
  addEventListener('error',e=>profile.errors.push(e.message));
  addEventListener('unhandledrejection',e=>profile.errors.push(String(e.reason)));
  for(const name of ['drawArrays','drawArraysInstanced','drawElements','drawElementsInstanced']){
    const proto=WebGL2RenderingContext.prototype, native=proto[name];
    proto[name]=function(...args){profile.calls++;return native.apply(this,args);};
  }
  profile.raf=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=callback=>profile.raf(at=>{
    const before=profile.calls, start=performance.now();
    callback(at);
    if(profile.calls===before)return;
    const count=profile.calls-before;
    profile.frames.push({at,ms:performance.now()-start,count});
    if(profile.grab){profile.image=document.querySelector('canvas').toDataURL();profile.grab=false;}
  });
</script>`;
const runner=`
<script>
addEventListener('load',async()=>{
  const profile=window.rackroomProfile;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const click=selector=>{
    const el=document.querySelector(selector);
    if(!el||el.disabled)throw Error('Missing button '+selector);
    el.click();
  };
  const button=(action)=>click('[data-action='+action+']');
  const mode=(eco)=>{
    const toggle=document.querySelector('[data-action=eco]');
    if((toggle.getAttribute('aria-pressed')==='true')!==eco)toggle.click();
  };
  const room=n=>click('[data-room="'+n+'"]');
  const speed=n=>click('[data-speed="'+n+'"]');
  const title='Rackroom Safari ${label}';
  document.title=title;
  const panel=document.createElement('details');
  panel.open=true;
  panel.style.cssText='position:fixed;z-index:500;left:8px;top:85px;background:#1a2225;color:white;padding:10px;font:13px monospace;max-width:90%';
  panel.innerHTML='<summary>Rackroom Safari: benchmark</summary><pre aria-live="polite" id="profile-result">Running 6 samples…</pre><div id="profile-files"></div>';
  document.body.append(panel);
  const status=panel.querySelector('pre');
  const canvas=document.querySelector('canvas');
  const results=[];
  const gestures=(type,x,y)=>canvas.dispatchEvent(new PointerEvent(type,{bubbles:true,button:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:y,pointerId:66,pointerType:'mouse',isPrimary:true}));
  // Synthetic camera input is confined to this standalone test copy.
  const realCapture=canvas.setPointerCapture.bind(canvas);
  const realRelease=canvas.releasePointerCapture.bind(canvas);
  canvas.setPointerCapture=id=>{if(id!==66)realCapture(id);};
  canvas.releasePointerCapture=id=>{if(id!==66)realRelease(id);};
  const percentile=(xs,p)=>xs.length?xs.slice().sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1]:null;
  const rounded=x=>x==null?null:Math.round(x*100)/100;
  const route=async kind=>{
    button(kind==='inside'?'inside':'camera');
    await wait(550);
    profile.frames=[];
    const rect=canvas.getBoundingClientRect();
    const cx=rect.left+rect.width*.55,cy=rect.top+rect.height*.5;
    const start=performance.now();
    if(kind!=='still')gestures('pointerdown',cx,cy);
    await new Promise(done=>{
      const step=()=>{
        const t=performance.now()-start;
        if(t>=2800){done();return;}
        if(kind!=='still')gestures('pointermove',cx+Math.sin(t/2800*2*Math.PI)*58,cy+(kind==='inside'?0:12*Math.sin(t/900)));
        profile.raf(step);
      };
      profile.raf(step);
    });
    const elapsed=performance.now()-start;
    if(kind!=='still')gestures('pointerup',cx,cy);
    const frames=profile.frames.filter(f=>f.at>=start&&f.at<start+elapsed);
    const intervals=frames.slice(1).map((f,i)=>f.at-frames[i].at);
    return {scene:kind,elapsedMs:rounded(elapsed),interrupted:elapsed>3500,frames:frames.length,fps:rounded(frames.length*1000/elapsed),
      frameP50:rounded(percentile(intervals,.5)),frameP95:rounded(percentile(intervals,.95)),
      submitP50:rounded(percentile(frames.map(f=>f.ms),.5)),drawP50:percentile(frames.map(f=>f.count),.5),buffer:[canvas.width,canvas.height]};
  };
  const files=panel.querySelector('#profile-files');
  const download=(name,url)=>{
    const a=document.createElement('a');
    a.textContent=name; a.href=url; a.download=name; a.style.cssText='color:#a7e7ff;margin-right:8px';
    files.append(a);
  };
  try{
    speed(0);
    room(3);
    await wait(500);
    for(const eco of ${label==='hot'?'[]':'[false,true]'}){
      mode(eco);
      // Actual gameplay at 1×; the still sample intentionally leaves the renderer unscheduled until state changes.
      speed(1);
      for(const scene of ['still','orbit','inside']){
        results.push({mode:eco?'eco':'normal',...await route(scene)});
        status.textContent=results.map(x=>JSON.stringify(x)).join('\\n');
      }
      speed(0);
    }
    const meta={title,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,visibility:document.visibilityState,userAgent:navigator.userAgent,results,errors:profile.errors};
    status.textContent='COMPLETE '+JSON.stringify(meta);
    download('Safari-metrics-${label}.json',URL.createObjectURL(new Blob([JSON.stringify(meta,null,2)],{type:'application/json'})));
    mode(false);
    const rack=()=>{click('[data-tab=build]');click('[data-yard-slot="0"]');button('rackShop');button('inspect');};
    const shots=[['garage',()=>{room(0);click('[data-view=normal]');button('camera');}],
      ['hall',()=>{room(3);click('[data-view=normal]');button('camera');}],
      ['inside',()=>{room(3);click('[data-view=normal]');button('inside');}],
      ['rack',()=>{room(3);click('[data-view=normal]');rack();}],
      ['infra',()=>{room(3);click('[data-view=infra]');button('camera');}],
      ['heat',()=>{room(3);click('[data-view=heat]');button('camera');}],
      ['load',()=>{room(3);click('[data-view=load]');button('camera');}],
      ['mode',()=>{room(3);click('[data-view=mode]');button('camera');}]];
    const canvases={};
    for(const [name,position] of shots){
      position();
      await wait(420);
      profile.grab=true;
      canvas.dispatchEvent(new PointerEvent('pointerleave'));
      const reset=document.querySelector('[data-view].active');
      if(reset)reset.click();
      position();
      const until=performance.now()+800;
      while(profile.grab&&performance.now()<until)await wait(30);
      if(!profile.grab&&profile.image)canvases[name]=profile.image;
      profile.grab=false;
    }
    const evidence={...meta,canvases};
    download('Safari-evidence-${label}.json',URL.createObjectURL(new Blob([JSON.stringify(evidence)],{type:'application/json'})));
    if(location.hostname==='127.0.0.1'){
      const response=await fetch('/evidence/${label}',{method:'POST',body:JSON.stringify(evidence)});
      if(!response.ok)throw Error('Screenshot export returned '+response.status);
    }
    status.textContent+='; CAPTURED '+Object.keys(canvases).join(', ');
    if(location.hostname==='127.0.0.1'&&location.search==='?chain=1'){
      const next=location.port==='4769'?{before:'/after'}[${literal(label)}]:{after:'/hot?chain=1',hot:'/acceptance-final'}[${literal(label)}];
      if(next)location.assign(next);
    }
  }catch(e){status.textContent='FAILED '+e.message+' '+JSON.stringify(results);}
});
</script>`;
await writeFile(output,isolated.replace('</head>',()=>first+'</head>').replace('</body>',()=>runner+'</body>'));
