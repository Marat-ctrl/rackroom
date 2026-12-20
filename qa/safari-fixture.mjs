import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {decode,encode,newGame,dispatch,advance,offers,finance} from '../sim.mjs';
function act(g,a,p={}){assert.equal(dispatch(g,a,p),null);}
const g=newGame();g.cash=24000;g.openingCash=24000;
act(g,'buy',{kind:'gpu-used',slot:0});act(g,'mode',{mode:'mine',id:1});
for(let i=0;i<3;i++){
  act(g,i?'expand':'hall');
  for(const [slot,kind] of ['rack','feed','cool','net','ups','rack','cool','rack'].entries())act(g,'build',{kind,slot,rotation:slot>=5?2:0});
  const racks=g.systems[g.room].units.filter(u=>u.kind==='rack');
  for(const rack of racks){
    act(g,'buy',{kind:'gpu-used',rack:rack.id,u:0});
    act(g,'buy',{kind:'gpu-efficient',rack:rack.id,u:4});
    act(g,'buy',{kind:'gpu-server',rack:rack.id,u:8});
  }
  const hw=g.rigs.filter(r=>r.room===g.room);
  if(i===2){
    act(g,'train',{key:'text',quality:'standard',ids:[hw[0].id]});
    advance(g,36);
    act(g,'deploy',{modelId:g.models[0].id,ids:[hw[0].id]});
    act(g,'train',{key:'vision',quality:'clean',ids:[hw[1].id]});
  }
  if(i===2){
    const proposal=offers(g).find(o=>o.key==='gpu');
    act(g,'contract',{offerId:proposal.id,ids:[hw[2].id]});
  }
  for(const gear of hw.slice(4,7))act(g,'mode',{mode:'mine',id:gear.id});
}
assert.equal(g.rigs.length,28);
assert.equal(g.rooms,4);
await writeFile(process.argv[2]??'/tmp/Rackroom-Safari-28.json',encode(g));
