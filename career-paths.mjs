const profiles=Object.freeze({
  mining:{title:'Экономная добыча',where:'Гараж и зал',color:'mining',
    strategy:'Выбирай карты, которые больше добывают на киловатт. Дешёвая карта быстрее окупает покупку на старте, но круглосуточное питание и простой съедают маржу.',
    milestones:[
      ['Первый экономичный узел','2 часа работы GPU с выдачей от 22 RCK/кВт·ч до поправки на сложность сети.',45],
      ['Свет оплачен добычей','8 таких часов и хотя бы $80 чистыми от продажи монет за время программы. Чистыми: за вычетом учтённого света майнинга.',90],
      ['Тонкая настройка','16 часов работы с потреблением не выше 450 Вт на один подходящий узел и фактической эффективностью от 90%.',165]
    ]},
  rental:{title:'Надёжная аренда',where:'Машинный зал',color:'rental',
    strategy:'Плата по сроку договора. Стойка и сеть остаются заняты у клиента, а резерв на случай отказа стоит денег.',
    milestones:[
      ['Договор без штрафа','Доведи обычный договор до выплаты с доступностью от 97% и без штрафа.',65],
      ['Репутация у клиентов','Две такие выплаты от разных клиентов, в сумме не менее $800.',135],
      ['Резервная смена','Три такие выплаты, хотя бы одна на площадке с подключённым ИБП, в сумме от $1 400.',230]
    ]},
  ai:{title:'Собственная модель',where:'Машинный зал',color:'ai',
    strategy:'Датасет и время обучения оплачиваются до первой выручки. Заказы, которые стоят в очереди или отваливаются, денег не приносят.',
    milestones:[
      ['Учебный прогон','После вступления обучи модель и получи качество не ниже 70% на проверочной выборке.',70],
      ['Первый трафик','Модель, начатая после вступления, обслужила 100 реальных запросов API.',145],
      ['Окупаемый API','Модель на проверенном датасете обслужила от 200 запросов, потери не выше 5%, выручка на $120 выше затрат на датасет, обучение и работу API.',280]
    ]}
});
const ids=Object.keys(profiles), own=(value,key)=>value!=null&&Object.hasOwn(value,key);
const finite=(n,min=0,max=1e12)=>Number.isFinite(n)&&n>=min&&n<=max;
const number=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1}).format(n);
const clamp01=v=>Math.max(0,Math.min(1,v));
const monetary=g=>({income:g.operations?.mining?.income??0,energy:g.operations?.mining?.energy??0});
const open=g=>!g.challenge&&!g.scenario&&Boolean(g.stage||g.systems?.some(s=>s.site==='garage')||g.systems?.[0]&&g.systems[0].site!=='bedroom');
const miningLimit=1e7;
function currentMining(g,lane){
  if(!lane)return null;
  const {income,energy}=monetary(g);
  const net=income-lane.income-(energy-lane.energy);
  return {...lane,net,bestNet:Math.max(lane.bestNet??0,net)};
}
function progress(id,lane){
  if(!lane)return [];
  if(id==='mining')return [
    {ready:lane.hours>=2-1e-8,text:number(lane.hours)+' / 2 ч'},
    {ready:lane.hours>=8-1e-8&&(lane.bestNet??lane.net)>=80-1e-8,text:number(lane.hours)+' / 8 ч · '+number(lane.bestNet??lane.net)+' / 80 $'},
    {ready:lane.lowKwHours>=16-1e-8,text:number(lane.lowKwHours)+' / 16 ч при ≤450 Вт'}
  ];
  if(id==='rental'){
    const terms=lane.terms, clients=new Set(terms.map(x=>x.client)).size;
    const pay=terms.reduce((sum,t)=>sum+t.paid,0), backup=terms.filter(t=>t.backup).length;
    return [
      {ready:terms.length>=1,text:Math.min(1,terms.length)+' / 1 договор'},
      {ready:terms.length>=2&&clients>=2&&pay>=800-1e-8,text:clients+' / 2 клиента · '+number(pay)+' / 800 $'},
      {ready:terms.length>=3&&backup>=1&&pay>=1400-1e-8,text:terms.length+' / 3 договора · '+backup+' с ИБП · '+number(pay)+' / 1 400 $'}
    ];
  }
  return [
    {ready:lane.score>=70,text:lane.score+' / 70% точности'},
    {ready:lane.requests>=100-1e-8,text:number(lane.requests)+' / 100 запросов'},
    {ready:lane.profitable,text:lane.profitable?'Условия выполнены':lane.bestNet===null?'Нужна модель с ≥200 запросами и ≤5% потерь':number(lane.bestNet)+' / 120 $'}
  ];
}
export function careerView(g){
  return ids.map(id=>{
    const saved=g.career?.[id], lane=id==='mining'?currentMining(g,saved):saved, profile=profiles[id], values=progress(id,lane);
    return {id,...profile,active:!!lane,canJoin:!lane&&open(g),
      milestones:profile.milestones.map(([title,description,reward],i)=>{
        const value=values[i];
        return {id:id+':'+i,title,description,reward,...value,claimed:!!lane?.claimed.includes(i),
          claimable:!!value?.ready&&lane.claimed.length===i};
      })};
  });
}
function enter(g,id){
  const lane={started:g.hour,claimed:[]};
  if(id==='mining'){
    const {income,energy}=monetary(g);
    Object.assign(lane,{income,energy,hours:0,lowKwHours:0,net:0});
  }else if(id==='rental')lane.terms=[];
  else Object.assign(lane,{firstModel:g.nextModelId??1,score:0,requests:0,bestNet:null,profitable:false});
  (g.career??={version:1})[id]=lane;
}
export function careerAction(g,action,args={},hooks={}){
  if(g.challenge||g.scenario)return 'Специализации доступны в основном режиме, а не в сценарии.';
  if(!open(g))return 'Открой гараж, чтобы выбрать отраслевую программу.';
  const key=args.key??args.id;
  if(action==='careerJoin'){
    if(typeof key!=='string'||!own(profiles,key))return 'Программа не найдена.';
    if(g.career?.[key])return 'Ты уже участвуешь в программе.';
    enter(g,key);return null;
  }
  if(action!=='careerClaim'||typeof key!=='string')return 'Неизвестное действие программы.';
  const match=/^(mining|rental|ai):([012])$/.exec(key);
  if(!match)return 'Этап не найден.';
  const [,id,index]=match,i=Number(index),lane=g.career?.[id];
  if(!lane)return 'Сначала вступи в программу.';
  if(lane.claimed.includes(i))return 'Выплата за этот этап уже получена.';
  if(id==='mining')Object.assign(lane,currentMining(g,lane));
  if(lane.claimed.length!==i||!progress(id,lane)[i].ready)return 'Сначала выполни условия этапа и получи предыдущую выплату.';
  if(typeof hooks.cash!=='function')return 'Касса недоступна.';
  const [title,,reward]=profiles[id].milestones[i];
  lane.claimed.push(i);
  hooks.cash(reward,'Программа: '+title);
  return null;
}
export function stepCareer(g,dt,{efficiency,rigSpec,watts}={}){
  if(!g.career||g.challenge||g.scenario||!finite(dt,0,500))return;
  const {mining,ai}=g.career;
  if(mining){
    Object.assign(mining,currentMining(g,mining));
    if(efficiency instanceof Map&&typeof rigSpec==='function'){
      const active=g.rigs.flatMap(r=>{
        if(r.mode!=='mine'||r.kind==='asic'||r.tripped)return [];
        const gear=rigSpec(g,r), fraction=clamp01(efficiency.get(r.id)??0);
        const kw=typeof watts==='function'?watts(g,r):(gear?.mineKw??gear?.kw);
        return gear&&kw>0&&fraction>0&&gear.rate*fraction/kw>=22?[{kw,fraction}]:[];
      });
      if(active.length)mining.hours=Math.min(miningLimit,mining.hours+dt);
      if(active.some(row=>row.kw<=.45&&row.fraction>=.9))mining.lowKwHours=Math.min(miningLimit,mining.lowKwHours+dt);
    }
  }
  if(ai){
    for(const m of g.models??[]){
      if(m.id<ai.firstModel||!['ready','live'].includes(m.phase))continue;
      ai.score=Math.max(ai.score,m.score);
      ai.requests=Math.max(ai.requests,m.requests);
      if(m.quality==='clean'&&m.requests>=200&&m.dropped/(m.requests+m.dropped)<=.05){
        const net=m.earned-m.trainingCost-m.servingCost;
        if(!finite(net,-1e12))continue;
        ai.bestNet=Math.max(ai.bestNet??net,net);
        if(net>=120)ai.profitable=true;
      }
    }
  }
}
export function noteCareer(g,type,payload={}){
  if(type!=='rental'||g.challenge||g.scenario)return;
  const lane=g.career?.rental;
  if(!lane)return;
  const {id,paid,penalty,uptime,backup=false}=payload;
  const client=typeof payload.client==='string'&&payload.client.length?payload.client.slice(0,120):null;
  if(!client||typeof id!=='string'||!id||id.length>160||!finite(paid,.01)||penalty!==0||!finite(uptime,.97,1)||
    typeof backup!=='boolean'||lane.terms.some(term=>term.id===id)||lane.terms.length>=80)return;
  lane.terms.push({id,client,paid,uptime,backup});
}
export function validateCareer(g){
  const state=g.career;
  if(state===undefined)return true;
  if(!state||Array.isArray(state)||state.version!==1||Object.keys(state).some(k=>k!=='version'&&!own(profiles,k)))return false;
  return ids.every(id=>{
    if(!own(state,id))return true;
    const lane=state[id];
    if(!lane||Array.isArray(lane)||!finite(lane.started,0,g.hour+1e-8)||!Array.isArray(lane.claimed)||
      lane.claimed.length>3||!lane.claimed.every((i,index)=>i===index))return false;
    if(id==='mining'){
      if(!['income','energy'].every(key=>finite(lane[key]))||!finite(lane.hours,0,miningLimit)||
        !finite(lane.lowKwHours,0,lane.hours+1e-8)||!finite(lane.net,-1e12)||
        lane.bestNet!==undefined&&(!finite(lane.bestNet)||lane.bestNet<lane.net))return false;
    }else if(id==='rental'){
      if(!Array.isArray(lane.terms)||lane.terms.length>80||!lane.terms.every(term=>term&&
        typeof term.id==='string'&&term.id.length>0&&term.id.length<=160&&typeof term.client==='string'&&
        term.client.length>0&&term.client.length<=120&&finite(term.paid,.01)&&finite(term.uptime,.97,1)&&typeof term.backup==='boolean')||
        new Set(lane.terms.map(term=>term.id)).size!==lane.terms.length)return false;
    }else if(!Number.isSafeInteger(lane.firstModel)||!finite(lane.firstModel,1,g.nextModelId??1)||
      !Number.isInteger(lane.score)||!finite(lane.score,0,100)||!finite(lane.requests)||
      !(lane.bestNet===null||finite(lane.bestNet,-1e12))||typeof lane.profitable!=='boolean'||
      lane.profitable!==(lane.bestNet!==null&&lane.bestNet>=120))return false;
    return lane.claimed.every(i=>progress(id,lane)[i].ready);
  });
}
