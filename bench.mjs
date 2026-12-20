const profiles=['gpu','cpu','disk','api'];
const durations={short:.75,long:3};
const maxSamples=64,historySize=8;
const finite=(n,min=0,max=1e9)=>Number.isFinite(n)&&n>=min&&n<=max;
const round=n=>Math.round(n*1000)/1000;
const bounded=(n,min,max)=>Math.min(max,Math.max(min,n));

export const benchBusy=(g,id)=>g.bench?.active?.rigId===Number(id);
export function benchDraw(g,rig,gear){
  const job=g.bench?.active;
  if(!job||job.rigId!==rig.id)return 0;
  if(job.profile==='cpu')return gear.cpuBenchKw??gear.storageKw??gear.kw*.68;
  if(job.profile==='disk')return gear.storageKw??gear.kw*.46;
  if(job.profile==='api')return gear.apiKw??gear.kw;
  return gear.trainKw??gear.kw;
}
function finish(g,status,rig){
  const store=g.bench,job=store.active;
  job.status=status;
  if(rig?.mode==='bench')rig.mode='idle';
  store.history.unshift(job);
  if(store.history.length>historySize)store.history.length=historySize;
  store.active=null;
}
export function benchAction(g,action,args,hooks){
  if(g.scenario||g.challenge)return 'Стенд доступен в основной игре.';
  if(action==='benchCancel'){
    if(!g.bench?.active)return 'На стенде нет запущенного теста.';
    finish(g,'cancelled',g.rigs.find(r=>r.id===g.bench.active.rigId));
    hooks.log('Тест сборки остановлен',0);return null;
  }
  if(action!=='benchStart')return 'Неизвестное действие стенда.';
  if(g.bench?.active)return 'Сначала закончи текущий тест.';
  const {profile,length='short'}=args;
  if(!profiles.includes(profile)||!Object.hasOwn(durations,length))return 'Выбери профиль и длительность.';
  const rig=g.rigs.find(r=>r.id===Number(args.rigId)&&r.room===g.room);
  if(!rig||rig.mode!=='idle'||!hooks.eligible(rig))return 'Для стенда нужна свободная сборка на этой площадке.';
  const gear=hooks.gear(rig);
  if((profile==='gpu'||profile==='api')&&!gear.compute)return 'Для этого теста нужен GPU.';
  if(profile==='cpu'&&!gear.ramGb||profile==='disk'&&!gear.storageGb)return 'Для этого профиля нужна сборка из каталога с указанными компонентами.';
  const check=hooks.power(rig);if(check)return check;
  const store=g.bench??={nextId:1,active:null,history:[]};
  const name=String(gear.name??'Сборка').slice(0,100);
  store.active={id:store.nextId++,rigId:rig.id,room:rig.room,name,profile,length,total:durations[length],time:0,elapsed:0,
    started:g.hour,samples:[],status:'running',energy:0,cost:0,reason:null,queue:0};
  rig.mode='bench';
  hooks.log('Стенд: '+name,0);return null;
}

function measured(job,spec,{factor,net,temperature,kw,reason},step){
  const therm=bounded(factor,0,1),throttle=bounded(1-therm,0,1);
  const local=(spec.compute??0)*32*(spec.apiFactor??1);
  const sample={t:round(job.elapsed),temp:round(temperature),kw:round(kw),value:0,local:0,net:round(net),network:0,
    latency:null,queue:0,errors:0,read:0,write:0,memory:0,throttle:round(throttle),reason};
  if(job.profile==='gpu'){
    sample.local=spec.compute;sample.value=round(spec.compute*therm);
  }else if(job.profile==='cpu'){
    const [bits,channels,clock]=[8,Math.min(4,spec.memoryChannels??2),spec.memoryMHz??3200];
    const theoretical=channels*clock*bits/1000;
    const required=16+Math.min(24,(spec.cores??4)*1.5);
    sample.local=round(theoretical);
    sample.memory=spec.ramGb;
    const coverage=Math.min(1,spec.ramGb/required);
    sample.value=round(theoretical*.74*(.45+.55*coverage)*therm);
    if(!sample.reason&&coverage<1)sample.reason='оперативной памяти меньше рабочего набора';
  }else if(job.profile==='disk'){
    sample.read=round(spec.readMBps*therm);
    sample.write=round(spec.writeMBps*therm);
    sample.local=spec.readMBps;sample.value=sample.read;
    sample.network=round(Math.min(sample.read,net*125));
    sample.latency=therm>0?round(1000/Math.max(1,spec.iops??100)+101/Math.max(1,sample.read)):null;
    if(!sample.reason)sample.reason=sample.network+1<sample.read?'передачу ограничивает сеть; чтение с диска не зависит от неё':
      spec.raid==='mirror'?'запись ограничена зеркальным массивом':'операции ограничены накопителем';
  }else{
    sample.local=round(local);
    sample.network=round(Math.min(local,120*net));
    const requested=local*.88*step,cap=sample.network*therm*step;
    const total=job.queue+requested,done=Math.min(total,cap);
    const rejected=Math.max(0,total-done-local*.125);
    job.queue=Math.max(0,total-done-rejected);
    sample.queue=round(job.queue);
    sample.value=round(done/step);
    sample.errors=round(total?Math.min(1,rejected/total):0);
    sample.latency=done>0?round(95+1000*(job.queue*.95)/Math.max(1,cap/step)*3600):null;
    if(!sample.reason&&sample.network+1<sample.local)sample.reason=net>0?'узкий канал':'нет сети';
  }
  if(!sample.reason&&therm<.99)sample.reason='производительность ограничена температурой или износом';
  return sample;
}

export function tickBench(g,step,{rig,gear,reading,log}){
  const job=g.bench?.active;
  if(!job)return;
  if(!rig||rig.mode!=='bench'){finish(g,'cancelled',rig);return;}
  const {kw=0,temp=rig.temp,factor=0,net=0,reason='нет питания',counts=false,cost=0}=reading??{};
  job.elapsed+=step;
  if(counts)job.time=Math.min(job.total,job.time+step);
  job.energy+=kw*step;job.cost+=cost;
  const sample=measured(job,gear,{factor,net,temperature:temp,kw,reason},step);
  job.reason=sample.reason;
  const previous=job.samples.at(-1);
  if(!previous||sample.t-previous.t>=.12||previous.reason!==sample.reason||job.time>=job.total){
    job.samples.push(sample);if(job.samples.length>maxSamples)job.samples.shift();
  }
  if(job.time>=job.total-1e-8){
    finish(g,'finished',rig);log('Тест сборки завершён: '+job.name,0);
  }
}

export function validateBench(g){
  const store=g.bench, occupied=g.rigs.filter(r=>r.mode==='bench');
  if(store===undefined)return occupied.length===0;
  if(!store||!Number.isSafeInteger(store.nextId)||store.nextId<1||!Array.isArray(store.history)||store.history.length>historySize)return false;
  const used=new Set();
  const reason=value=>value===null||typeof value==='string'&&value.length<=100;
  const row=job=>{
    if(!job||!Number.isSafeInteger(job.id)||job.id<1||job.id>=store.nextId||used.has(job.id)||
      !Number.isSafeInteger(job.rigId)||job.rigId<=0||job.rigId>=g.nextId||
      !Number.isInteger(job.room)||!g.systems[job.room]||typeof job.name!=='string'||job.name.length>100||
      !profiles.includes(job.profile)||!Object.hasOwn(durations,job.length)||job.total!==durations[job.length]||
      !finite(job.time,0,job.total)||!finite(job.elapsed,job.time,g.hour+1e-6)||!finite(job.started,0,g.hour)||
      !finite(job.energy)||!finite(job.cost)||!finite(job.queue)||!reason(job.reason)||
      !Array.isArray(job.samples)||job.samples.length>maxSamples)return false;
    used.add(job.id);
    return job.samples.every(s=>s&&finite(s.t,0,job.elapsed+.001)&&finite(s.temp,-20,350)&&reason(s.reason)&&
      ['kw','value','local','net','network','queue','errors','read','write','memory','throttle'].every(k=>finite(s[k]))&&
      s.errors<=1&&s.throttle<=1&&(s.latency===null||finite(s.latency,0,3.6e9)));
  };
  if(!store.history.every(job=>row(job)&&['cancelled','finished'].includes(job.status)))return false;
  if(store.active===null)return occupied.length===0;
  const active=store.active;
  return !g.scenario&&!g.challenge&&row(active)&&active.status==='running'&&occupied.length===1&&
    occupied[0].id===active.rigId&&occupied[0].room===active.room&&active.time<active.total;
}
