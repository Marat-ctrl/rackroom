import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,decode,dispatch,encode,enterpriseOffers,finance,newGame,offers,previewEnterprise,roomLoad,rigs} from '../sim.mjs';
import {rackFreeUnits} from '../infra.mjs';

function buildBoth({video=false,secondaryBuilt=true}={}){
  const g=newGame();g.cash=8000;g.openingCash=g.cash;
  const act=(type,args={})=>assert.equal(dispatch(g,type,args),null,type);
  const a=1,b=2;
  for(const [index,room] of [a,b].entries()){
    act(index?'expand':'hall',{layout:index?'large':'standard'});
    if(index&&!secondaryBuilt)continue;
    for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot});
    if(video&&index)act('buy',{kind:'gpu-efficient',slot:0,u:0});
  }
  return {g,act,a,b,rack:room=>g.systems[room].units.find(u=>u.kind==='rack').id};
}
const find=(g,key)=>enterpriseOffers(g).find(o=>o.key===key);
const persisted=g=>assert.deepEqual(decode(encode(g)),g);

test('pilot reserves exact U/kW and one offer cannot start twice or use the same hall twice',()=>{
  const {g,act,a,b,rack}=buildBoth();
  const offer=find(g,'backup');const args={offerId:offer.id,rooms:[a,b]};
  assert.ok(previewEnterprise(g,{...args,rooms:[a,a]}).error);
  assert.equal(previewEnterprise(g,args).error,null);act('enterpriseSign',args);
  assert.ok(dispatch(g,'enterpriseSign',args));
  assert.equal(rackFreeUnits(g,rack(a),a,rigs),16);
  assert.equal(roomLoad(g,a).reservedKw,.8);assert.equal(roomLoad(g,b).reservedKw,0);
  assert.equal(g.contracts[0].enterpriseId,offer.id);
  act('room',{room:a});
  assert.ok(dispatch(g,'endContract',{offerId:g.contracts[0].id,proceed:true}));
  assert.ok(dispatch(g,'renewContract',{offerId:g.contracts[0].id,on:true}));
  assert.ok(dispatch(g,'buy',{kind:'gpu-used',rack:rack(a),u:0}));
  persisted(g);
});

test('failed production admission cannot take a second hold or move funds',()=>{
  const {g,act,a,b}=buildBoth({secondaryBuilt:false});
  const offer=find(g,'backup');const args={offerId:offer.id,rooms:[a,b]};
  const p=previewEnterprise(g,args);assert.equal(p.error,null);assert.ok(p.secondaryError);
  act('enterpriseSign',args);advance(g,offer.pilot.hours);
  assert.equal(g.enterprise[0].phase,'awaiting');persisted(g);
  const before=encode(g);
  assert.ok(dispatch(g,'enterpriseLaunch',{enterpriseId:offer.id}));
  assert.equal(encode(g),before);
});

test('production holds both rooms, settles each milestone once and then releases all sites',()=>{
  const {g,act,a,b,rack}=buildBoth();
  const offer=find(g,'backup');act('enterpriseSign',{offerId:offer.id,rooms:[a,b]});
  advance(g,offer.pilot.hours);assert.equal(g.enterprise[0].earned,offer.pilot.pay);
  act('enterpriseLaunch',{enterpriseId:offer.id});
  for(const room of [a,b]){
    assert.equal(rackFreeUnits(g,rack(room),room,rigs),16);
    assert.equal(roomLoad(g,room).reservedKw,.8);
  }
  persisted(g);advance(g,offer.production.hours+.75);
  const program=g.enterprise[0];
  assert.equal(program.phase,'complete');assert.equal(program.earned,offer.pilot.pay+offer.production.pay);
  assert.equal(program.penalties,0);assert.equal(g.contracts.length,0);
  advance(g,1);assert.equal(program.earned,offer.pilot.pay+offer.production.pay);
  assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
  for(const room of [a,b])assert.equal(rackFreeUnits(g,rack(room),room,rigs),24);
});

test('SLA counts a shared outage once and only pays the tranche it reached',()=>{
  const {g,act,a,b}=buildBoth();const offer=find(g,'backup');
  act('enterpriseSign',{offerId:offer.id,rooms:[a,b]});advance(g,offer.pilot.hours);
  act('enterpriseLaunch',{enterpriseId:offer.id});
  for(const room of [a,b]){act('room',{room});act('power',{on:false});}
  advance(g,2);assert.equal(g.enterprise[0].down,2);
  advance(g,offer.production.hours-2);
  assert.equal(g.enterprise[0].phase,'failed');assert.ok(g.enterprise[0].penalties>0);
  assert.equal(g.contracts.length,0);assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
});

test('missed launch window drops the first hold and does not pay production',()=>{
  const {g,act,a,b}=buildBoth();const offer=find(g,'backup');
  act('enterpriseSign',{offerId:offer.id,rooms:[a,b]});advance(g,offer.pilot.hours+offer.production.window+.25);
  assert.equal(g.enterprise[0].phase,'failed');assert.equal(g.enterprise[0].earned,offer.pilot.pay);
  assert.equal(g.contracts.length,0);assert.ok(g.enterprise[0].penalties>0);persisted(g);
});

test('GPU program conflicts with current GPU rental, then blocks that GPU until cancellation',()=>{
  const {g,act,a,b}=buildBoth({video:true});const offer=find(g,'media');
  const gpu=g.rigs[0];act('enterpriseSign',{offerId:offer.id,rooms:[a,b]});
  act('room',{room:b});const rental=offers(g).find(x=>x.key==='gpu');
  act('contract',{offerId:rental.id,ids:[gpu.id]});advance(g,offer.pilot.hours);
  assert.ok(dispatch(g,'enterpriseLaunch',{enterpriseId:offer.id,ids:[gpu.id]}));
  act('endContract',{offerId:rental.id,proceed:true});
  act('enterpriseLaunch',{enterpriseId:offer.id,ids:[gpu.id]});
  assert.equal(gpu.mode,'rent');assert.equal(roomLoad(g,b).reservedKw,0);
  assert.ok(dispatch(g,'train',{key:'text',quality:'standard',ids:[gpu.id]}));
  assert.ok(dispatch(g,'enterpriseCancel',{enterpriseId:offer.id}));
  act('enterpriseCancel',{enterpriseId:offer.id,proceed:true});
  assert.equal(gpu.mode,'idle');assert.equal(g.contracts.length,0);persisted(g);
});

test('an active enterprise cannot be loaded with a missing or forged leg',()=>{
  const {g,act,a,b}=buildBoth();const offer=find(g,'backup');
  act('enterpriseSign',{offerId:offer.id,rooms:[a,b]});
  const missing=JSON.parse(encode(g));missing.game.contracts=[];
  assert.throws(()=>decode(JSON.stringify(missing)));
  const forged=JSON.parse(encode(g));forged.game.contracts[0].offer.kw=0;
  assert.throws(()=>decode(JSON.stringify(forged)));
});

test('both stages require four hours of UPS and customer racks cannot be rerouted',()=>{
  const {g,act,a,b,rack}=buildBoth();
  const offer=find(g,'backup');const selection={offerId:offer.id,rooms:[a,b]};
  act('room',{room:a});
  const ups=g.systems[a].units.find(u=>u.kind==='ups').id;
  act('sellUnit',{id:ups,proceed:true});
  assert.match(previewEnterprise(g,selection).error,/ИБП/);
  assert.ok(dispatch(g,'enterpriseSign',selection));
  act('build',{kind:'ups',slot:4});act('enterpriseSign',selection);
  assert.ok(dispatch(g,'routeUnit',{id:rack(a),zone:1,proceed:true}));
  const colocation=offers(g).find(o=>o.key==='colo');
  act('contract',{offerId:colocation.id,terms:{quantity:2}});
  assert.equal(rackFreeUnits(g,rack(a),a,rigs),0);
  assert.ok(Math.abs(roomLoad(g,a).reservedKw-2.4)<1e-8);
  const whole=offers(g).find(o=>o.key==='room');
  assert.ok(dispatch(g,'contract',{offerId:whole.id}));
  act('room',{room:b});
  act('sellUnit',{id:g.systems[b].units.find(u=>u.kind==='ups').id,proceed:true});
  advance(g,offer.pilot.hours);
  assert.match(previewEnterprise(g,{enterpriseId:offer.id}).error,/ИБП/);
  assert.ok(dispatch(g,'enterpriseLaunch',{enterpriseId:offer.id}));
  assert.equal(roomLoad(g,b).reservedKw,0);
});

test('enterprise load participates in the same no-overselling budget as ordinary rentals',()=>{
  const {g,act,a,b}=buildBoth();const offer=find(g,'backup');
  act('room',{room:a});act('build',{kind:'rack',slot:5});act('build',{kind:'net',slot:7});
  const rack=g.systems[a].units.find(u=>u.slot===5).id;
  act('buy',{kind:'gpu-used',rack,u:0});act('buy',{kind:'gpu-used',rack,u:4});
  act('enterpriseSign',{offerId:offer.id,rooms:[a,b]});
  const board=offers(g), colo=board.find(o=>o.key==='colo'), gpu=board.find(o=>o.key==='gpu');
  act('contract',{offerId:colo.id,terms:{quantity:3}});
  const before=encode(g);
  assert.match(dispatch(g,'contract',{offerId:gpu.id,terms:{quantity:2},ids:g.rigs.map(r=>r.id)}),/охлаждения/);
  assert.equal(encode(g),before);
  act('build',{kind:'cool',slot:6});
  act('contract',{offerId:gpu.id,terms:{quantity:2},ids:g.rigs.map(r=>r.id)});
  assert.equal(g.rigs.every(r=>r.mode==='rent'),true);
  persisted(g);
});
