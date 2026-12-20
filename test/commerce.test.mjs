import test from 'node:test';
import assert from 'node:assert/strict';
import {offers,negotiate,quoteOptions,finance,record,asicStats,contractPenalty} from '../commerce.mjs';
const world=(hour=3)=>({hour,room:0,stage:1,cash:455,totals:{revenue:0,costs:0}});
const gear={kw:.64,rate:11,compute:1,vram:8,price:170};
const prices={btc:69000,difficulty:1,altToBtc:.0000176,tariff:.7};
test('offers are deterministic, rotate, and scope their id to a room',()=>{
  const g=world(), fresh=offers(g);
  assert.deepEqual(fresh,offers({...g})); assert.equal(new Set(fresh.map(o=>o.key)).size,3);
  assert.notDeepEqual(fresh,offers(world(26)));
  assert.notDeepEqual(fresh.map(x=>x.id),offers({...g,room:1}).map(x=>x.id));
  assert.equal(offers({...g,stage:0}).length,0);
});
test('negotiation accepts posted terms, counters a modest push and refuses the rest',()=>{
  const g=world(), gpu=offers(g).find(o=>o.key==='gpu');
  assert.equal(negotiate(g,gpu.id).status,'accepted');
  const more=negotiate(g,gpu.id,{quantity:2,pay:Math.round(gpu.pay*2.7)});
  assert.equal(more.status,'counter'); assert.equal(more.offer.gpus,2); assert.equal(more.offer.net,gpu.net*2);
  assert.equal(negotiate(g,gpu.id,{pay:10*gpu.pay}).status,'rejected');
  assert.equal(negotiate(world(gpu.expires),gpu.id).status,'rejected');
});
test('forecasts use one horizon and do not invent earnings before training finishes',()=>{
  const g=world(), offer=offers(g).find(x=>x.key==='gpu');
  const q=quoteOptions(g,gear,prices,offer,{compute:31,vram:8,price:.54,demand:66},{price:85,work:1,score:61});
  assert.equal(q.mining.hours,24); assert.equal(q.model.revenue,0); assert.ok(q.model.net<0);
  assert.equal(q.rental.cashIn,offer.hours<=24?offer.pay:0);
  assert.equal(q.rental.net,q.rental.revenue-q.rental.cost);
  assert.equal(quoteOptions(g,{...gear,vram:4},prices,offer,{vram:8},{price:85}).model.available,false);
});
test('finance keeps old totals distinct and reconciles new cash movements',()=>{
  const g=world();g.cash=430;g.totals={revenue:75,costs:100};
  record(g,'mining',42);g.cash+=42;g.totals.revenue+=42;
  record(g,'electricity',-11);g.cash-=11;g.totals.costs+=11;
  assert.equal(finance(g).legacyNet,-25);
  assert.equal(finance(g).revenue,117);
  assert.equal(finance(g).cashDrift,0);
});
test('ASlC statistics react to efficiency and difficulty; penalties respect SLA',()=>{
  const g=world(), asic={kw:1.15,rate:20}; const offer=offers(g).find(o=>o.key==='gpu');
  assert.ok(asicStats(g,asic,prices,.5).hashrate<asicStats(g,asic,prices).hashrate);
  assert.ok(asicStats(g,asic,{...prices,difficulty:1.3}).btcPerHour<asicStats(g,asic,prices).btcPerHour);
  assert.equal(contractPenalty(offer,0),0);assert.ok(contractPenalty(offer,offer.hours)<offer.pay);
});
