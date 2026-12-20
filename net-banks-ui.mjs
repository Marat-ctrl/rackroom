import {garageClientView} from './garage-client.mjs';
import {bankAccounts, bankOptions, bankOpId, bankLoanStatus, accountBalance, bankSource,
  quoteBankCredit, creditTerms,northDailyPercent} from './net-banks.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const moneyFormatter=new Intl.NumberFormat('ru-RU',{style:'currency',currency:'USD',currencyDisplay:'narrowSymbol'});
const money=n=>moneyFormatter.format(n);
const when=hour=>'день '+(1+Math.floor(hour/24))+' · '+String(Math.floor(hour)%24).padStart(2,'0')+':00';
const form=(g,action,fields)=>'<form class="net-form" data-net-action="'+action+'"><input type="hidden" name="opId" value="'+bankOpId(g)+'">'+fields+'</form>';
const submit=(label,strong=false)=>'<button type="submit"'+(strong?' class="net-primary"':'')+'>'+label+'</button>';
const inputAmount=(max='',value='')=>'<label>Сумма, $ <input name="amount" type="number" step="0.01" min="0.01"'+(max?' max="'+max+'"':'')+(value?' value="'+value+'"':'')+' required></label>';
const picker=(label,name,options,selected='wallet')=>'<label>'+label+' <select name="'+name+'">'+options.map(a=>
  '<option value="'+a.id+'"'+(a.id===selected?' selected':'')+'>'+a.label+' · '+money(a.balance)+'</option>').join('')+'</select></label>';
const hidden=(name,value)=>'<input type="hidden" name="'+name+'" value="'+escape(value)+'">';
const card=(title,body)=>'<section class="net-card"><h3>'+title+'</h3>'+body+'</section>';
const paragraph=text=>'<p class="net-muted">'+text+'</p>';
const lines=g=>{
  const rows=(Array.isArray(g.net?.journal)?g.net.journal:Array.isArray(g.net?.ledger)?g.net.ledger:[]).slice(0,20);
  if(!rows.length)return paragraph('Операции появятся здесь после первого платежа или перевода.');
  return '<div class="net-scroll"><table class="net-table"><thead><tr><th>Время</th><th>Операция</th><th>Счёт</th><th class="net-number">Сумма</th></tr></thead><tbody>'+
    rows.map(row=>{
      const hour=Number(row.hour??0), account=bankAccounts[row.account]?.label??(row.account||'Касса');
      const amount=Number(row.amount??row.sum??(row.cents!=null?row.cents/100:0));
      return '<tr><td>'+when(Number.isFinite(hour)?hour:0)+'</td><td>'+escape(row.label??row.note)+'</td><td>'+
        escape(account)+'</td><td class="net-number net-money">'+(amount>0?'+':'')+money(Number.isFinite(amount)?amount:0)+'</td></tr>';
    }).join('')+'</tbody></table></div>';
};

function service(g,title,tag,description,ids){
  const accounts=g.net?.banks?.accounts??{};
  return card(title,'<p class="net-pill">'+tag+'</p>'+paragraph(description)+ids.map(id=>{
    const a=bankAccounts[id];
    return '<div class="net-row"><div><strong>'+a.label+'</strong><br><span class="net-muted">'+
      (a.kind==='reserve'?(a.bank==='north'?northDailyPercent+'% за игровые сутки. Переведи на текущий счёт, чтобы потратить.':'Деньги на счета и ремонт, без процентов.'):'Выплаты, заказы и коммунальные расходы.')+
      '</span></div>'+ (Object.hasOwn(accounts,id)?'<strong class="net-money">'+money(accountBalance(g,id))+'</strong>':
      form(g,'bankOpen',hidden('account',id)+submit('Открыть счёт')) )+'</div>';
  }).join(''));
}
function routes(g,options){
  return card('Платежи и выплаты',
    paragraph('Свет списывается с выбранного счёта. Если на нём не хватает, остаток платится из кассы.')+
    form(g,'bankUtilitySource',picker('Электричество','account',options,bankSource(g,'utility'))+submit('Применить'))+
    form(g,'bankPayoutSource',picker('Выплаты от клиентов','account',options,bankSource(g,'payout'))+submit('Применить')));
}
function loans(g,options){
  const s=g.net?.banks;
  const loan=bankLoanStatus(g);
  if(!loan){
    const choices=[200,400,800,1200,1400].map(amount=>{
      const q=quoteBankCredit(amount,g.hour);
      return '<details><summary>'+money(q.principal)+' · вернуть '+money(q.total)+'</summary>'+
        paragraph('Комиссия '+money(q.fee)+'. Штраф за каждый пропущенный платёж '+money(creditTerms.lateFee)+
        '. Без автоплатежа, пока не включишь его сам. Лимит годится только на покупки; неиспользованное можно пустить на погашение тела кредита.')+
        '<ul>'+q.installments.map(p=>'<li>'+when(p.hour)+' · '+money(p.cents/100)+'</li>').join('')+'</ul>'+
        form(g,'bankCredit',hidden('amount',amount)+
          '<label><input type="checkbox" name="accept" value="1" required> Принимаю график и штрафы</label>'+
          submit('Открыть лимит',true))+'</details>';
    }).join('');
    return card('Кредит на оборудование',paragraph('«Север» выдаёт один лимит на игру. Ставка за весь срок фиксирована: 8%.')+
      (g.loan?.balance>0?paragraph('Сначала погаси резервный кредит.'):choices));
  }
  const credit=bankAccounts['north-credit'], balance=accountBalance(g,'north-credit');
  const payFrom=[...options,...(balance>0?[{id:'north-credit',label:'Неиспользованный лимит',balance}]:[])];
  const status=loan.dueCents?'<p role="status" class="net-status">К оплате сейчас '+money(loan.dueCents/100)+'</p>':'';
  return card('Кредит на оборудование',
    '<div class="net-row"><span>'+credit.label+'</span><strong class="net-money">'+money(balance)+'</strong></div>'+
    '<div class="net-row"><span>Осталось погасить</span><strong class="net-money">'+money(loan.outstandingCents/100)+'</strong></div>'+
    (s.loan.lateCents?'<div class="net-row"><span>Начислено фиксированных штрафов</span><strong class="net-money">'+money(s.loan.lateCents/100)+'</strong></div>':'')+
    (loan.next?paragraph('Ближайший по графику: '+when(loan.next.hour)+' · '+money(loan.next.cents/100)):'')+
    status+(loan.outstandingCents>0?
      form(g,'bankRepay',picker('Откуда','account',payFrom,s.autopayAccount)+inputAmount(loan.outstandingCents/100,loan.dueCents?loan.dueCents/100:'')+submit('Погасить'))+
      form(g,'bankAutopay',picker('Счёт автоплатежа','account',options,s.autopayAccount)+
      '<label>Автоплатёж <select name="enabled"><option value="0"'+(!s.autopay?' selected':'')+'>Выключен</option><option value="1"'+(s.autopay?' selected':'')+'>Включён</option></select></label>'+
      submit('Сохранить')):paragraph('Кредит погашен. Неиспользованную часть лимита можно потратить на оборудование.')));
}
export function bankPage(g){
  const liquid=bankOptions(g,{payout:true}), movable=bankOptions(g,{transfer:true});
  const current=g.garageClient?.current, studio=current?.stage==='invoice'?garageClientView(g):null;
  const balance=liquid.reduce((total,row)=>total+row.balance,0);
  const summary='<section class="net-bank-summary" aria-label="Сводка"><article class="net-card"><span class="net-muted">Доступно сейчас</span><strong>'+
    money(balance)+'</strong><small>Текущие счета и касса, без резервов и кредита</small></article><article class="net-card"><span class="net-muted">Ожидаемая выплата</span><strong>'+
    money(studio?studio.offer.reward-current.advance:0)+'</strong><small>'+
    (studio?(studio.overdue?'Задержка · ожидается ':'Ожидается ')+when(current.due)+' · ещё не зачислено':'Нет выставленного счёта')+
    '</small>'+(studio?'<button type="button" data-net-page="client">Открыть заказ</button>':'')+'</article></section>';
  return summary+'<div class="net-split"><div>'+
    service(g,'Банк «Реле»','Расчёты','Текущий счёт и отдельный резерв для операционных расходов.',['relay-current','relay-reserve'])+
    service(g,'Банк «Север»','Сбережения и кредит','Текущий счёт, вклад с процентами и лимит на оборудование.',['north-current','north-reserve'])+
    routes(g,liquid)+'</div><div>'+card('Перевод между счетами',movable.length>1?
      form(g,'bankTransfer',picker('Откуда','from',movable)+picker('Куда','to',movable,movable[1].id)+inputAmount()+submit('Перевести',true)):
      paragraph('Открой счёт, чтобы перевести деньги из кассы.'))+
    loans(g,liquid)+card('Выписка по счетам',lines(g))+'</div></div>';
}
