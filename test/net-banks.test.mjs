import test from 'node:test';
import assert from 'node:assert/strict';
import {createBanks, normalizeBanks, bankAction, bankSource, bankOptions, bankPay, bankRefund, bankExternalCents, accountBalance, stepBanks, quoteBankCredit, bankOpId} from '../net-banks.mjs';

function game(cash=300) { return {cash, hour:0, net:{banks:createBanks()}}; }
function harness(g) {
  const rows=[];
  const h={walletDelta(amount,label,key){g.cash+=amount;rows.push({account:'wallet',amount,label,key});},
    cash(amount,label){g.cash+=amount;rows.push({account:'wallet',amount,label});},
    record(account,amount,label,key){rows.push({account,amount,label,key});}};
  const act=(action,args={})=>bankAction(g,action,{opId:bankOpId(g),...args},h);
  return {h,act,rows};
}

test('wallet and bank transfer in paired exact-cent journal legs; duplicate form does not debit twice',()=>{
  const g=game(300.125), {act,rows}=harness(g);
  assert.equal(act('bankOpen',{account:'relay-current'}),null);
  const opId=bankOpId(g);
  assert.equal(act('bankTransfer',{from:'wallet',to:'relay-current',amount:'80.12',opId}),null);
  assert.match(act('bankTransfer',{from:'wallet',to:'relay-current',amount:'80.12',opId}),/устар/);
  assert.equal(g.cash,220.005);
  assert.equal(accountBalance(g,'relay-current'),80.12);
  assert.equal(rows[0].amount+rows[1].amount,0);
  assert.equal(rows[0].key,rows[1].key);
});

test('reserve cash needs express transfer, utility and payout stay on valid opened accounts',()=>{
  const g=game(), {act,h}=harness(g);
  assert.equal(bankSource(g,'utility'),'wallet');
  assert.match(act('bankUtilitySource',{account:'relay-current'}),/доступ/);
  for(const account of ['relay-current','north-reserve']) assert.equal(act('bankOpen',{account}),null);
  assert.equal(act('bankUtilitySource',{account:'relay-current'}),null);
  assert.equal(act('bankPayoutSource',{account:'relay-current'}),null);
  assert.equal(bankSource(g,'payout'),'relay-current');
  assert.equal(act('bankTransfer',{from:'wallet',to:'north-reserve',amount:100}),null);
  assert.equal(bankOptions(g,{casino:true}).some(x=>x.id==='north-reserve'),false);
  assert.equal(bankPay(g,1,'Тест','north-reserve','pay-A',h),false);
  assert.equal(bankExternalCents(g,1001,'Аренда','relay-current','revenue-A',h),true);
  assert.equal(bankExternalCents(g,1001,'Аренда','relay-current','revenue-A',h),false);
  assert.equal(bankExternalCents(g,-102,'Электричество','relay-current','electricity-A',h),true);
  assert.equal(accountBalance(g,'relay-current'),8.99);
});

test('fixed disclosed credit terms, no cash-out, autopay default off, exact return to source',()=>{
  const g=game(), {act,h}=harness(g);
  const q=quoteBankCredit(400,0);
  assert.ok(q.total>400);assert.equal(q.installments.reduce((sum,x)=>sum+x.cents,0),q.totalCents);
  assert.equal(act('bankCredit',{amount:400,accept:'1'}),null);
  assert.equal(accountBalance(g,'north-credit'),400);
  assert.equal(g.net.banks.autopay,false);
  assert.equal(bankOptions(g,{casino:true}).some(x=>x.id==='north-credit'),false);
  assert.match(act('bankTransfer',{from:'north-credit',to:'wallet',amount:10}),/кредит/i);
  assert.equal(bankPay(g,100,'Заказ','north-credit','order-1',h),true);
  assert.equal(bankRefund(g,100,'Возврат','north-credit','refund-1',h),true);
  assert.equal(accountBalance(g,'north-credit'),400);
  g.hour=80;stepBanks(g,h);
  assert.equal(g.net.banks.loan.paidCents,0);
  assert.ok(g.net.banks.loan.lateCents>0);
  const fee=g.net.banks.loan.lateCents;
  stepBanks(g,h);assert.equal(g.net.banks.loan.lateCents,fee);
  assert.equal(act('bankAutopay',{enabled:'1',account:'wallet'}),null);
  const cash=g.cash;stepBanks(g,h);
  assert.ok(g.cash<cash);
  assert.ok(g.net.banks.loan.paidCents>0);
});

test('deposit interest accrues on game clock and balances and routes validate on import',()=>{
  const g=game(),{act,h}=harness(g);
  assert.equal(act('bankOpen',{account:'north-reserve'}),null);
  assert.equal(act('bankTransfer',{from:'wallet',to:'north-reserve',amount:200}),null);
  const clock=g.hour;
  stepBanks(g,h); assert.equal(accountBalance(g,'north-reserve'),200);
  g.hour=clock+24;stepBanks(g,h); assert.ok(accountBalance(g,'north-reserve')>200);
  stepBanks(g,h); assert.equal(accountBalance(g,'north-reserve'),200.4);
  const copy=JSON.parse(JSON.stringify(g.net.banks));
  assert.deepEqual(normalizeBanks(copy),copy);
  copy.accounts['north-reserve'].cents=-50;
  assert.equal(normalizeBanks(copy),null);
  const empty=createBanks();empty.utility='north-reserve';
  assert.equal(normalizeBanks(empty),null);
});
