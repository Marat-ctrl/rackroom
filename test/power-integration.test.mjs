import test from 'node:test';
import assert from 'node:assert/strict';
import {advance, decode, dispatch, dispatchStatus, encode} from '../sim.mjs';
import {maintenanceFixture} from '../qa/maintenance-fixture.mjs';

test('a configured hall keeps a dual-input API online through the first A fault, within B and common limits',()=>{
  let g=maintenanceFixture();
  const rack=g.rigs[0].rack;
  assert.equal(dispatch(g,'assignPowerRack',{id:rack,circuits:['A','B']}),null);
  g.hour=69;
  let state=dispatchStatus(g);
  assert.equal(state.electrical.source,'grid');
  assert.equal(state.electrical.circuits.A.failed,true);
  assert.equal(state.electrical.routes.find(r=>r.rigId===1).circuit,'B');
  const previous=g.models[0].requests;
  advance(g,.5);
  assert.ok(g.models[0].requests>previous);
  assert.equal(dispatch(g,'setPowerLimit',{circuit:'B',kw:.25}),null);
  state=dispatchStatus(g);
  assert.equal(state.electrical.routes.find(r=>r.rigId===1).circuit,null);
  g=decode(encode(g));
  assert.equal(g.systems[1].electricalPower.limits.B,.25);
});
