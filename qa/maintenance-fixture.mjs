import assert from 'node:assert/strict';
import {advance, dispatch, newGame, offers} from '../sim.mjs';

export function maintenanceFixture(){
  const g=newGame();
  g.cash=g.openingCash=7000;
  const act=(name,args={})=>assert.equal(dispatch(g,name,args),null);
  act('hall');
  for(const [slot,kind] of ['rack','feed','cool','net','ups','rack','cool'].entries())act('build',{kind,slot});
  const [rack,reserve]=g.systems[1].units.filter(u=>u.kind==='rack');
  for(const [target,u] of [[rack,0],[reserve,0],[rack,8],[reserve,8]])act('buy',{kind:'gpu-server',rack:target.id,u});
  act('train',{key:'text',quality:'standard',ids:[1]});
  advance(g,10);
  act('deploy',{modelId:g.models[0].id,ids:[1]});
  const offer=offers(g).find(o=>o.key==='gpu'&&o.gpus===1);
  if(offer)act('contract',{offerId:offer.id,ids:[3]});
  return g;
}
