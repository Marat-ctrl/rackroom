import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,decode,dispatch,dispatchCategories,dispatchStatus,encode,enterpriseOffers,finance,newGame,nextIncident,offers,roomLoad} from '../sim.mjs';
function act(g,action,args={}){
  assert.equal(dispatch(g,action,args),null);
}
function populated({backup=false,beginHour=164}={}){
  const g=newGame();g.cash=8000;g.openingCash=8000;
  act(g,'hall');
  const units=backup?['rack','feed','cool','net','ups']:['rack','feed','cool','net'];
  for(const [slot,kind] of units.entries())act(g,'build',{kind,slot});
  const rack=g.systems[g.room].units[0].id;
  for(let i=0;i<3;i++)act(g,'buy',{kind:'gpu-used',rack,u:i*4});
  act(g,'train',{key:'text',quality:'standard',ids:[1]});
  advance(g,35);
  act(g,'deploy',{modelId:g.models[0].id,ids:[1]});
  g.hour=beginHour;
  const offer=offers(g).find(o=>o.key==='gpu');
  act(g,'contract',{offerId:offer.id,ids:[2]});
  act(g,'train',{key:'text',quality:'standard',ids:[3]});
  return g;
}
function prioritize(g,category){
  act(g,'setDispatchMode',{mode:'manual'});
  act(g,'setDispatchOrder',{order:[category,...dispatchCategories.filter(c=>c!==category)]});
}
const byCategory=(snapshot,c)=>snapshot.assignments.find(w=>w.category===c);
test('network outage allocates the reserved network once; order preserves API or rent',()=>{
  const base=populated(), renting=decode(encode(base)), api=decode(encode(base));
  prioritize(renting,'rental');prioritize(api,'api');
  const start=nextIncident(base).start;
  assert.equal(start,165);
  assert.equal(dispatchStatus(api).forecast[0].allocatedNet,1);
  assert.equal(dispatchStatus(api).forecast[0].workloads.find(w=>w.category==='api').state,'served');
  advance(renting,start-renting.hour+1);advance(api,start-api.hour+1);
  const a=dispatchStatus(renting), b=dispatchStatus(api);
  assert.equal(a.now[0].allocatedNet,1);assert.equal(b.now[0].allocatedNet,1);
  assert.equal(roomLoad(api).reservedNet,2);
  assert.equal(byCategory(a,'rental').state,'served');assert.equal(byCategory(a,'api').reason,'network');
  assert.equal(byCategory(b,'api').state,'served');assert.equal(byCategory(b,'rental').reason,'network');
  assert.equal(byCategory(a,'training').net,0);
  assert.equal(renting.models[1].work,api.models[1].work);
  assert.ok(api.models[1].work>0);
  assert.ok(api.models[0].earned>renting.models[0].earned);
  assert.ok(api.contracts[0].down>renting.contracts[0].down);
  assert.deepEqual(decode(encode(api)),api);
});
test('recovery waits for stable capacity and reports survive ordinary contract settlement',()=>{
  const g=populated();
  prioritize(g,'api');advance(g,3.125);
  assert.equal(byCategory(dispatchStatus(g),'rental').reason,'stabilizing');
  advance(g,.75);
  assert.equal(byCategory(dispatchStatus(g),'rental').state,'served');
  const report=dispatchStatus(g).reports[0];
  assert.ok(report.pausedHours>0&&report.energyKWh>0&&report.cashIn>0);
  advance(g,50);
  const end=dispatchStatus(g).reports.find(r=>r.id===report.id);
  assert.equal(end.settlements.length,1);
  assert.ok(end.settlements[0].penalty>0);
  assert.equal(end.settlements[0].penalty,g.operations.rental.penalty);
  assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
});
test('hard installed limits apply under manual caps and consume only loaded UPS reserve',()=>{
  const g=populated({backup:true,beginHour:248});
  act(g,'setDispatchMode',{mode:'critical'});
  assert.deepEqual(dispatchStatus(g).order,dispatchCategories);
  act(g,'setDispatchCap',{category:'api',percent:0});
  assert.equal(byCategory(dispatchStatus(g),'api').reason,'cap');
  const start=nextIncident(g).start;advance(g,start-g.hour+1);
  const zone=dispatchStatus(g).now[0];
  assert.ok(zone.allocatedSupplyKw<=zone.feed);
  assert.ok(zone.allocatedKw<=zone.cooling);
  assert.ok(zone.allocatedNet<=zone.netAvailable);
  assert.ok(zone.reserve>3&&zone.reserve<4);
  assert.ok(g.last.power<=zone.feed);
});
test('old saves keep unconfigured legacy behavior and invalid dispatch writes are atomic',()=>{
  const g=populated();
  const original=encode(g);
  assert.equal(dispatchStatus(g).mode,'off');
  assert.ok(dispatch(g,'setDispatchOrder',{order:['api','api']}));
  assert.ok(dispatch(g,'setDispatchCap',{category:'mining',percent:101}));
  assert.equal(encode(g),original);
  assert.deepEqual(decode(original),g);
  const forced=decode(original);
  act(forced,'setDispatchMode',{mode:'off'});
  advance(g,3);advance(forced,3);
  assert.deepEqual(forced.rigs,g.rigs);
  assert.deepEqual(forced.models,g.models);
  assert.deepEqual(forced.contracts,g.contracts);
  assert.deepEqual(forced.operations,g.operations);
  assert.equal(forced.cash,g.cash);
});

test('critical preset protects the separately metered enterprise project before an ordinary rental',()=>{
  const base=newGame();base.cash=8300;base.openingCash=8300;
  act(base,'hall');
  for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act(base,'build',{kind,slot});
  act(base,'buy',{kind:'gpu-used',slot:0,u:0});
  act(base,'expand');
  for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act(base,'build',{kind,slot});
  act(base,'room',{room:1});
  base.hour=163;
  const project=enterpriseOffers(base).find(o=>o.key==='backup');
  const rental=offers(base).find(o=>o.key==='gpu');
  act(base,'enterpriseSign',{offerId:project.id,rooms:[1,2]});
  act(base,'contract',{offerId:rental.id,ids:[1]});
  const protectedGame=decode(encode(base)), ordinaryFirst=decode(encode(base));
  act(protectedGame,'setDispatchMode',{mode:'critical'});
  prioritize(ordinaryFirst,'rental');
  advance(protectedGame,2.25);advance(ordinaryFirst,2.25);
  assert.equal(byCategory(dispatchStatus(protectedGame),'project').state,'served');
  assert.equal(byCategory(dispatchStatus(protectedGame),'rental').reason,'network');
  assert.equal(byCategory(dispatchStatus(ordinaryFirst),'project').reason,'network');
  assert.equal(byCategory(dispatchStatus(ordinaryFirst),'rental').state,'served');
  advance(protectedGame,12);advance(ordinaryFirst,12);
  assert.equal(protectedGame.enterprise[0].penalties,0);
  assert.ok(ordinaryFirst.enterprise[0].penalties>0);
  const related=dispatchStatus(ordinaryFirst).reports[0].settlements.find(s=>s.id===project.id);
  assert.equal(related.penalty,ordinaryFirst.enterprise[0].penalties);
  assert.deepEqual(decode(encode(ordinaryFirst)),ordinaryFirst);
});
