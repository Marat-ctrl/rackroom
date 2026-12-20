import test from 'node:test';
import assert from 'node:assert/strict';
import {advance, decode, dispatch, encode} from '../sim.mjs';

import {maintenanceFixture} from '../qa/maintenance-fixture.mjs';

test('a reserved spare cannot be sold, moved or assigned twice; an in-flight work order persists',()=>{
  let g=maintenanceFixture();
  assert.equal(dispatch(g,'buyPart',{kind:'fan'}),null);
  assert.equal(dispatch(g,'scheduleMaintenance',{id:1,targetId:2,kind:'fan'}),null);
  assert.notEqual(dispatch(g,'mode',{mode:'mine',id:2}),null);
  assert.notEqual(dispatch(g,'sellRig',{id:2}),null);
  g=decode(encode(g));
  advance(g,8);
  assert.deepEqual(g.models[0].ids,[2]);
  assert.equal(g.rigs[0].mode,'idle');
  assert.equal(g.rigs[1].mode,'serve');
  assert.ok(Math.abs(g.cash-(g.openingCash+g.totals.revenue-g.totals.costs))<1e-6);
  assert.ok(decode(encode(g)));
});

test('cancel before the window returns the reserved part without paying twice',()=>{
  let g=maintenanceFixture();
  const start=g.hour+2, opening=g.cash;
  assert.equal(dispatch(g,'buyPart',{kind:'fan'}),null);
  assert.equal(dispatch(g,'scheduleMaintenance',{id:1,targetId:2,kind:'fan',start}),null);
  g=decode(encode(g));
  assert.equal(dispatch(g,'cancelMaintenance',{id:1}),null);
  assert.equal(dispatch(g,'cancelMaintenance',{id:1})!==null,true);
  assert.equal(g.maintenance.parts.fan,1);
  assert.equal(g.cash,opening-38);
  assert.deepEqual(g.models[0].ids,[1]);
  assert.equal(dispatch(g,'mode',{mode:'mine',id:2}),null);
});
