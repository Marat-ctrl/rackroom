import test from 'node:test';
import assert from 'node:assert/strict';
import {partsList} from '../parts-catalog.mjs';
import {createShops, normalizeShops, shopAction, shopQuote, stepShops} from '../net-shops.mjs';

const gpu='gpu-flint-01', drive='drive-shale-01';
function rig({cash=600,stage=1}={}){
  const g={hour:0,stage,cash,systems:[{site:'bedroom'}],net:{shops:createShops()}};
  const items=[], payments=[];
  const hooks={
    pay(amount,label,account,key){if(g.cash<amount)return false;g.cash=Math.round((g.cash-amount)*100)/100;payments.push({amount,label,account,key});return true;},
    refund(amount,label,account,key){g.cash=Math.round((g.cash+amount)*100)/100;payments.push({amount:-amount,label,account,key});return true;},
    receive(id,condition){items.push([id,condition]);return true;},
    remove(id,condition){const at=items.findIndex(i=>i[0]===id&&i[1]===condition);if(at<0)return false;items.splice(at,1);return true;}
  };
  return {g,items,payments,act:(action,args)=>shopAction(g,action,args,hooks),
    advance(hour){g.hour=hour;stepShops(g,hooks);}};
}
test('three stores quote existing parts and give a meaningful price, condition and arrival trade-off',()=>{
  const {g}=rig();
  assert.ok(partsList.every(p=>shopQuote(g,p.id,'retail')?.part.id===p.id));
  const ret=shopQuote(g,drive,'retail'), used=shopQuote(g,drive,'used'), pro=shopQuote(g,drive,'wholesale');
  assert.ok(used.unitCents<pro.unitCents&&pro.unitCents<ret.unitCents);
  assert.ok(used.condition>0&&used.condition<1&&ret.condition===null);
  assert.ok(ret.arrival<pro.arrival&&pro.min===2);
});
test('checkout charges once, deliveries use game hours, used condition and return survive JSON',()=>{
  const {g,items,payments,act,advance}=rig();
  const offer=shopQuote(g,drive,'used');
  assert.equal(act('shopAdd',{id:drive,store:'used'}),null);
  const revision=g.net.shops.revision;
  assert.equal(act('shopCheckout',{key:revision,account:'cash'}),null);
  assert.ok(act('shopCheckout',{key:revision,account:'cash'}));
  assert.equal(payments.length,1);
  advance(offer.arrival-.01);
  assert.equal(items.length,0);
  g.net.shops=normalizeShops(JSON.parse(JSON.stringify(g.net.shops)));
  assert.ok(g.net.shops);
  advance(offer.arrival);
  assert.deepEqual(items,[[drive,offer.condition]]);
  advance(offer.arrival);
  assert.equal(items.length,1);
  assert.equal(act('shopReturn',{id:'1'}),null);
  assert.equal(items.length,0);
  assert.equal(g.cash,600);
  assert.ok(act('shopReturn',{id:'1'}));
});
test('wholesale ships in two batches and cancelling only refunds units not shipped',()=>{
  const {g,items,act,advance,payments}=rig();
  const offer=shopQuote(g,gpu,'wholesale');
  assert.equal(act('shopAdd',{id:gpu,store:'wholesale',qty:3}),null);
  assert.equal(act('shopCheckout',{key:g.net.shops.revision,account:'ops'}),null);
  assert.equal(payments[0].account,'ops');
  advance(offer.arrival);
  assert.equal(items.length,2);
  assert.equal(act('shopCancel',{id:'1'}),null);
  advance(offer.arrival+100);
  assert.equal(items.length,2);
  assert.equal(g.cash,600-2*offer.unitCents/100);
});
test('short funds and imported invalid carts do not mutate inventory or debit',()=>{
  const {g,items,act,payments}=rig({cash:0});
  assert.equal(act('shopAdd',{id:gpu,store:'retail'}),null);
  assert.ok(act('shopCheckout',{key:g.net.shops.revision,account:'cash'}));
  assert.equal(items.length,0);assert.equal(payments.length,0);assert.equal(g.net.shops.cart.length,1);
  assert.equal(normalizeShops({...g.net.shops,cart:[{store:'used',partId:'bogus',qty:1}]}),null);
});
test('live prices and tracker change only at the next game day',()=>{
  const {g,act,advance}=rig();
  const a=shopQuote(g,gpu,'retail').unitCents;
  assert.equal(act('shopWatch',{id:gpu,store:'retail'}),null);
  advance(23.99);
  assert.equal(shopQuote(g,gpu,'retail').unitCents,a);
  advance(24);
  assert.notEqual(shopQuote(g,gpu,'retail').unitCents,a);
  assert.equal(g.net.shops.watch[0].startCents,a);
});
test('locked suppliers cannot be ordered early and unavailable stock does not duplicate delivery',()=>{
  const home=rig({stage:0});
  assert.ok(home.act('shopAdd',{id:gpu,store:'wholesale'}));
  const {g,act}=rig();
  act('shopAdd',{id:gpu,store:'retail'});
  act('shopCheckout',{key:g.net.shops.revision});
  let received=0;
  g.hour=9;
  stepShops(g,{receive:()=>false});
  assert.equal(g.net.shops.orders[0].batches[0].delivered,0);
  stepShops(g,{receive:()=>{received++;return true;}});
  stepShops(g,{receive:()=>{received++;return true;}});
  assert.equal(received,1);
});
