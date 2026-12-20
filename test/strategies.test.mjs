import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,dispatch,advance,offers} from '../sim.mjs';

function buildFirstHall() {
  const g=newGame();
  function use(action,args={}) {assert.equal(dispatch(g,action,args),null);}
  use('buy',{kind:'gpu-used',slot:0});
  use('buy',{kind:'gpu-used',slot:1});
  for(const id of [1,2])use('mode',{id,mode:'mine'});
  advance(g,60);use('swap');use('sellCoins');use('hall');
  for(const [slot,kind] of ['rack','feed','cool','net'].entries())use('build',{kind,slot});
  const rack=g.systems[g.room].units.find(unit=>unit.kind==='rack').id;
  use('buy',{kind:'gpu-used',rack,u:0});
  return {g,use};
}

test('GPU leasing pays first and model API can overtake on a longer horizon',()=>{
  const lease=buildFirstHall(), ml=buildFirstHall();
  const offer=offers(lease.g).find(x=>x.key==='gpu');
  lease.use('contract',{offerId:offer.id,ids:[3]});
  ml.use('train',{key:'text',quality:'standard',ids:[3]});
  advance(lease.g,38);advance(ml.g,38);
  assert.ok(lease.g.ledger.some(row=>row.label.startsWith('Аренда:')));
  assert.ok(lease.g.cash>ml.g.cash,'On the short horizon the paid rental beats training costs');
  ml.use('deploy',{modelId:ml.g.models[0].id,ids:[3]});
  advance(lease.g,34);advance(ml.g,34);
  assert.ok(ml.g.models[0].requests>0);
  assert.ok(ml.g.cash>lease.g.cash,'On the longer horizon API sales exceed one completed lease');
});
