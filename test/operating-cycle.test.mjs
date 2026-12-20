import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,advance,decode,encode,dispatch,finance,offers,roomLoad} from '../sim.mjs';
function random(seed){
  return n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
}
function act(g,action,args={}){
  assert.equal(dispatch(g,action,args),null);
}
function scenario(){
  const g=newGame();g.cash=7200;g.openingCash=7200;
  act(g,'buy',{kind:'gpu-used',slot:0});act(g,'mode',{mode:'mine',id:1});
  for(let i=0;i<2;i++){
    act(g,i?'expand':'hall');
    for(const [slot,kind] of ['rack','feed','cool','net','ups','rack'].entries())act(g,'build',{kind,slot});
    const racks=g.systems[g.room].units.filter(u=>u.kind==='rack');
    for(const rack of racks){
      act(g,'buy',{kind:'gpu-used',rack:rack.id,u:0});
      act(g,'buy',{kind:'gpu-efficient',rack:rack.id,u:4});
    }
  }
  return g;
}
function operate(g,seed){
  const next=random(seed);
  for(let i=0;i<68;i++){
    const room=1+next(2);
    act(g,'room',{room});
    const onsite=g.rigs.filter(r=>r.room===room), free=onsite.filter(r=>r.mode==='idle'||r.mode==='mine');
    const chosen=free[next(Math.max(1,free.length))];
    switch(next(10)){
      case 0:
      case 1:
        if(chosen)dispatch(g,'mode',{id:chosen.id,mode:chosen.mode==='mine'?'idle':'mine'});
        break;
      case 2:{
        const offer=offers(g).find(o=>o.key==='gpu');
        if(chosen)dispatch(g,'contract',{offerId:offer.id,ids:[chosen.id]});
        break;
      }
      case 3:{
        const offer=offers(g).find(o=>o.key==='colo');
        dispatch(g,'contract',{offerId:offer.id});break;
      }
      case 4:
        if(chosen&&g.models.length<5)dispatch(g,'train',{key:'text',quality:'standard',ids:[chosen.id]});
        break;
      case 5:{
        const model=g.models.find(m=>m.phase==='ready');
        if(chosen&&model)dispatch(g,'deploy',{modelId:model.id,ids:[chosen.id]});
        break;
      }
      case 6:
        dispatch(g,'power',{on:!g.systems[room].power});break;
      case 7:{
        const c=g.contracts.find(c=>c.room===room);
        if(c)dispatch(g,'renewContract',{offerId:c.id,on:true});
        break;
      }
      case 8:{
        const c=g.contracts.find(c=>c.room===room);
        if(c)dispatch(g,'endContract',{offerId:c.id,proceed:true});
        break;
      }
      case 9:
        dispatch(g,'swap');dispatch(g,'sellCoins');break;
    }
    advance(g,1+next(11)/2);
    assert.ok(Math.abs(finance(g).cashDrift)<1e-5);
    assert.ok(g.systems.every((_,r)=>roomLoad(g,r).reservedNet>=0));
    if(i%5===0)g=decode(encode(g));
  }
  return g;
}
test('mixed play remains deterministic and valid through save reloads, contract turnover and outages',()=>{
  for(const seed of [11,33,67,81,123,271,469,711]){
    const first=operate(scenario(),seed), replay=operate(scenario(),seed);
    assert.deepEqual(first,replay);
  }
});
