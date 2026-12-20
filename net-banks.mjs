export const bankAccounts=Object.freeze({
  wallet:{label:'Касса', bank:null, kind:'wallet'},
  'relay-current':{label:'Текущий · Реле',bank:'relay',kind:'current'},
  'relay-reserve':{label:'Резерв · Реле',bank:'relay',kind:'reserve'},
  'north-current':{label:'Текущий · Север',bank:'north',kind:'current'},
  'north-reserve':{label:'Вклад · Север',bank:'north',kind:'reserve'},
  'north-credit':{label:'Кредитный лимит · Север',bank:'north',kind:'credit'}
});
export const northDailyPercent=.2;
export const creditTerms=Object.freeze({min:100,max:1400,stepHours:72,count:4,rate:.08,lateFee:3});
const maxCents=1e14;
const recentLimit=250;
const own=(o,k)=>Object.hasOwn(o,k);
const ordinary=id=>bankAccounts[id]?.kind==='current'||id==='wallet';
const integer=(n,max=maxCents)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const safeKey=k=>typeof k==='string'&&k.length>0&&k.length<=120&&/^[\w.:-]+$/.test(k);
const toCents=n=>{
  if(typeof n==='string'&&!/^\d{1,10}(?:[.,]\d{1,2})?$/.test(n.trim()))return null;
  if(typeof n==='string')n=Number(n.trim().replace(',','.'));
  if(typeof n!=='number'||n<=0||!Number.isFinite(n))return null;
  const cents=Math.round(n*100);
  return integer(cents)&&cents>0&&Math.abs(cents-n*100)<1e-3?cents:null;
};
const hourOf=g=>Math.max(0,Number(g.hour)||0);
const daysOf=g=>Math.floor((hourOf(g)+1e-8)/24);
const stateOf=g=>g.net?.banks;
const isOpen=(state,id)=>id==='wallet'||own(state.accounts,id);

export function createBanks(){return {accounts:{},rev:0,utility:'wallet',payout:'wallet',loan:null,
  autopay:false,autopayAccount:'wallet',recent:[]};}
export function normalizeBanks(input){
  if(input===undefined)return createBanks();
  if(!input||typeof input!=='object'||Array.isArray(input)||!input.accounts||typeof input.accounts!=='object'||
    Array.isArray(input.accounts)||!integer(input.rev)||typeof input.autopay!=='boolean'||!Array.isArray(input.recent)||
    input.recent.length>recentLimit||input.recent.some(key=>!safeKey(key))||new Set(input.recent).size!==input.recent.length)return null;
  const clean=createBanks();
  for(const [id,a] of Object.entries(input.accounts)){
    if(id==='wallet'||!own(bankAccounts,id)||!a||!integer(a.cents)||!integer(a.day)||!integer(a.interestCarry,499)||
       id!=='north-reserve'&&a.interestCarry!==0)return null;
    clean.accounts[id]={cents:a.cents,day:a.day,interestCarry:a.interestCarry};
  }
  for(const name of ['utility','payout','autopayAccount']){
    const id=input[name];if(!ordinary(id)||!isOpen(clean,id))return null;clean[name]=id;
  }
  if(input.loan!==null){
    const l=input.loan;
    const q=l&&integer(l.start)?quoteBankCredit(l.amountCents/100,l.start):null;
    if(!q||!integer(l.paidCents,q.totalCents+creditTerms.lateFee*100*creditTerms.count)||
      !integer(l.lateCents,creditTerms.lateFee*100*creditTerms.count)||!integer(l.lateMask,15)||
      !isOpen(clean,'north-current')||!isOpen(clean,'north-credit')||
      clean.accounts['north-credit'].cents>l.amountCents||
      l.lateCents!==[0,1,2,3].filter(i=>l.lateMask&(1<<i)).length*creditTerms.lateFee*100||
      l.paidCents>q.totalCents+l.lateCents)return null;
    clean.loan={amountCents:l.amountCents,start:l.start,paidCents:l.paidCents,lateCents:l.lateCents,lateMask:l.lateMask};
  }else if(isOpen(clean,'north-credit')||input.autopay)return null;
  clean.autopay=input.autopay;clean.recent=[...input.recent];clean.rev=input.rev;
  return clean;
}

export function accountBalance(g,id='wallet'){
  if(id==='wallet')return Number(g.cash)||0;
  return (stateOf(g)?.accounts?.[id]?.cents??0)/100;
}
export function bankLiquid(g){
  return Object.entries(stateOf(g)?.accounts??{}).reduce((sum,[id,a])=>sum+(id==='north-credit'?0:a.cents),0)/100;
}
export function bankOptions(g,{payout=false,utility=false,casino=false,transfer=false}={}){
  const narrow=payout||utility, s=stateOf(g)??createBanks();
  return Object.entries(bankAccounts).filter(([id,a])=>isOpen(s,id)&&
    (casino?id==='wallet':narrow?ordinary(id):transfer?a.kind!=='credit':a.kind!=='reserve'))
    .map(([id,a])=>({id,...a,balance:accountBalance(g,id)}));
}
export function bankSource(g,kind){const s=stateOf(g);return kind==='utility'||kind==='payout'?s?.[kind]??'wallet':'wallet';}
export const bankOpId=g=>'bank-'+(stateOf(g)?.rev??0);

function recordKey(s,key){
  if(key==null||key==='')return true;
  if(!safeKey(key)||s.recent.includes(key))return false;
  s.recent.push(key);
  if(s.recent.length>recentLimit)s.recent.splice(0,s.recent.length-recentLimit);
  return true;
}
function canChange(g,id,cents){
  const s=stateOf(g);
  return id==='wallet'?cents>=0||g.cash>=(-cents)/100-1e-9:
    !!s?.accounts?.[id]&&integer(s.accounts[id].cents+cents);
}
function change(g,id,cents,label,key,h,internal){
  if(id==='wallet'){
    if(internal)h.walletDelta(cents/100,label,key);
    else h.cash(cents/100,label);
  }else{
    stateOf(g).accounts[id].cents+=cents;
    h.record?.(id,cents/100,label,key);
  }
}
// External settlements already flow through the simulation's normal revenue/cost ledger.
export function bankExternalCents(g,cents,label,account,key,h){
  const s=stateOf(g);
  if(!s||!Number.isSafeInteger(cents)||cents===0||account==='wallet'||account==='north-credit'||
     !ordinary(account)||!canChange(g,account,cents)||!recordKey(s,key))return false;
  change(g,account,cents,label,key,h,false);
  return true;
}
function orderPayment(g,amount,label,account,key,h,sign){
  const s=stateOf(g), cents=toCents(amount);
  account=account||'wallet';
  if(!s||!cents||!own(bankAccounts,account)||bankAccounts[account].kind==='reserve'||
    !canChange(g,account,sign*cents)||!recordKey(s,key))return false;
  change(g,account,sign*cents,label,key,h,false);
  if(account==='north-credit')h.main?.(-sign*cents/100,
    sign<0?'Кредит: выборка лимита':'Кредит: возврат в лимит',key?key+'-draw':null,account);
  if(account!=='wallet')h.main?.(sign*cents/100,label,key,account);
  return true;
}
export const bankPay=(g,amount,label,account,key,h)=>orderPayment(g,amount,label,account,key,h,-1);
export const bankRefund=(g,amount,label,account,key,h)=>orderPayment(g,amount,label,account,key,h,1);

export function quoteBankCredit(amount,hour=0){
  const cents=toCents(amount), start=Math.floor(hour);
  if(!cents||cents<creditTerms.min*100||cents>creditTerms.max*100||!integer(start))return null;
  const feeCents=Math.round(cents*creditTerms.rate),totalCents=cents+feeCents;
  let previous=0;
  const installments=Array.from({length:creditTerms.count},(_,i)=>{
    const cumulative=Math.round(totalCents*(i+1)/creditTerms.count);
    const line={hour:start+creditTerms.stepHours*(i+1),cents:cumulative-previous,cumulative};
    previous=cumulative;return line;
  });
  return {principal:cents/100, fee:feeCents/100, total:totalCents/100, totalCents, installments};
}
export function bankLoanStatus(g){
  const l=stateOf(g)?.loan;
  if(!l)return null;
  const quote=quoteBankCredit(l.amountCents/100,l.start);
  const dueCents=quote.installments.filter(e=>hourOf(g)+1e-8>=e.hour).at(-1)?.cumulative??0;
  return {quote,dueCents:Math.max(0,dueCents+l.lateCents-l.paidCents),
    outstandingCents:quote.totalCents+l.lateCents-l.paidCents,
    next:quote.installments.find(e=>e.cumulative>l.paidCents&&e.hour>hourOf(g))??null};
}
function open(g,s,account){
  if(isOpen(s,account))return false;
  s.accounts[account]={cents:0,day:daysOf(g),interestCarry:0};
  return true;
}
function repay(g,s,account,cents,key,h){
  if(!cents||!canChange(g,account,-cents))return false;
  const label=account==='north-credit'?'Списание неиспользованного лимита':'Погашение банковского кредита';
  change(g,account,-cents,label,key,h,false);
  if(account!=='wallet'&&account!=='north-credit')h.main?.(-cents/100,label,key,account);
  s.loan.paidCents+=cents;
  return true;
}
const unavailable='Этот счёт недоступен для такой операции.';
const invalidAmount='Укажи положительную сумму с точностью до цента.';

export function bankAction(g,action,args={},h){
  const s=stateOf(g);
  if(!s)return 'Банковские услуги пока недоступны.';
  const op=bankOpId(g);
  if(args.opId!==op)return 'Форма устарела. Обнови данные и повтори.';
  const {account,from,to}=args;
  if(action==='bankOpen'){
    if(!own(bankAccounts,account)||account==='wallet'||account==='north-credit')return unavailable;
    if(!open(g,s,account))return 'Этот счёт уже открыт.';
  }else if(action==='bankTransfer'){
    if(!own(bankAccounts,from)||!own(bankAccounts,to)||!isOpen(s,from)||!isOpen(s,to)||from===to)return unavailable;
    if(from==='north-credit'||to==='north-credit')return 'Кредитный лимит нельзя переводить. Он доступен в магазинах.';
    const cents=toCents(args.amount);
    if(!cents)return invalidAmount;
    if(!canChange(g,from,-cents)||!canChange(g,to,cents))return 'Недостаточно денег или превышен лимит счёта.';
    const label='Перевод между своими счетами';
    change(g,from,-cents,label,op,h,true);change(g,to,cents,label,op,h,true);
  }else if(action==='bankUtilitySource'||action==='bankPayoutSource'){
    if(!ordinary(account)||!isOpen(s,account))return unavailable;
    s[action==='bankUtilitySource'?'utility':'payout']=account;
  }else if(action==='bankCredit'){
    if(s.loan||g.loan?.balance>0)return 'Сначала закрой резервный кредит. Новый банковский лимит оформляется один раз.';
    const q=quoteBankCredit(args.amount,hourOf(g));
    if(!q||String(args.accept??'')!=='1')return 'Укажи сумму и подтверди условия кредита.';
    open(g,s,'north-current');open(g,s,'north-credit');
    s.accounts['north-credit'].cents=Math.round(q.principal*100);
    s.loan={amountCents:s.accounts['north-credit'].cents,start:Math.floor(hourOf(g)),paidCents:0,lateCents:0,lateMask:0};
    h.record?.('north-credit',q.principal,'Открыт кредитный лимит',op);
  }else if(action==='bankRepay'){
    if(!s.loan||(!ordinary(account)&&account!=='north-credit')||!isOpen(s,account))return unavailable;
    const requested=toCents(args.amount), l=bankLoanStatus(g);
    if(!requested)return invalidAmount;
    // Unused credit can repay its own principal, not fees or bank interest.
    const capped=account==='north-credit'?Math.max(0,s.loan.amountCents-s.loan.paidCents):l.outstandingCents;
    const cents=Math.min(requested,l.outstandingCents,capped);
    if(!repay(g,s,account,cents,op,h))return 'Нет доступной суммы для погашения с этого счёта.';
  }else if(action==='bankAutopay'){
    if(!s.loan||!ordinary(account)||!isOpen(s,account))return unavailable;
    if(!['0','1'].includes(String(args.enabled)))return 'Укажи режим автоплатежа.';
    s.autopay=String(args.enabled)==='1';s.autopayAccount=account;
  }else return 'Неизвестная банковская операция.';
  s.rev+=1;
  return null;
}
export function stepBanks(g,h){
  const s=stateOf(g);
  if(!s)return;
  const reserve=s.accounts['north-reserve'], day=daysOf(g);
  if(reserve&&day>reserve.day){
    const elapsed=day-reserve.day;
    const scaled=reserve.cents*Math.min(365,elapsed)+reserve.interestCarry;
    const gain=Math.min(maxCents-reserve.cents,Math.floor(scaled/500));
    reserve.day=day;reserve.interestCarry=scaled%500;
    if(gain>0){
      const label='Проценты по вкладу',key='deposit-'+day;
      change(g,'north-reserve',gain,label,key,h,false);
      h.main?.(gain/100,label,key,'north-reserve');
    }
  }
  const loan=s.loan,l=bankLoanStatus(g);
  if(!l?.outstandingCents||!l.dueCents)return;
  if(s.autopay){
    const from=s.autopayAccount, available=Math.max(0,Math.floor(accountBalance(g,from)*100+1e-8));
    repay(g,s,from,Math.min(l.dueCents,available),'autopay-'+loan.paidCents,h);
  }
  for(const [i,payment] of l.quote.installments.entries()){
    if(hourOf(g)+1e-8<payment.hour||loan.paidCents>=payment.cumulative||loan.lateMask&(1<<i))continue;
    loan.lateMask|=1<<i;loan.lateCents+=creditTerms.lateFee*100;
    h.notice?.('Банк «Север»: платёж просрочен. В выписке показан штраф и непогашенная сумма.', 'bank');
  }
}
