import test from 'node:test';
import assert from 'node:assert/strict';
import {adminCommand} from '../admin.mjs';
import {newGame,dispatch,encode,decode} from '../sim.mjs';
import {wikiPage} from '../wiki-ui.mjs';
test('sandbox credits persist without counting as mining income',()=>{
  const g=newGame(),before=g.cash,income=g.totals.revenue;
  adminCommand(g,1000);
  assert.equal(decode(encode(g)).cash,before+1000);
  assert.equal(g.totals.revenue,income);
  for(const x of [{scenario:true},{challenge:true}]){
    const run={...g,...x};adminCommand(run,10000);assert.equal(run.cash,g.cash);
  }
});
test('stop mining leaves the rig installed',()=>{
  const g=newGame({start:'bedroom'});
  dispatch(g,'buy',{kind:'gpu-used',slot:0});dispatch(g,'mode',{mode:'mine',id:1});
  assert.equal(g.rigs[0].mode,'mine');
  adminCommand(g,'stop');assert.equal(g.rigs[0].mode,'idle');
});
test('wiki favourites show selected guides',()=>{
 const html=wikiPage({},{topic:1,pins:['inspect-pc']});
 assert.match(html,/Осмотр домашнего ПК/);assert.doesNotMatch(html,/Как открыть гараж/);
});
