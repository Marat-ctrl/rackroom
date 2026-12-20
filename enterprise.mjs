import {contractPenalty} from './commerce.mjs';
import {campaignUnlocked} from './campaign.mjs';

const boardWindow=48;
const c=(quantity,kw,net)=>Object.freeze({key:'colo',quantity,kw,net,ups:4});
const templates=Object.freeze({
  backup:Object.freeze({
    client:'Региональный архив',name:'Резервная площадка',
    pilot:Object.freeze({hours:12,pay:240,sla:.92,colo:c(1,.8,1)}),
    production:Object.freeze({hours:28,pay:1240,sla:.97,window:14,secondary:c(1,.8,1)})
  }),
  media:Object.freeze({
    client:'Сеть видеостудий',name:'Монтаж и резервное хранение',
    pilot:Object.freeze({hours:16,pay:380,sla:.94,colo:c(2,1.6,2)}),
    production:Object.freeze({hours:34,pay:1640,sla:.97,window:18,
      secondary:Object.freeze({key:'gpu',quantity:1,kw:0,net:2,vram:16,gpus:1,ups:4})})
  }),
  handover:Object.freeze({
    client:'Оператор платёжного шлюза',name:'Проверка резервного переключения',
    pilot:Object.freeze({hours:18,pay:520,sla:.94,colo:c(2,1.6,2)}),
    production:Object.freeze({hours:40,pay:2320,sla:.985,window:18,secondary:c(2,1.6,2),handoverHours:1})
  })
});
const activePhases=['pilot','awaiting','production'];
const allPhases=[...activePhases,'complete','failed','cancelled'];
const endReasons=['sla','deadline','cancelled','delivered','handover'];
const epsilon=1e-8;
const programId=(key,cycle)=>'enterprise:'+cycle+':'+key;
const pilotLeg=0, productionLeg=1;
function makeOffer(key,cycle){
  return {id:programId(key,cycle),key,...templates[key],expires:(cycle+1)*boardWindow,
    cancelRate:.18,missedRate:.12,slaPenalty:{base:.20,perDownFraction:.77,cap:.92}};
}
export function enterpriseOffers(g){
  if(g.systems.filter(s=>Array.isArray(s.units)).length<2)return [];
  const cycle=Math.floor(g.hour/boardWindow);
  return Object.keys(templates).filter(key=>key!=='handover'||campaignUnlocked(g)).map(key=>makeOffer(key,cycle));
}
export function enterpriseLegSpec(offer,index){
  const requirement=index===pilotLeg?offer.pilot.colo:offer.production.secondary;
  const id=offer.id+':'+(index===pilotLeg?'a':'b');
  return {...requirement,id,client:offer.client,name:offer.name+' · площадка '+(index===pilotLeg?'A':'B'),
    ...(requirement.key==='colo'?{u:requirement.quantity*8,slots:requirement.quantity}:{}),
    hours:offer.pilot.hours+offer.production.window+offer.production.hours,
    pay:index===pilotLeg?offer.pilot.pay:offer.production.pay,
    sla:index===pilotLeg?offer.pilot.sla:offer.production.sla};
}
function active(program){return program&&activePhases.includes(program.phase);}
export function enterpriseStandby(g,leg){
  if(!leg.enterpriseId)return false;
  const p=g.enterprise?.find(row=>row.id===leg.enterpriseId);
  return p?.phase==='production'&&p.handover?.phase==='testing'&&p.rooms[pilotLeg]===leg.room;
}
function tranche(program){return program.phase==='pilot'?program.offer.pilot:program.offer.production;}
function cancelCost(program){return Math.round(tranche(program).pay*program.offer.cancelRate);}
function blocked(error,rest={}){
  return {error,offer:null,rooms:[],ready:false,secondaryError:null,legs:[],candidates:[],cancellationPenalty:0,...rest};
}
function validRooms(g,rooms){
  return Array.isArray(rooms)&&rooms.length===2&&new Set(rooms).size===2&&
    rooms.every(room=>Number.isSafeInteger(room)&&Array.isArray(g.systems[room]?.units));
}
export function previewProgram(g,args,hooks){
  const {offerId,enterpriseId,ids=[]}=args;
  if(enterpriseId!==undefined){
    const program=g.enterprise?.find(p=>p.id===enterpriseId);
    if(!active(program))return blocked('Эта программа не действует.');
    const {offer,rooms}=program;
    const common={offer,rooms,cancellationPenalty:cancelCost(program)};
    if(program.phase!=='awaiting')return blocked('Ввод второй площадки доступен после пилота.',common);
    if(g.hour>program.deadline+epsilon)return blocked('Срок ввода второй площадки истёк.',common);
    const primary=g.contracts.find(c=>c.enterpriseId===program.id&&c.room===rooms[pilotLeg]);
    const secondary=hooks.plan(g,rooms[productionLeg],enterpriseLegSpec(offer,productionLeg),ids);
    const firstError=!primary||!hooks.healthy(g,primary)?
      'Площадка A сейчас не выполняет условия по питанию, охлаждению, сети или ИБП.':null;
    const error=firstError??secondary.error;
    return {...common,error,ready:!error,secondaryError:secondary.error,legs:[primary,secondary.leg].filter(Boolean),
      candidates:secondary.candidates??[]};
  }
  const offer=enterpriseOffers(g).find(o=>o.id===offerId);
  if(!offer)return blocked('Предложение истекло или ещё нет двух залов.');
  const rooms=args.rooms;
  if(!validRooms(g,rooms))return blocked('Выбери два разных машинных зала.',{offer});
  if(g.enterprise?.some(p=>p.id===offerId||active(p)&&p.offer.key===offer.key))
    return blocked('Этот клиент уже оформлен в текущем периоде.',{offer,rooms});
  if((g.enterprise??[]).filter(active).length>=3)return blocked('Сначала заверши одну из трёх действующих программ.',{offer,rooms});
  const first=hooks.plan(g,rooms[pilotLeg],enterpriseLegSpec(offer,pilotLeg),[]);
  const second=hooks.plan(g,rooms[productionLeg],enterpriseLegSpec(offer,productionLeg),ids);
  return {error:first.error,offer,rooms,ready:!first.error,secondaryError:second.error,
    legs:[first.leg,second.leg].filter(Boolean),candidates:second.candidates??[],cancellationPenalty:Math.round(offer.pilot.pay*offer.cancelRate)};
}
function book(g,leg,program,hooks){
  hooks.reserve(g,leg);
  g.contracts.push({...leg,enterpriseId:program.id});
}
function finish(g,program,phase,reason,hooks){
  const legs=g.contracts.filter(c=>c.enterpriseId===program.id);
  for(const leg of legs)hooks.release(g,leg);
  g.contracts=g.contracts.filter(c=>c.enterpriseId!==program.id);
  program.phase=phase;program.reason=reason;program.closedAt=g.hour;
  if(program.handover?.phase==='testing')program.handover.phase='failed';
  hooks.log(g,({complete:'Программа выполнена: ',failed:'Программа остановлена: ',cancelled:'Программа расторгнута: '})[phase]+program.offer.name,0);
}
function aFee(g,program,amount,reason,hooks){
  if(amount<=0)return;
  program.penalties+=amount;
  hooks.cash(g,-amount,'Штраф '+reason+': '+program.offer.name);
}
export function dispatchProgram(g,action,args,hooks){
  if(action==='enterpriseSign'){
    const p=previewProgram(g,args,hooks);
    if(p.error)return p.error;
    const program={id:p.offer.id,offer:p.offer,rooms:[...p.rooms],phase:'pilot',
      elapsed:0,down:0,deadline:null,earned:0,penalties:0,signedAt:g.hour,pilotDown:null};
    if(p.offer.production.handoverHours)program.handover={
      phase:'ready',elapsed:0,required:p.offer.production.handoverHours,startedAt:null
    };
    g.enterprise??=[];g.enterprise.push(program);
    const archive=g.enterprise.filter(x=>!active(x));
    if(archive.length>24)g.enterprise.splice(g.enterprise.indexOf(archive[0]),1);
    book(g,p.legs[0],program,hooks);g.marks.rented=true;
    hooks.log(g,'Пилот запущен: '+p.offer.name,0);
    return null;
  }
  const program=g.enterprise?.find(p=>p.id===args.enterpriseId);
  if(!active(program))return 'Эта программа не действует.';
  if(action==='enterpriseLaunch'){
    const p=previewProgram(g,args,hooks);
    if(p.error)return p.error;
    book(g,p.legs[1],program,hooks);
    program.phase='production';program.elapsed=0;program.down=0;program.launchedAt=g.hour;
    hooks.log(g,'Вторая площадка принята: '+program.offer.name,0);
    return null;
  }
  if(action==='enterpriseHandover'){
    const drill=program.handover;
    if(!drill||program.phase!=='production')return 'Учение открывается после ввода обоих залов.';
    if(drill.phase==='passed'||drill.phase==='testing')return 'Проверка резерва уже идёт или сдана.';
    if(program.elapsed+drill.required>program.offer.production.hours+epsilon)return 'До конца эксплуатации не хватает времени на учение.';
    const legs=g.contracts.filter(c=>c.enterpriseId===program.id);
    if(legs.length!==2||!legs.every(leg=>hooks.healthy(g,leg)))return 'До начала проверки обе площадки должны обслуживать программу.';
    if(args.proceed!==true)return 'Подтверди перевод площадки A в ожидание на '+drill.required+' ч.';
    program.handover={...drill,phase:'testing',elapsed:0,startedAt:g.hour};
    hooks.log(g,'Проверка резерва: обслуживает площадка B',0);
    return null;
  }
  if(action==='enterpriseCancel'){
    if(args.proceed!==true)return 'Подтверди выход из программы со штрафом '+cancelCost(program)+' $.';
    aFee(g,program,cancelCost(program),'за расторжение',hooks);
    finish(g,program,'cancelled','cancelled',hooks);
    return null;
  }
  return 'Неизвестное действие программы.';
}
export function stepEnterprise(g,step,hooks){
  for(const program of g.enterprise??[]){
    if(!active(program))continue;
    if(program.phase==='awaiting'){
      if(g.hour>program.deadline+epsilon){
        aFee(g,program,Math.round(program.offer.production.pay*program.offer.missedRate),'за срыв запуска',hooks);
        finish(g,program,'failed','deadline',hooks);
      }
      continue;
    }
    const legs=g.contracts.filter(c=>c.enterpriseId===program.id);
    const spec=tranche(program);
    const played=Math.min(step,spec.hours-program.elapsed);
    let good=legs.length===(program.phase==='pilot'?1:2)&&legs.every(hooks.isOnline);
    const drill=program.handover;
    if(program.phase==='production'&&drill?.phase==='testing'){
      const reserve=legs.find(leg=>leg.room===program.rooms[productionLeg]);
      good=Boolean(reserve&&hooks.isOnline(reserve));
      if(!good){
        drill.phase='failed';hooks.log(g,'Проверка не пройдена: резервная площадка недоступна',0);
      }else{
        drill.elapsed=Math.min(drill.required,drill.elapsed+played);
        if(drill.elapsed+epsilon>=drill.required){
          drill.phase='passed';hooks.log(g,'Проверка резерва пройдена, площадка A возвращена',0);
        }
      }
    }
    program.elapsed=Math.min(spec.hours,program.elapsed+played);
    if(!good)program.down+=played;
    if(program.elapsed+epsilon<spec.hours)continue;
    if(program.phase==='production'&&drill&&drill.phase!=='passed'){
      aFee(g,program,Math.round(spec.pay*program.offer.cancelRate),'за непринятое переключение',hooks);
      finish(g,program,'failed','handover',hooks);continue;
    }
    const milestone=program.phase==='pilot'?'пилот':'два зала';
    program.earned+=spec.pay;hooks.cash(g,spec.pay,'Аренда: '+program.offer.name+' · '+milestone);
    const penalty=contractPenalty(spec,program.down);
    if(penalty>0){
      aFee(g,program,penalty,'SLA',hooks);
      finish(g,program,'failed','sla',hooks);
    }else if(program.phase==='production')finish(g,program,'complete','delivered',hooks);
    else {
      program.phase='awaiting';program.pilotDown=program.down;program.elapsed=0;program.down=0;
      program.deadline=g.hour-(step-played)+program.offer.production.window;
      hooks.log(g,'Пилот принят: '+program.offer.name,0);
    }
  }
}

const canonicalMatch=(actual,expected)=>typeof expected==='object'&&expected!==null
  ? actual&&typeof actual==='object'&&Object.keys(actual).length===Object.keys(expected).length&&
    Object.entries(expected).every(([key,value])=>canonicalMatch(actual[key],value))
  : actual===expected;
function storedOffer(id){
  const match=typeof id==='string'&&id.match(/^enterprise:(0|[1-9][0-9]{0,10}):(backup|media|handover)$/);
  return match?makeOffer(match[2],Number(match[1])):null;
}
export function validateEnterprise(g,number){
  const programs=g.enterprise??[];
  if(!Array.isArray(programs)||programs.length>27)return false;
  const activeMatches=new Set(), types=new Set(), ids=new Set();
  for(const p of programs){
    const offer=storedOffer(p?.id);
    if(!offer||ids.has(p.id)||!canonicalMatch(p.offer,offer)||!validRooms(g,p.rooms)||
      !allPhases.includes(p.phase)||!number(p.signedAt,offer.expires-boardWindow,Math.min(offer.expires-epsilon,g.hour))||
      !number(p.elapsed,0,(p.phase==='pilot'||p.pilotDown===null)?offer.pilot.hours:offer.production.hours)||
      !number(p.down,0,p.elapsed+epsilon)||!number(p.earned,0,offer.pilot.pay+offer.production.pay)||
      !number(p.penalties,0,offer.pilot.pay+offer.production.pay)||
      (p.pilotDown!==null&&!number(p.pilotDown,0,offer.pilot.hours)))return false;
    const drill=p.handover, required=offer.production.handoverHours;
    if(required){
      if(!campaignUnlocked(g)||!drill||drill.required!==required||!['ready','testing','passed','failed'].includes(drill.phase)||
        !number(drill.elapsed,0,required)||
        (drill.phase==='ready'?(drill.startedAt!==null||drill.elapsed!==0):
          (!number(drill.startedAt,p.launchedAt,g.hour)||!number(p.launchedAt,p.signedAt,g.hour)||p.phase==='pilot'||p.phase==='awaiting'))||
        (drill.phase==='testing'&&(p.phase!=='production'||drill.elapsed>=required))||
        (drill.phase==='passed'&&drill.elapsed!==required)||
        (p.phase==='complete'&&drill.phase!=='passed'))return false;
    }else if(drill!==undefined)return false;
    ids.add(p.id);
    if(active(p)){
      if(types.has(offer.key)||p.earned!==(p.phase==='pilot'?0:offer.pilot.pay)||p.reason!==undefined||
        p.closedAt!==undefined||p.penalties!==0)return false;
      types.add(offer.key);
      if(p.phase==='pilot'?(p.deadline!==null||p.pilotDown!==null):
        (!number(p.deadline,p.signedAt+offer.pilot.hours+offer.production.window-epsilon,g.hour+offer.production.window+epsilon)||
        p.pilotDown===null||p.pilotDown>offer.pilot.hours*(1-offer.pilot.sla)+epsilon))return false;
      if(p.phase==='pilot'&&(p.elapsed>=offer.pilot.hours||p.signedAt+p.elapsed>g.hour+epsilon))return false;
      if(p.phase==='production'&&(!number(p.launchedAt,p.deadline-offer.production.window-epsilon,p.deadline+epsilon)||
        p.elapsed>=offer.production.hours||p.launchedAt+p.elapsed>g.hour+epsilon))return false;
      if(p.phase==='awaiting'&&(p.elapsed!==0||p.down!==0||g.hour>p.deadline+epsilon))return false;
      const legs=g.contracts.filter(leg=>leg.enterpriseId===p.id);
      if(legs.length!==(p.phase==='production'?2:1))return false;
      for(let index=0;index<legs.length;index++){
        const expected=enterpriseLegSpec(offer,index);
        const leg=legs.find(l=>l.id===expected.id);
        if(!leg||leg.room!==p.rooms[index]||leg.key!==expected.key||leg.renewal!==undefined||
          leg.elapsed!==0||leg.down!==0||!canonicalMatch(leg.offer,expected))return false;
        if(expected.key==='gpu'&&leg.ids.some(id=>{
          const rig=g.rigs.find(r=>r.id===id);
          const rack=g.systems[leg.room].units.find(u=>u.kind==='rack'&&u.id===rig?.rack);
          return !rack||(rack.zone??0)!==leg.zone;
        }))return false;
        activeMatches.add(leg.id);
      }
    }else if(!endReasons.includes(p.reason)||!number(p.closedAt,p.signedAt,g.hour)||
      (p.phase==='complete'&&(p.reason!=='delivered'||p.earned!==offer.pilot.pay+offer.production.pay||p.penalties!==0)))
      return false;
  }
  return g.contracts.every(leg=>leg.enterpriseId===undefined||activeMatches.has(leg.id));
}
