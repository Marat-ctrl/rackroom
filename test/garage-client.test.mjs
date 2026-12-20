import test from 'node:test';
import assert from 'node:assert/strict';
import {garageClientAction as act, garageClientView as view, stepGarageClient as step, validateGarageClient as validate, garageClientDraw} from '../garage-client.mjs';
import {receiveWorkshopStock} from '../workshop.mjs';
import {createShops,shopAction,stepShops} from '../net-shops.mjs';

const fixture=()=>({hour:10,cash:80,room:1,systems:[{site:'bedroom',power:true},{site:'garage',power:true}],net:{shops:createShops()}});
function run(g,hours,hooks={}){for(let i=0;i<Math.round(hours*4);i++){g.hour+=.25;step(g,.25,hooks);}}
const buy=(g,store)=>{
  const hooks={pay(amount){g.cash-=amount;return true;},level:1,receive:(id,condition)=>receiveWorkshopStock(g,id,condition)};
  assert.equal(shopAction(g,'shopAdd',{id:view(g).target,store},hooks),null);
  assert.equal(shopAction(g,'shopCheckout',{key:g.net.shops.revision},hooks),null);
  return ()=>stepShops(g,hooks);
};
test('real delivery is required and the purchased disk is reserved once',()=>{
  const g=fixture();assert.equal(act(g,'clientAccept'),null);const deliver=buy(g,'retail');
  assert.match(act(g,'clientReserve',{key:'new'}),/складе/);
  run(g,2);deliver();assert.equal(act(g,'clientReserve',{key:'new'}),null);
  assert.equal(g.workshop.stock[view(g).target],undefined);
  assert.match(act(g,'clientReserve',{key:'new'}),/заказ/);
  assert.equal(garageClientDraw(g,1),.18);
  assert.equal(garageClientDraw(g,0),0);
});
test('used lowers purchase cost but sacrifices deadline margin, requiring power',()=>{
  const g=fixture();const q=view(g);
  assert.ok(q.options.used.price<q.options.retail.price);
  assert.ok(q.options.used.finish>q.options.retail.finish);
  assert.equal(act(g,'clientAccept'),null);const deliver=buy(g,'used');run(g,5);deliver();
  assert.equal(act(g,'clientReserve',{key:'used'}),null);
  g.systems[1].power=false;
  const before=view(g).order.remaining;
  run(g,1);assert.equal(view(g).order.remaining,before);
  run(g,10);assert.equal(view(g).order.stage,'missed');assert.equal(g.garageClient.reputation,0);
  assert.equal(g.workshop.usedDrives[view(g).target].length,1);
});
test('invoice delay, one payment after reload, and better repeat customer',()=>{
  let g=fixture();const credit=[];const mail=[];const hooks={credit:(amount,label)=>credit.push([amount,label]),mail:entry=>mail.push(entry)};
  act(g,'clientAccept');receiveWorkshopStock(g,view(g).target,null);act(g,'clientReserve',{key:'new'});
  run(g,6,hooks);assert.equal(view(g).order.stage,'invoice');
  run(g,4,hooks);assert.equal(view(g).overdue,true);assert.equal(credit.length,0);assert.equal(mail.length,2);
  g=JSON.parse(JSON.stringify(g));assert.ok(validate(g));
  run(g,4,hooks);assert.equal(view(g).order.stage,'paid');assert.equal(credit[0][0],92);
  run(g,6,hooks);assert.equal(credit.length,1);assert.equal(g.garageClient.reputation,1);
  assert.equal(act(g,'clientRepeat'),null);assert.ok(view(g).offer.reward>92);
});
test('blocks a malformed timer and leaves old saves valid',()=>{
  const g=fixture();assert.ok(validate(g));act(g,'clientAccept');assert.ok(validate(g));
  g.garageClient.current.deadline=-1;assert.equal(validate(g),false);
});
test('advance makes the used disk affordable; cancellation cannot keep client cash',()=>{
  const g=fixture();g.cash=1;
  const moves=[];const hooks={credit(amount){moves.push(amount);g.cash+=amount;}};
  act(g,'clientAccept',{},hooks);assert.equal(g.cash,23);
  assert.ok(view(g).options.used.price<g.cash);
  assert.equal(act(g,'clientCancel',{},hooks),null);
  run(g,6,hooks);assert.equal(g.cash,1);assert.deepEqual(moves,[22,-22]);
  assert.ok(validate(g));
});
test('successful first request pays its 92 dollar contract including advance, not on top',()=>{
  const g=fixture();const moves=[],hooks={credit(value){moves.push(value);}};
  act(g,'clientAccept',{},hooks);receiveWorkshopStock(g,view(g).target,null);act(g,'clientReserve',{key:'new'},hooks);
  run(g,14,hooks);
  assert.deepEqual(moves,[22,70]);
  assert.ok(validate(g));
});
test('normal game can fund workshop order with the disclosed advance and clear its invoice',async()=>{
  const {newGame,dispatch,encode,decode,advance,finance,roomLoad}=await import('../sim.mjs');
  let g=newGame({start:'bedroom'});g.cash=g.openingCash=101;g.marks.sold=true;
  const apply=(kind,args={})=>assert.equal(dispatch(g,kind,args),null);
  apply('garage');assert.equal(g.cash,1);
  apply('clientAccept');assert.equal(g.cash,23);
  apply('shopAdd',{id:view(g).target,store:'used'});
  apply('shopCheckout',{key:g.net.shops.revision});advance(g,5);
  apply('clientReserve',{key:'used'});assert.equal(roomLoad(g).kw,.18);
  advance(g,10);assert.equal(view(g).order.stage,'invoice');
  g=decode(encode(g));advance(g,4);
  assert.ok(g.net.world.inbox.some(x=>x.title==='Студия задерживает перевод'));
  advance(g,4);assert.equal(view(g).order.stage,'paid');
  assert.equal(g.loan,null);assert.equal(g.garageClient.reputation,1);
  assert.equal(finance(g).cashDrift,0);
});
