import test from 'node:test';
import assert from 'node:assert/strict';
import {advance, dispatch, finance, newGame} from '../sim.mjs';

test('new sites have different recurring costs even with equipment turned off',()=>{
  function occupy(layout){
    const game=newGame();
    game.cash=game.openingCash=5000;
    assert.equal(dispatch(game,'hall',{layout}),null);
    const previous=game.cash;
    advance(game,1);
    assert.ok(Math.abs(finance(game).cashDrift)<1e-8);
    return previous-game.cash;
  }
  const baseline=occupy('standard');
  assert.ok(Math.abs((baseline-occupy('retrofit'))-.45)<1e-8);
  assert.ok(Math.abs((occupy('edge')-baseline)-.75)<1e-8);
});
