import {newGame,advance,decode,encode,dispatch,offers,market} from '../sim.mjs';
import assert from 'node:assert/strict';
function act(g,a,p={}){assert.equal(dispatch(g,a,p),null);}
function base(start){
  const g=newGame();
  for(const slot of [0,1]){act(g,'buy',{kind:'gpu-used',slot});act(g,'mode',{mode:'mine',id:slot+1});}
  advance(g,start);
  act(g,'swap');act(g,'sellCoins');act(g,'mode',{mode:'idle',id:2});act(g,'hall');
  for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act(g,'build',{kind,slot});
  act(g,'mountExisting',{id:1,rack:g.systems[g.room].units[0].id,u:0});
  return g;
}
function operating(g,k){
  const a=g.operations[k];return Math.round(a.income-a.energy-a.overhead-a.inputs-a.penalty);
}
function branches(start){
  const saved=encode(base(start)), lease=decode(saved), ai=decode(saved), miner=decode(saved);
  act(miner,'mode',{mode:'mine',id:1});
  const miningAtStart=operating(miner,'mining');
  act(ai,'train',{key:'text',quality:'standard',ids:[1]});
  const rows=[];
  for(let hour=0;hour<144;hour++){
    if(!lease.contracts.length){
      const o=offers(lease).find(x=>x.key==='gpu');
      dispatch(lease,'contract',{offerId:o.id,terms:{pay:o.budget},ids:[1]});
    }
    const model=ai.models[0];
    if(model.phase==='ready')dispatch(ai,'deploy',{modelId:model.id,ids:[1]});
    advance(lease,1);advance(ai,1);advance(miner,1);
    if([32,72,144].includes(hour+1)){
      const price=market(miner);
      const inventory=(miner.alt*price.altToBtc+miner.btc)*price.btc;
      rows.push({start,horizon:hour+1,mining:Math.round(operating(miner,'mining')-miningAtStart+inventory),
        leased:operating(lease,'rental'),api:operating(ai,'ai')});
    }
  }
  return rows;
}
const comparison=[55,66,79].flatMap(branches);
assert.ok(comparison.some(r=>r.leased>r.api));
assert.ok(comparison.some(r=>r.api>r.leased));
console.table(comparison);
