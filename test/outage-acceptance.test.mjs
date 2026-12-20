import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,dispatch,finance,liveRoomStatus,newGame,nextIncident,offers} from '../sim.mjs';
function act(game,action,args={}){
  assert.equal(dispatch(game,action,args),null);
}
function hall(kinds){
  const game=newGame();game.cash=4800;game.openingCash=4800;
  act(game,'hall');
  for(const [slot,kind] of kinds.entries())act(game,'build',{kind,slot});
  return game;
}
test('an entirely unpowered hall cannot sign an exclusive lease',()=>{
  const game=hall(['feed','cool','cool','net']);
  act(game,'power',{on:false});
  const offer=offers(game).find(offer=>offer.key==='room');
  const error=dispatch(game,'contract',{offerId:offer.id});
  assert.match(error??'',/питани|включ/i);
  assert.equal(game.contracts.length,0);
  act(game,'power',{on:true});
  act(game,'contract',{offerId:offer.id});
});
test('removing a charged UPS during a blackout reduces stored reserve immediately',()=>{
  const game=hall(['rack','feed','cool','net','ups','ups']);
  const sys=game.systems[game.room];
  act(game,'buy',{kind:'gpu-used',rack:sys.units[0].id,u:0});
  act(game,'mode',{mode:'mine',id:1});
  game.hour=246;
  const event=nextIncident(game);
  assert.deepEqual([event.type,event.length],['grid',5]);
  advance(game,event.start-game.hour+.25);
  assert.ok(sys.backups[0]>4);
  const old=game.cash;
  act(game,'sellUnit',{id:sys.units.find(u=>u.kind==='ups').id,proceed:true});
  assert.equal(game.cash-old,72);
  assert.ok(sys.backups[0]<=4,'Removed UPS still powers room through its former reserve');
  assert.equal(liveRoomStatus(game)[0].online,true);
  advance(game,4.125);
  assert.equal(liveRoomStatus(game)[0].online,false);
  advance(game,1);
  assert.equal(liveRoomStatus(game)[0].online,true);
  assert.ok(Math.abs(finance(game).cashDrift)<1e-8);
  assert.ok(game.ledger.some(row=>row.label==='Продан модуль: ИБП'&&row.sum===72));
});

test('cooling maintenance trips overloaded ASICs and they resume after repair',()=>{
  const game=hall(['rack','feed','cool','net']);
  const rack=game.systems[game.room].units[0].id;
  for(let i=0;i<3;i++){
    act(game,'buy',{kind:'asic',rack,u:i*4});
    act(game,'mode',{mode:'mine',id:i+1});
  }
  game.hour=110;
  const event=nextIncident(game);
  assert.deepEqual([event.type,event.length],['cool',2]);
  advance(game,event.start-game.hour+1.50);
  assert.equal(liveRoomStatus(game)[0].online,true);
  assert.ok(game.rigs.every(r=>r.tripped),'Cooling incident did not trip ASIC fleet');
  const stalled=game.btc;
  advance(game,.25);
  assert.equal(game.btc,stalled);
  advance(game,6);
  assert.ok(game.rigs.every(r=>!r.tripped));
  assert.ok(game.btc>stalled);
  assert.ok(Math.abs(finance(game).cashDrift)<1e-8);
});

test('limited network halts rental and API but permits local training',()=>{
  const game=hall(['rack','feed','cool','net']);
  const rack=game.systems[game.room].units[0].id;
  for(let i=0;i<3;i++)act(game,'buy',{kind:'gpu-used',rack,u:i*4});
  act(game,'train',{key:'text',quality:'standard',ids:[1]});
  advance(game,35);
  act(game,'deploy',{modelId:game.models[0].id,ids:[1]});
  game.hour=164;
  const event=nextIncident(game);
  assert.deepEqual([event.type,event.length],['net',2]);
  const gpu=offers(game).find(offer=>offer.key==='gpu');
  act(game,'contract',{offerId:gpu.id,ids:[2]});
  act(game,'train',{key:'text',quality:'standard',ids:[3]});
  advance(game,event.start-game.hour+.25);
  assert.equal(liveRoomStatus(game)[0].network,false);
  const served=game.models[0].requests, work=game.models[1].work, downtime=game.contracts[0].down;
  advance(game,1);
  assert.equal(game.models[0].requests,served);
  assert.ok(game.models[1].work>work);
  assert.equal(game.contracts[0].down,downtime+1);
  advance(game,2);
  assert.equal(liveRoomStatus(game)[0].network,true);
  assert.ok(game.models[0].requests>served);
  assert.ok(Math.abs(finance(game).cashDrift)<1e-8);
});
