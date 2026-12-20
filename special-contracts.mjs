const templates={
  batch:{name:'Обучение к дедлайну',client:'Лаборатория разметки',description:'Накопи нужный объём работы до срока. Простой можно наверстать, если остался запас времени.',hours:18,pay:560,deposit:55,target:26,needs:[{key:'gpu',gpus:2,vram:8,net:1,ups:0,kw:0}]},
  peak:{name:'API в пиковый день',client:'Каталог мероприятий',description:'Сохраняй задержку API в пределах 140 мс в пик. Даже без отключения очереди и троттлинг снижают оплату.',hours:12,pay:520,deposit:60,maxLatency:140,needs:[{key:'gpu',gpus:1,vram:16,net:2,ups:0,kw:0}]},
  migration:{name:'Переезд клиента',client:'Архив вещателя',description:'Пока идёт копирование, держи исходный зал доступным. Для переключения нужны три часа здоровой репликации подряд.',hours:14,pay:980,deposit:105,cutover:8,copyRequired:3,needs:[{key:'colo',kw:.8,net:1,ups:0},{key:'colo',kw:.8,net:2,ups:0}]}
};
const windowHours=36, epsilon=1e-8, maxRows=18;
const labels={complete:'Завершён',failed:'Не выполнен'};
const keys=Object.keys(templates);
const hall=(g,room)=>Number.isSafeInteger(room)&&Array.isArray(g.systems[room]?.units);
const bounded=(n)=>Number.isFinite(n)?Math.min(1,Math.max(0,n)):0;
function offerFor(key,cycle){
  if(!Object.hasOwn(templates,key))return null;
  const {needs,...template}=templates[key];
  return {key,...template,needs:needs.map(r=>({...r})),id:'special:'+cycle+':'+key,expires:(cycle+1)*windowHours};
}
function legOffer(offer,index){
  const requirement=offer.needs[index];
  return {...requirement,id:offer.id+':'+index,client:offer.client,name:offer.name+(offer.key==='migration'?(index?' · приёмник':' · источник'):''),
    quantity:requirement.gpus??1,...(requirement.key==='colo'?{u:8,slots:1}:{}),hours:offer.hours,pay:offer.pay,sla:.95};
}
export function specialOffers(g){
  const halls=g.systems.filter(s=>Array.isArray(s.units)).length;
  return keys.filter(key=>templates[key].needs.length<=halls).map(key=>offerFor(key,Math.floor(g.hour/windowHours)));
}
export function previewSpecial(g,args={},hooks){
  const {key,rooms=[],ids=[]}=args;
  const offer=specialOffers(g).find(row=>row.key===key);
  const result={offer,error:null,legs:[],errors:[],candidates:[]};
  const fail=error=>({...result,error});
  if(!offer||(args.offerId!==undefined&&args.offerId!==offer.id))return fail('Предложение уже сменилось.');
  if((g.specialContracts??[]).some(row=>row.id===offer.id||row.key===key&&row.phase==='active'))return fail('Этот заказ уже принят или выполняется.');
  if(!Array.isArray(rooms)||rooms.length!==offer.needs.length||new Set(rooms).size!==rooms.length||!rooms.every(room=>hall(g,room)))
    return fail('Выбери '+(offer.needs.length===2?'два разных машинных зала.':'машинный зал.'));
  if(g.contracts.length+rooms.length>70)return fail('Нет места для новых резервов.');
  for(let i=0;i<rooms.length;i++){
    const chosen=Array.isArray(ids?.[i])?ids[i]:[];
    const plan=hooks.plan(g,rooms[i],legOffer(offer,i),chosen);
    result.candidates.push(plan.candidates??[]);
    result.errors.push(plan.error??null);
    if(plan.leg)result.legs.push({...plan.leg,specialId:offer.id});
  }
  return fail(result.errors.find(Boolean)??(g.cash+epsilon<offer.deposit?'Не хватает денег на гарантийный взнос.':null));
}
export function signSpecial(g,args,hooks){
  const plan=previewSpecial(g,args,hooks);
  if(plan.error)return plan.error;
  const {offer,legs}=plan;
  if((g.specialContracts??[]).filter(row=>row.phase==='active').length>=maxRows)return 'Слишком много действующих заказов.';
  g.specialContracts??=[];
  if(g.specialContracts.length>=maxRows)g.specialContracts.splice(g.specialContracts.findIndex(row=>row.phase!=='active'),1);
  g.specialContracts.push({id:offer.id,key:offer.key,phase:'active',start:g.hour,elapsed:0,progress:0,breach:0,down:0,peakMs:0,cutoverDone:false,first:legs[0].room,second:legs[1]?.room??null,payout:0,penalty:0,reason:null,closed:null});
  for(const leg of legs){hooks.reserve(g,leg);g.contracts.push(leg);}
  hooks.cash(g,-offer.deposit,'Гарантийный взнос: '+offer.name);
  hooks.log?.(g,'Принят заказ: '+offer.name,0);
  return null;
}
function close(g,p,offer,hooks,penalty,reason){
  p.penalty=penalty;
  p.payout=offer.pay-penalty;
  p.phase=reason==='deadline'||reason==='copy'||reason==='continuity'?'failed':'complete';
  p.closed=Math.min(g.hour,p.start+p.elapsed);
  p.reason=reason;
  hooks.cash(g,offer.pay,'Аренда: '+offer.name);
  if(penalty>0)hooks.cash(g,-penalty,'Штраф: '+offer.name);
  if(p.phase==='complete')hooks.cash(g,offer.deposit,'Возврат взноса: '+offer.name);
  hooks.settled?.(p,p.payout,penalty);
  hooks.log?.(g,labels[p.phase]+': '+offer.name,0);
  release(g,p,hooks);
}
function release(g,p,hooks,only){
  g.contracts=g.contracts.filter(leg=>{
    if(leg.specialId!==p.id||(only!==undefined&&only!==leg.room))return true;
    hooks.release(g,leg);
    return false;
  });
}
function apply(g,p,offer,dt,hooks){
  const [a,b]=[p.first,p.second].map(room=>g.contracts.find(leg=>leg.specialId===p.id&&leg.room===room));
  const healthy=leg=>Boolean(leg&&hooks.healthy(leg));
  if(offer.key==='batch'){
    if(healthy(a))p.progress+=dt*offer.needs[0].gpus*bounded(hooks.performance?.(a)??1);
    else p.down+=dt;
  }else if(offer.key==='peak'){
    if(!healthy(a)){
      p.down+=dt;
      p.breach+=dt;
    }else{
      const raw=hooks.latency?.(a);
      const ms=Number.isFinite(raw)?Math.max(0,Math.min(10000,raw)):70+Math.round(230*(1-bounded(hooks.performance?.(a)??1)));
      p.peakMs=Math.max(p.peakMs,ms);
      if(ms>offer.maxLatency)p.breach+=dt;
    }
  }else{
    const primary=p.cutoverDone?b:a;
    if(!healthy(primary))p.down+=dt;
    if(!p.cutoverDone){
      if(healthy(a)&&healthy(b))p.progress+=dt;
      else p.progress=0;
    }
  }
}
export function stepSpecial(g,step,hooks){
  for(const p of g.specialContracts??[]){
    if(p.phase!=='active')continue;
    const offer=offerFor(p.key,Number(p.id.split(':')[1]));
    if(!offer)continue;
    let left=Math.min(step,offer.hours-p.elapsed);
    if(!Number.isFinite(left)||left<=0)continue;
    while(left>epsilon&&p.phase==='active'){
      const limit=offer.key==='migration'&&!p.cutoverDone?offer.cutover:offer.hours;
      const dt=Math.min(left,limit-p.elapsed);
      apply(g,p,offer,dt,hooks);
      p.elapsed+=dt;left-=dt;
      if(p.key==='batch'&&p.progress>=offer.target-epsilon)close(g,p,offer,hooks,0,'delivered');
      else if(p.key==='migration'&&p.down>epsilon)close(g,p,offer,hooks,offer.pay,'continuity');
      else if(p.key==='migration'&&!p.cutoverDone&&p.elapsed>=offer.cutover-epsilon){
        if(p.progress<offer.copyRequired-epsilon)close(g,p,offer,hooks,offer.pay,'copy');
        else {p.cutoverDone=true;release(g,p,hooks,p.first);hooks.log?.(g,'Клиент переключён на новый зал, исходная стойка свободна.',0);}
      }else if(p.elapsed>=offer.hours-epsilon){
        if(p.key==='batch')close(g,p,offer,hooks,offer.pay,'deadline');
        else if(p.key==='peak'){
          const penalty=Math.min(offer.pay,Math.round(p.breach*42+p.down*18));
          close(g,p,offer,hooks,penalty,penalty?'latency':'delivered');
        }else close(g,p,offer,hooks,0,'delivered');
      }
    }
  }
}
export const specialRows=g=>(g.specialContracts??[]).map(row=>({...row,offer:offerFor(row.key,Number(row.id.split(':')[1]))}));
export function validateSpecial(g,finite=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max){
  const rows=g.specialContracts??[], legs=g.contracts.filter(c=>c.specialId!==undefined);
  if(!Array.isArray(rows)||rows.length>maxRows||new Set(rows.map(p=>p?.id)).size!==rows.length)return false;
  const activeKeys=new Set();
  for(const p of rows){
    if(!p||typeof p.id!=='string'||!/^special:\d+:(batch|peak|migration)$/.test(p.id))return false;
    const offer=offerFor(p.key,Number(p.id.split(':')[1]));
    if(!offer||offer.id!==p.id||!hall(g,p.first)||p.key==='migration'&&(!hall(g,p.second)||p.first===p.second)||p.key!=='migration'&&p.second!==null||
      !finite(p.start,offer.expires-windowHours,Math.min(g.hour,offer.expires))||!finite(p.elapsed,0,offer.hours+epsilon)||
      !finite(p.progress,0,offer.hours*2)||!finite(p.breach,0,p.elapsed+epsilon)||!finite(p.down,0,p.elapsed+epsilon)||
      !finite(p.peakMs,0,10000)||typeof p.cutoverDone!=='boolean'||(p.cutoverDone&&(p.key!=='migration'||p.elapsed+epsilon<offer.cutover))||
      !finite(p.payout,0,offer.pay)||!finite(p.penalty,0,offer.pay))return false;
    const linked=legs.filter(leg=>leg.specialId===p.id);
    if(p.phase==='active'){
      if(activeKeys.has(p.key)||p.closed!==null||p.reason!==null||p.payout!==0||p.penalty!==0)return false;
      activeKeys.add(p.key);
      const waiting=p.key==='migration'?(p.cutoverDone?[1]:[0,1]):[0];
      if(linked.length!==waiting.length||!waiting.every(i=>{
        const spec=legOffer(offer,i), leg=linked.find(row=>row.id===spec.id);
        return leg&&leg.room===(i?p.second:p.first)&&leg.key===spec.key&&Object.entries(spec).every(([key,v])=>leg.offer?.[key]===v);
      }))return false;
    }else if(linked.length||!Object.hasOwn(labels,p.phase)||!['deadline','copy','continuity','latency','delivered'].includes(p.reason)||
      !finite(p.closed,p.start,g.hour+epsilon)||p.payout+p.penalty!==offer.pay)return false;
  }
  return legs.every(leg=>rows.some(p=>p.id===leg.specialId&&p.phase==='active'));
}

export function peakLatency({servedNet,netAvailable,performance=1}={}){
  const load=Number.isFinite(servedNet)&&Number.isFinite(netAvailable)&&netAvailable>0?bounded(servedNet/netAvailable):1;
  return Math.round(54+104*load**2+170*(1-bounded(performance)));
}
