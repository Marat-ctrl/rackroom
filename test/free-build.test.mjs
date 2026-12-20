import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,dispatch,encode,decode,advance,offers,finance} from '../sim.mjs';
import {placementFor} from '../free-placement.mjs';
const seed=()=>{const g=newGame({start:'bedroom'});g.cash=g.openingCash=6500;return g;};
const close=(a,b)=>Math.abs(a-b)<1e-8;

test('free desktop placement spends once, snaps or retains floats, and survives save and collision refusal',()=>{
  let g=seed(),initial=g.cash;
  const place={type:'rig',kind:'gpu-used',x:.36,z:-.82,support:'desk',yaw:0};
  assert.equal(dispatch(g,'freeBuy',place),null);
  assert.match(dispatch(g,'freeBuy',place),/пересекаются/);
  assert.equal(g.rigs.length,1);
  assert.equal(g.cash,initial-170);
  g=decode(encode(g));
  assert.deepEqual(g.rigs[0].placement,{x:.36,z:-.82,y:.73,yaw:0,surface:'desk'});
  assert.ok(close(finance(g).cashDrift,0));
  const before=g.rigs[0].placement;
  assert.equal(dispatch(g,'freeMove',{type:'rig',id:1,x:1.75,z:1.55,yaw:.35,support:'floor'}),null);
  assert.ok(close(g.rigs[0].placement.yaw,.35));
  assert.equal(dispatch(g,'freeUndo'),null);
  assert.deepEqual(g.rigs[0].placement,before);
  assert.match(dispatch(g,'freeUndo'),/переноса/);
  assert.equal(g.cash,initial-170);
});
test('legacy bedroom position restored by undo without changing stable rig id, or touching the old save',()=>{
  let g=seed();
  assert.equal(dispatch(g,'buy',{kind:'gpu-used',slot:0}),null);
  const old=encode(g);
  g=decode(old);
  const start=placementFor(g,g.rigs[0]);
  assert.equal(dispatch(g,'freeMove',{type:'rig',id:1,x:1.75,z:1.55,support:'floor',yaw:0}),null);
  assert.notDeepEqual(placementFor(g,g.rigs[0]),start);
  assert.equal(dispatch(g,'freeUndo'),null);
  assert.equal(Object.hasOwn(g.rigs[0],'placement'),false);
  assert.deepEqual(placementFor(g,g.rigs[0]),start);
  assert.equal(decode(old).rigs[0].slot,0);
});
test('free hall module blocks moving a contracted rack and a separate floor PC needs power before starting',()=>{
  let g=newGame();g.cash=g.openingCash=8500;
  const use=(type,args)=>assert.equal(dispatch(g,type,args),null,type);
  use('buy',{kind:'gpu-used',slot:0});use('mode',{id:1,mode:'mine'});advance(g,1);use('swap');use('sellCoins');
  use('hall');
  use('freeBuy',{type:'rig',kind:'gpu-used',x:3,z:2.5,yaw:0,support:'floor'});
  assert.match(dispatch(g,'mode',{mode:'mine',id:2}),/питан|Подключ/);
  use('freeBuy',{type:'unit',kind:'rack',x:-3.5,z:1.25,yaw:0,support:'floor'});
  const rack=g.systems[g.room].units[0];
  const before=rack.placement;
  use('freeMove',{type:'unit',id:rack.id,x:-3.5,z:.5,yaw:Math.PI/4,support:'floor'});
  assert.ok(close(rack.placement.yaw,Math.PI/4));
  use('freeUndo');
  assert.deepEqual(rack.placement,before);
  for(const [slot,kind] of ['feed','cool','net','ups'].entries())use('build',{kind,slot:slot+1});
  use('mode',{mode:'mine',id:2});
  use('buy',{kind:'gpu-server',rack:rack.id,u:0});
  const offer=offers(g).find(row=>row.key==='gpu');
  use('contract',{offerId:offer.id,ids:[3]});
  assert.match(dispatch(g,'freeMove',{type:'unit',id:rack.id,x:-3.5,z:.5,yaw:0,support:'floor'}),/действующим/);
  g=decode(encode(g));
  assert.equal(g.contracts[0].ids[0],3);
  assert.equal(g.rigs.find(r=>r.id===3).rack,rack.id);
  assert.equal(g.rigs.find(r=>r.id===2).placement.surface,'floor');
});

test('legacy fast-buy cannot overlap a new free-positioned desktop',()=>{
  const g=seed();
  assert.equal(dispatch(g,'freeBuy',{type:'rig',kind:'gpu-used',x:.36,z:-.82,support:'desk'}),null);
  const former=g.cash;
  assert.match(dispatch(g,'buy',{kind:'gpu-used',slot:0}),/пересекаются/);
  assert.equal(g.rigs.length,1);
  assert.equal(g.cash,former);
  assert.equal(decode(encode(g)).rigs.length,1);
});

for(const site of ['bedroom','garage','hall']){
  test('floor mining, relocation and save round trip in '+site,()=>{
    let g=newGame({start:site==='bedroom'?site:'garage'});
    g.cash=g.openingCash=16000;
    const use=(action,args)=>assert.equal(dispatch(g,action,args),null,action);
    if(site==='hall'){
      use('hall');
      for(const [i,kind] of ['feed','cool','net','ups'].entries())use('build',{kind,slot:i+1});
    }
    if(site==='bedroom'){
      assert.match(dispatch(g,'freeBuy',{type:'rig',kind:'asic',x:.36,z:-.82,support:'desk'}),/поверхности/);
      use('homePower');
    }
    const point={x:1.75,z:1.55,support:'floor',yaw:.35};
    for(const kind of ['gpu-server','gpu-inference']){
      const copy=decode(encode(g));
      assert.equal(dispatch(copy,'freeBuy',{type:'rig',kind,...point}),null);
      assert.equal(decode(encode(copy)).rigs[0].kind,kind);
    }
    use('freeBuy',{type:'rig',kind:'asic',...point});
    use('mode',{id:1,mode:'mine'});
    advance(g,.25);
    use('freeMove',{type:'rig',id:1,...point,yaw:0});
    g=decode(encode(g));
    use('freeUndo');
    assert.ok(close(g.rigs[0].placement.yaw,.35));
    assert.equal(g.rigs[0].mode,'mine');
    assert.ok(close(finance(g).cashDrift,0));
  });
}

test('a rotated desk carries its computer, allows undo after reloading and blocks invalid moves',()=>{
  let g=seed();
  assert.equal(dispatch(g,'freeBuy',{type:'rig',kind:'gpu-used',x:.36,z:-.82,support:'desk'}),null);
  const cash=g.cash;
  assert.equal(dispatch(g,'furnitureMove',{kind:'desk',x:1.75,z:-.25,yaw:Math.PI/2}),null);
  g=decode(encode(g));
  assert.ok(close(g.rigs[0].placement.z,-.61));
  assert.ok(close(g.rigs[0].placement.x,1.73));
  assert.ok(dispatch(g,'furnitureMove',{kind:'bed',x:1.75,z:-.25,yaw:0}));
  assert.equal(dispatch(g,'freeUndo'),null);
  assert.ok(close(g.rigs[0].placement.x,.36));
  assert.equal(g.cash,cash);
  assert.equal(dispatch(g,'furnitureMove',{kind:'rug',x:0,z:-.5}),null);
  g.systems[0].furniture.rug.x=10;
  assert.throws(()=>decode(encode(g)));
});
test('a garage shelf can occupy a pad and prevent a later fixed purchase',()=>{
  const g=newGame({start:'garage'});
  assert.equal(dispatch(g,'furnitureMove',{kind:'shelf',x:-3.1,z:-1.7,yaw:0}),null);
  assert.ok(dispatch(g,'buy',{kind:'gpu-used',slot:0}));
  assert.equal(dispatch(g,'freeUndo'),null);
  assert.equal(dispatch(g,'buy',{kind:'gpu-used',slot:0}),null);
});
