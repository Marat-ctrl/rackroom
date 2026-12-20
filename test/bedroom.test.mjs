import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,decode,dispatch,encode,garagePrice,garageUnlocked,isBedroom,isHall,market,newGame,roomLoad,slotCount} from '../sim.mjs';
function act(g,action,args={}){
  assert.equal(dispatch(g,action,args),null);
}
function affordGarage(g){
  act(g,'buy',{kind:'gpu-used',slot:0});
  act(g,'mode',{mode:'mine',id:1});
  for(let i=0;i<44;i++){
    const quote=market(g);
    if(g.cash+(g.alt*quote.altToBtc+g.btc)*quote.btc>=garagePrice)break;
    advance(g,.125);
  }
  act(g,'swap');act(g,'sellCoins');
  assert.ok(g.cash>=garagePrice);
}
test('first mining payout opens garage between 20 and 55 seconds at ×1',()=>{
  const g=newGame({start:'bedroom'});
  assert.equal(isBedroom(g),true);
  assert.equal(slotCount(g),1);
  assert.equal(garageUnlocked(g),false);
  assert.ok(dispatch(g,'garage'));
  assert.ok(dispatch(g,'loan'));
  assert.ok(dispatch(g,'hall'));
  assert.ok(dispatch(g,'buy',{kind:'gpu-used',slot:1}));
  assert.ok(roomLoad(g).feed<2.55);
  affordGarage(g);
  assert.ok(g.hour>=2&&g.hour<=5.5,g.hour+' h');
  const before=g.cash;
  act(g,'garage');
  assert.ok(garageUnlocked(g));
  assert.equal(g.room,1);
  assert.equal(g.rooms,2);
  assert.equal(g.cash,before-garagePrice);
  assert.equal(g.rigs[0].room,0);
  assert.equal(isBedroom(g,0),true);
  assert.equal(isBedroom(g,1),false);
  assert.ok(dispatch(g,'garage'));
  assert.deepEqual(decode(encode(g)),g);
});

test('the first mining rig moves to garage or back to bedroom without purchase',()=>{
  const g=newGame({start:'bedroom'});
  affordGarage(g);act(g,'garage');
  const before=g.cash;
  act(g,'moveRig',{id:1,room:1,slot:5});
  assert.deepEqual([g.rigs[0].room,g.rigs[0].slot,g.rigs[0].mode],[1,5,'idle']);
  assert.ok(dispatch(g,'moveRig',{id:1,room:0,slot:1}));
  act(g,'moveRig',{id:1,room:0,slot:0});
  assert.equal(g.cash,before);
  assert.deepEqual(decode(encode(g)),g);
});

test('bedroom progression does not bypass garage by starting from a forged hall checkpoint',()=>{
  const g=newGame({start:'bedroom'});
  g.cash=5000;
  assert.ok(dispatch(g,'garage'));
  assert.ok(dispatch(g,'hall'));
  g.marks.sold=true;act(g,'garage');act(g,'hall');
  assert.equal(isHall(g),true);
  for(let i=0;i<3;i++)act(g,'expand');
  assert.equal(g.rooms,6);
  assert.ok(dispatch(g,'expand'));
  assert.deepEqual(decode(encode(g)),g);
  const damaged=JSON.parse(encode(g));damaged.game.systems[1].site='bedroom';
  assert.throws(()=>decode(JSON.stringify(damaged)));
});

test('unmarked garages remain first-class old saves',()=>{
  const g=newGame();
  assert.ok(!isBedroom(g));
  assert.ok(garageUnlocked(g));
  assert.equal(slotCount(g),6);
  assert.equal(g.systems[0].site,undefined);
  assert.deepEqual(decode(encode(g)),g);
});
