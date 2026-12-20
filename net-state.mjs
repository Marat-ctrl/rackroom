import {createShops,normalizeShops,shopAction,stepShops} from './net-shops.mjs';
import {createBanks,normalizeBanks,bankAction,stepBanks,bankPay,bankRefund,bankSource,bankExternalCents,bankLiquid,accountBalance} from './net-banks.mjs';
import {createWorld,normalizeWorld,worldAction,stepWorld,worldLiquid} from './net-world.mjs';
import {workshopParts,receiveWorkshopStock,removeWorkshopStock} from './workshop.mjs';

export const webAccounts=g=>bankLiquid(g)+worldLiquid(g);
export const createNetwork=()=>({version:1,walletNet:0,journal:[],carry:0,bookmarks:['retail','used','wholesale','bank','inbox'],
  shops:createShops(),banks:createBanks(),world:createWorld()});
export const networkState=g=>g.net??=createNetwork();
const pages=['home','retail','used','wholesale','delivery','bank','inbox','news','casino','providers','wiki','bench','upgrade'];
const toCents=amount=>Math.round(amount*100);
const reasonable=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;
export function validateNetwork(g){
  if(g.net===undefined){g.net=createNetwork();return true;}
  const n=g.net;
  if(!n||n.version!==1||!reasonable(n.walletNet,-1e12,1e12)||!reasonable(n.carry,0,.01000001)||
     !Array.isArray(n.bookmarks)||n.bookmarks.length>pages.length||new Set(n.bookmarks).size!==n.bookmarks.length||n.bookmarks.some(x=>!pages.includes(x))||
     !Array.isArray(n.journal)||n.journal.length>160||n.journal.some(r=>!r||!reasonable(r.amount,-1e12,1e12)||
       !reasonable(r.hour,0,g.hour+1e-8)||typeof r.label!=='string'||r.label.length>120||
       typeof r.account!=='string'||!/^[a-z-]{1,32}$/.test(r.account)||typeof r.key!=='string'||r.key.length>100))return false;
  const shops=normalizeShops(n.shops),banks=normalizeBanks(n.banks),world=normalizeWorld(n.world);
  if(!shops||!banks||!world)return false;
  g.net={...n,shops,banks,world};return true;
}
export function netJournal(g,account,amount,label,key='',bucket=null){
  if(!amount||!Number.isFinite(amount))return;
  const rows=networkState(g).journal,hour=bucket??g.hour;
  const token=String(key??'').slice(0,100), display=String(label??'Операция').slice(0,120);
  const old=bucket===null?null:rows.find(r=>r.account===account&&r.label===display&&r.hour===hour);
  if(old){old.amount+=amount;return;}
  rows.unshift({account,amount,label:display,hour,key:token});
  if(rows.length>160)rows.pop();
}
export function networkHooks(g,{cash,main}){
  const n=networkState(g);
  const hooks={
    cash,main,record:(account,amount,label,key)=>netJournal(g,account,amount,label,key,!key&&label==='Электричество'?Math.floor(g.hour):null),
    notice:(label)=>{const world=n.world,id='bank:'+Math.floor(g.hour)+':'+String(label).slice(0,40);
      if(world.inbox.some(r=>r.id===id))return;
      world.inbox.unshift({id,title:'Письмо из банка',body:String(label).slice(0,250),page:'bank',cta:'Открыть выписку',read:false,hour:g.hour});
      if(world.inbox.length>32)world.inbox.pop();
    },
    walletDelta:(amount,label,key)=>{
      if(!Number.isFinite(amount)||g.cash+amount<-.00001)return false;
      g.cash+=amount;n.walletNet+=amount;
      netJournal(g,'wallet',amount,label,key);return true;
    },
    spendAvailable:(amount,label,key)=>{
      if(g.loan?.balance>0||g.cash-amount<0)return false;
      return hooks.walletDelta(-amount,label,key);
    },
    returnAvailable:(amount,label,key)=>hooks.walletDelta(amount,label,key),
    outcome:(delta,label,key)=>{main?.(delta,label,key,'casino');netJournal(g,'casino',delta,label,key);},
    level:g.stage?2:g.systems?.[1]?.site==='garage'||g.systems?.[0]?.site!=='bedroom'?1:0,
    receive:(id,condition)=>!!workshopParts[id]&&receiveWorkshopStock(g,id,condition),
    remove:(id,condition)=>!!workshopParts[id]&&removeWorkshopStock(g,id,condition)
  };
  return {...hooks,pay:(amount,label,account,key)=>bankPay(g,amount,label,account==='cash'?'wallet':account||'wallet',key,hooks),
    refund:(amount,label,account,key)=>bankRefund(g,amount,label,account==='cash'?'wallet':account||'wallet',key,hooks)};
}
export function networkAction(g,action,args,hooks){
  networkState(g);
  if(action==='netBookmark'){
    const page=args.page, bookmarks=g.net.bookmarks;
    if(!pages.includes(page)||page==='home')return 'Этот раздел нельзя добавить.';
    if(bookmarks.includes(page))g.net.bookmarks=bookmarks.filter(x=>x!==page);
    else bookmarks.push(page);
    return null;
  }
  if(action.startsWith('shop'))return shopAction(g,action,args,hooks);
  if(action.startsWith('bank'))return bankAction(g,action,args,hooks);
  if(action.startsWith('world'))return worldAction(g,action,args,hooks);
  return 'Неизвестная команда.';
}
export function stepNetwork(g,hooks){
  networkState(g);
  stepShops(g,hooks);stepBanks(g,hooks);stepWorld(g,hooks);
}
export function splitCash(g,amount,label,kind,hooks){
  const account=bankSource(g,kind);
  if(!account||account==='wallet'){
    if(kind!=='utility'||!g.net?.carry)return amount;
    const previouslyDue=g.net.carry;g.net.carry=0;return amount-previouslyDue;
  }
  const n=networkState(g), oldCarry=kind==='utility'?n.carry:0;
  let cents=kind==='utility'?-Math.min(Math.floor(((-amount)+oldCarry+1e-9)*100),Math.max(0,toCents(accountBalance(g,account)))):Math.floor(amount*100+1e-8);
  if(!cents&&!oldCarry&&kind==='payout')return amount;
  if(cents&&!bankExternalCents(g,cents,label,account,null,hooks))cents=0;
  if(kind==='utility'){
    const remainder=-amount+oldCarry+cents/100;
    const available=accountBalance(g,account);
    n.carry=available>=.01?Math.max(0,Math.min(.009999999,remainder)):0;
    return -(remainder-n.carry);
  }
  return amount-cents/100;
}
