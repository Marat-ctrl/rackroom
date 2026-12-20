import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame, dispatch, advance, encode, decode, roomLoad, market, contracts} from '../backups/sim-v1.mjs';
function act(g,type,args={}) { assert.equal(dispatch(g,type,args),null); }
function garage(g=newGame()) {
  act(g,'buy',{kind:'gpu-used',slot:0}); act(g,'mode',{id:1,mode:'mine'});
  return g;
}
function hall() { const g=newGame(); g.cash=2500; act(g,'hall'); return g; }
test('cash and occupied slots are checked before purchase',()=>{
  const g=garage(); g.cash=250; const balance=g.cash;
  assert.ok(dispatch(g,'buy',{kind:'gpu-used',slot:0}));
  assert.ok(dispatch(g,'buy',{kind:'gpu-efficient',slot:1}));
  assert.equal(g.cash,balance); assert.equal(g.rigs.length,1);
});
test('mining accumulates coins but not cash until sold, and electricity is billed',()=>{
  const g=garage(), balance=g.cash; advance(g,10);
  assert.ok(g.cash<balance); assert.ok(g.alt>0);
  act(g,'swap'); assert.equal(g.alt,0); assert.ok(g.btc>0);
  act(g,'sellCoins'); assert.equal(g.btc,0); assert.ok(g.cash>balance);
});
test('busy GPU cannot be reassigned; SLA tracks an unpowered room',()=>{
  const g=hall();
  act(g,'buy',{kind:'gpu-efficient',slot:0});
  act(g,'contract',{key:'gpu',ids:[1]});
  assert.ok(dispatch(g,'mode',{id:1,mode:'mine'}));
  assert.ok(dispatch(g,'contract',{key:'gpu',ids:[1]}));
  act(g,'power',{on:false});
  advance(g,contracts.gpu.hours);
  assert.ok(g.ledger.some(row=>row.label.includes('Штраф')));
  assert.equal(g.rigs[0].mode,'idle');
});
test('duplicate GPU references do not count as separate devices',()=>{
  const g=hall(); act(g,'buy',{kind:'gpu-efficient',slot:0});
  assert.ok(dispatch(g,'train',{key:'vision',quality:'clean',ids:[1,1]}));
});
test('training and serving reserve compute and produce separate cash entries',()=>{
  const g=hall(); act(g,'buy',{kind:'gpu-efficient',slot:0});
  act(g,'train',{key:'text',quality:'standard',ids:[1]});
  assert.ok(dispatch(g,'sellRig',{id:1}));
  advance(g,42); assert.equal(g.model.phase,'ready'); assert.ok(g.model.score>0);
  act(g,'deploy',{ids:[1]}); advance(g,5); assert.ok(g.model.requests>0);
  assert.ok(g.ledger.some(row=>row.label==='Запросы к модели'));
});
test('an underserved garage throttles and trips equipment, then recovers',()=>{
  const g=garage(); g.cash=520; act(g,'buy',{kind:'gpu-used',slot:1}); act(g,'mode',{id:2,mode:'mine'});
  act(g,'buy',{kind:'gpu-used',slot:2}); act(g,'mode',{id:3,mode:'mine'});
  advance(g,8); assert.ok(g.rigs.some(x=>x.tripped));
  act(g,'upgrade',{key:'cool'}); advance(g,8); assert.ok(g.rigs.every(x=>!x.tripped));
});
test('saves round-trip and reject malformed or contradictory state',()=>{
  const g=hall(); act(g,'buy',{kind:'gpu-efficient',slot:0}); act(g,'train',{key:'text',quality:'standard',ids:[1]}); advance(g,5);
  assert.deepEqual(decode(encode(g)),g);
  assert.throws(()=>decode('{}'));
  const forged=JSON.parse(encode(g)); forged.game.rigs[0].room=19;
  assert.throws(()=>decode(JSON.stringify(forged)));
});
test('pause is zero simulation time; seeded markets replay',()=>{
  const a=garage(), b=garage();
  advance(a,0); assert.equal(a.hour,0); advance(a,18); advance(b,18);
  assert.deepEqual(a,b); assert.deepEqual(market(a), market(b));
});
test('colocation consumes resources; a powered room cannot oversell slots',()=>{
  const g=hall(); act(g,'upgrade',{key:'cool'}); act(g,'contract',{key:'room'});
  assert.ok(roomLoad(g).reservedSlots>=10);
  assert.ok(dispatch(g,'buy',{kind:'gpu-used',slot:0}));
  advance(g,48);
  assert.equal(roomLoad(g).reservedSlots,0);
  assert.ok(g.ledger.some(x=>x.label.includes('Аренда')));
});
test('unsubsidized start reaches the full loop without debug funds',()=>{
  const g=garage(); g.cash=520; act(g,'buy',{kind:'gpu-used',slot:1}); act(g,'mode',{id:2,mode:'mine'});
  advance(g,50); act(g,'swap'); act(g,'sellCoins'); act(g,'hall');
  act(g,'contract',{key:'gpu',ids:[1]});
  act(g,'train',{key:'text',quality:'standard',ids:[2]});
  advance(g,44); assert.ok(g.cash>0); assert.equal(g.model.phase,'ready');
  act(g,'deploy',{ids:[2]}); advance(g,5); assert.ok(g.model.requests>0);
});
test('the journal bills the whole interval, not just the first tick of an hour',()=>{
  const g=garage(), initial=g.cash;
  advance(g,7.625);
  const fees=g.ledger.filter(r=>['Электричество','Помещение и обслуживание'].includes(r.label));
  assert.ok(Math.abs(initial-g.cash+fees.reduce((cost,r)=>cost+r.sum,0))<1e-8);
});
test('new rooms have independent electrical, cooling and slot budgets',()=>{
  const g=hall(); act(g,'buy',{kind:'gpu-efficient',slot:0});
  act(g,'expand'); assert.equal(g.room,1); assert.equal(roomLoad(g).used,0);
  act(g,'buy',{kind:'gpu-used',slot:0}); act(g,'power',{on:false});
  assert.equal(roomLoad(g,0).up,true); assert.equal(roomLoad(g,1).up,false);
  assert.deepEqual(decode(encode(g)),g);
});
