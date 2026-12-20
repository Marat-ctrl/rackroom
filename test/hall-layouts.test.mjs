import test from 'node:test';
import assert from 'node:assert/strict';
import {adjacentHallSlots,decode,dispatch,encode,hallLayout,hallLayoutPrice,hallLayouts,newGame,offers,previewAirflow,previewInfrastructure,rackAirflow,roomLoad,slotCount} from '../sim.mjs';
function act(g,action,args={}){
  assert.equal(dispatch(g,action,args),null);
}
function rich(){
  const g=newGame();g.cash=8000;g.openingCash=8000;return g;
}
test('all six plans provide safe clearances and standard preserves legacy geometry',()=>{
  const counts={compact:8,standard:12,long:12,large:16,retrofit:9,edge:6};
  assert.deepEqual(Object.keys(hallLayouts),Object.keys(counts));
  for(const [id,layout] of Object.entries(hallLayouts)){
    assert.equal(layout.id,id);assert.equal(layout.slots.length,counts[id]);
    for(const [i,[x,z]] of layout.slots.entries()){
      assert.ok(Math.abs(x)<layout.width/2-1.1);
      assert.ok(Math.abs(z)<layout.depth/2-1.1);
      for(const [ox,oz] of layout.slots.slice(i+1))assert.ok(Math.hypot(x-ox,z-oz)>=2.1);
    }
  }
  assert.deepEqual(hallLayouts.standard.slots,Array.from({length:12},(_,i)=>[(i%4-1.5)*2.45,Math.floor(i/4)*2.55-3]));
});
test('new plans charge their quoted prices and validate placements and save markers',()=>{
  const g=rich();
  assert.ok(dispatch(g,'hall',{layout:'invalid'}));
  assert.equal(g.cash,8000);
  act(g,'hall',{layout:'compact'});
  assert.equal(hallLayout(g).id,'compact');
  assert.equal(slotCount(g),8);
  assert.equal(g.cash,8000-hallLayoutPrice('compact'));
  assert.ok(dispatch(g,'build',{kind:'rack',slot:8}));
  assert.ok(previewInfrastructure(g,'build',{kind:'rack',slot:8}).error);
  act(g,'build',{kind:'rack',slot:7});
  const compact=g.room;
  act(g,'expand',{layout:'large'});
  assert.equal(hallLayout(g).id,'large');assert.equal(slotCount(g),16);
  assert.equal(g.cash,8000-hallLayoutPrice('compact')-90-hallLayoutPrice('large',true));
  act(g,'build',{kind:'rack',slot:15});
  assert.ok(dispatch(g,'build',{kind:'rack',slot:16}));
  assert.equal(slotCount(g,compact),8);
  assert.deepEqual(decode(encode(g)),g);
  const tampered=JSON.parse(encode(g));tampered.game.systems[g.room].layout='compact';
  assert.throws(()=>decode(JSON.stringify(tampered)));
});
test('exclusive reservations cover every floor tile of a large hall',()=>{
  const g=rich();
  act(g,'hall',{layout:'large'});
  for(const [slot,kind] of [[11,'feed'],[12,'cool'],[13,'cool'],[14,'net']])act(g,'build',{kind,slot});
  const offer=offers(g).find(o=>o.key==='room');
  act(g,'contract',{offerId:offer.id});
  assert.deepEqual(roomLoad(g).held,Array.from({length:16},(_,i)=>i));
  assert.ok(dispatch(g,'build',{kind:'rack',slot:15}));
});
test('airflow and baffles use each layout geometry, not standard row wrapping',()=>{
  assert.equal(adjacentHallSlots('long',0,3),true);
  assert.equal(adjacentHallSlots('long',2,3),false);
  assert.equal(adjacentHallSlots('standard',0,3),false);
  const setup=key=>{
    const g=rich();
    act(g,'hall',{layout:key});
    for(const [slot,kind] of [[0,'rack'],[3,'rack'],[1,'feed'],[2,'cool'],[6,'net']])act(g,'build',{kind,slot});
    const racks=g.systems[g.room].units.filter(u=>u.kind==='rack');
    for(const [rack,u] of [[racks[0].id,0],[racks[1].id,0],[racks[1].id,8]]){
      act(g,'buy',{kind:'gpu-server',rack,u});
      act(g,'mode',{mode:'mine',id:g.nextId-1});
    }
    return g;
  };
  const long=setup('long'), baseline=setup('standard');
  const hot=rackAirflow(long).rows[0].inlet;
  assert.ok(hot>rackAirflow(baseline).rows[0].inlet+12);
  assert.ok(previewAirflow(baseline,'baffleAisle',{a:0,b:3}).error);
  const separated=previewAirflow(long,'baffleAisle',{a:0,b:3});
  assert.equal(separated.error,null);
  assert.ok(separated.after.rows[0].inlet<hot-8);
  act(long,'baffleAisle',{a:0,b:3});
  assert.deepEqual(decode(encode(long)),long);
});
test('unmarked saved halls retain old dimensions and standard pricing',()=>{
  const g=rich();act(g,'hall');
  delete g.systems[g.room].layout;
  const old=decode(encode(g));
  assert.equal(hallLayout(old).id,'standard');
  assert.deepEqual(old,g);
  assert.equal(hallLayoutPrice('standard'),520);
  assert.equal(hallLayoutPrice('standard',true),980);
});
