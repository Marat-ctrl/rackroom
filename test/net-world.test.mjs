import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,normalizeWorld,worldAction,stepWorld,worldStories} from '../net-world.mjs';
import {worldPage} from '../net-world-ui.mjs';

function fixture(){
  const g={hour:0,cash:50,net:{world:createWorld()},ledger:[]};
  let wallet=50;
  const hooks={
    spendAvailable(amount){if(amount>wallet)return false;wallet-=amount;return true;},
    returnAvailable(amount){wallet+=amount;return true;},
    draw:()=>.1,
  };
  return {g,hooks,balance:()=>wallet,act:(action,args)=>worldAction(g,action,args,hooks)};
}

test('buy-in and cash-out post to the wallet once even after a save round-trip',()=>{
  const {g,balance,act}=fixture();
  const deposit={amount:'10.25',key:'casino-0'};
  assert.equal(act('worldCasinoDeposit',deposit),null);
  assert.equal(balance(),39.75);
  g.net.world=normalizeWorld(JSON.parse(JSON.stringify(g.net.world)));
  assert.match(act('worldCasinoDeposit',deposit),/уже/);
  assert.equal(act('worldCasinoWithdraw',{amount:'10.25',key:'casino-1'}),null);
  assert.equal(balance(),50);
  assert.match(act('worldCasinoWithdraw',{amount:'10.25',key:'casino-1'}),/уже/);
  assert.equal(balance(),50);
});

test('one die roll is persisted, replay does not reroll and maximum spend is enforced',()=>{
  const {g,act}=fixture();
  assert.equal(act('worldCasinoDeposit',{amount:'20',key:'casino-0'}),null);
  assert.match(act('worldCasinoPlay',{amount:'6',guess:'red',key:'casino-1'}),/ставк/);
  assert.equal(act('worldCasinoPlay',{amount:'5',guess:'red',key:'casino-1'}),null);
  assert.equal(g.net.world.casino.balance,2490);
  assert.match(act('worldCasinoPlay',{amount:'5',guess:'red',key:'casino-1'}),/уже/);
  assert.equal(g.net.world.casino.rounds.length,1);
  assert.equal(g.net.world.casino.rounds[0].result,'red');
  for(let i=2;i<5;i++)assert.equal(act('worldCasinoPlay',{amount:'5',guess:'red',key:'casino-'+i}),null);
  assert.match(act('worldCasinoPlay',{amount:'1',guess:'red',key:'casino-5'}),/Лимит/);
  g.hour=24;
  assert.equal(act('worldCasinoPlay',{amount:'1',guess:'red',key:'casino-5'}),null);
});

test('hiding the site leaves money recoverable but prevents funding and play',()=>{
  const {g,act}=fixture();
  assert.equal(act('worldCasinoDeposit',{amount:'5',key:'casino-0'}),null);
  assert.equal(act('worldCasinoHidden',{hidden:'true'}),null);
  assert.match(act('worldCasinoDeposit',{amount:'5',key:'casino-1'}),/скрыт/);
  assert.match(act('worldCasinoPlay',{amount:'1',guess:'red',key:'casino-1'}),/скрыт/);
  assert.equal(act('worldCasinoWithdraw',{amount:'5',key:'casino-1'}),null);
  assert.doesNotMatch(worldPage(g,'home'),/data-net-page="casino"/);
  assert.doesNotMatch(worldPage(g,'casino'),/worldCasinoPlay/);
});

test('no fake mail; electricity and a low cash balance generate one actionable event',()=>{
  const {g,act}=fixture();
  stepWorld(g);
  assert.equal(g.net.world.inbox.length,0);
  g.hour=24;
  g.ledger.push({label:'Электричество',sum:-2.3,hour:24});
  stepWorld(g);
  stepWorld(g);
  assert.equal(g.net.world.inbox.length,1);
  const event=g.net.world.inbox[0];
  assert.equal(event.page,'bank');
  assert.equal(act('worldRead',{id:event.id}),null);
  assert.equal(g.net.world.inbox[0].read,true);
  assert.match(worldPage(g,'inbox'),/Электричество/);
  assert.equal(worldStories(g).length,3);
});

test('bad world records cannot create spendable funds on import',()=>{
  assert.equal(normalizeWorld(undefined).casino.balance,0);
  const world=createWorld();
  world.casino.balance=-1;
  assert.throws(()=>normalizeWorld(world),/Недопустимый/);
  world.casino.balance=10000;
  assert.throws(()=>normalizeWorld(world),/Недопустимый/);
});

test('shipment messages track the actual quantities that entered stock',async()=>{
  const {createShops,shopAction,stepShops}=await import('../net-shops.mjs');
  const {partsList}=await import('../parts-catalog.mjs');
  const {g}=fixture();
  g.net.shops=createShops();
  const part=partsList.find(row=>row.category==='gpu'&&(row.level??0)===0);
  const receipts=[];
  const hooks={pay:()=>true,receive:(id,wear)=>{receipts.push({id,wear});return true;}};
  assert.equal(shopAction(g,'shopAdd',{id:part.id,store:'wholesale',qty:4},hooks),null);
  assert.equal(shopAction(g,'shopCheckout',{account:'cash',key:g.net.shops.revision},hooks),null);
  stepWorld(g);
  assert.equal(g.net.world.inbox.length,0);
  g.hour=14;
  stepShops(g,hooks);
  stepWorld(g);
  assert.equal(receipts.length,2);
  assert.equal(g.net.world.inbox.length,1);
  assert.match(g.net.world.inbox[0].body,/доставлено 2 шт./);
  assert.equal(g.net.world.inbox[0].page,'delivery');
  g.hour=24;
  stepShops(g,hooks);
  stepWorld(g);
  assert.equal(receipts.length,4);
  assert.equal(g.net.world.inbox.length,2);
});

test('round effects move consolidated funds exactly once and denied deposits do not change state',()=>{
  const {g,hooks,act}=fixture();
  const changes=[];
  hooks.outcome=(...row)=>changes.push(row);
  hooks.spendAvailable=()=>false;
  assert.match(act('worldCasinoDeposit',{amount:'5',key:'casino-0'}),/Кредит и резерв/);
  assert.equal(g.net.world.casino.revision,0);
  assert.equal(g.net.world.casino.balance,0);
  hooks.spendAvailable=()=>true;
  assert.equal(act('worldCasinoDeposit',{amount:'5',key:'casino-0'}),null);
  assert.equal(act('worldCasinoPlay',{amount:'1',guess:'blue',key:'casino-1'}),null);
  assert.match(act('worldCasinoPlay',{amount:'1',guess:'blue',key:'casino-1'}),/уже/);
  assert.deepEqual(changes,[[-1,'Игровой зал: раунд','casino-1']]);
});

import {tables,validRound,payoutFor} from '../casino-games.mjs';
test('every table and choice settles at the declared odds and loads from a save',()=>{
  for(const [game,t] of Object.entries(tables))for(const guess of Object.keys(t.options)){
    const {g,act}=fixture();
    assert.equal(act('worldCasinoDeposit',{amount:'10',key:'casino-0'}),null);
    assert.equal(act('worldCasinoPlay',{game,guess,amount:'1',key:'casino-1'}),null);
    assert.deepEqual(normalizeWorld(g.net.world).casino.rounds,g.net.world.casino.rounds);
    let sum=0;
    for(const result of t.results){
      const payout=payoutFor(t,result,guess,100);
      assert.ok(validRound({game,result,guess,payout,stake:100}));
      assert.ok(!validRound({game,result,guess,payout:payout+1,stake:100}));
      sum+=payout;
    }
    assert.ok(sum/t.results.length<=99&&sum/t.results.length>=98,game);
  }
  assert.ok(validRound({result:'red',guess:'red',stake:100,payout:198}));
  assert.ok(!validRound({game:'constructor',result:1,guess:'0',stake:100,payout:0}));
});
