import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,decode,dispatch,encode,finance,newGame,previewAirflow,rackAirflow,roomLoad} from '../sim.mjs';
function act(g,action,args={}){
  assert.equal(dispatch(g,action,args),null);
}
function facing(){
  const g=newGame();g.cash=8000;g.openingCash=8000;
  act(g,'hall');
  for(const [kind,slot] of [['rack',0],['rack',4],['feed',1],['cool',2],['net',3]]){
    act(g,'build',{kind,slot});
  }
  const units=g.systems[g.room].units;
  const sink=units.find(u=>u.slot===0), source=units.find(u=>u.slot===4);
  for(const [rack,u] of [[sink.id,0],[source.id,0],[source.id,8],[source.id,16]]){
    act(g,'buy',{kind:'gpu-server',rack,u});
    act(g,'mode',{mode:'mine',id:g.nextId-1});
  }
  return {g,sink,source};
}
const sample=(report,id)=>report.rows.find(row=>row.id===id);
test('a facing exhaust throttles a neighbouring rack; rotating it restores output without changing power capacity',()=>{
  const {g,sink,source}=facing();
  assert.ok(sample(rackAirflow(g),sink.id).recirculation>20);
  assert.strictEqual(rackAirflow(g),rackAirflow(g),'Identical layout inputs should reuse one report');
  const before=roomLoad(g), preview=previewAirflow(g,'rotateUnit',{id:source.id,rotation:2});
  assert.equal(preview.error,null);
  assert.ok(preview.changes.find(row=>row.id===sink.id)?.delta < -15);
  assert.equal(source.rotation,0);
  advance(g,5);
  assert.ok(g.rigs[0].temp>=78);
  const old=g.alt;advance(g,1);const hotRate=g.alt-old;
  act(g,'rotateUnit',{id:source.id,rotation:2});
  advance(g,5);
  assert.ok(g.rigs[0].temp<68);
  const recovered=g.alt; advance(g,1);
  assert.ok(g.alt-recovered>hotRate);
  const after=roomLoad(g);
  assert.ok(Math.abs(after.kw-before.kw)<1e-10);
  assert.equal(after.feed,before.feed);
  assert.equal(after.cool,before.cool);
  assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
});
test('blanking and a physical aisle divider change the intake, debit once, and survive reload',()=>{
  const {g,sink,source}=facing();
  const baseline=sample(rackAirflow(g),sink.id).inlet;
  const before=g.cash;
  act(g,'blankRack',{id:sink.id});
  const blanked=sample(rackAirflow(g),sink.id).inlet;
  assert.ok(blanked<baseline);
  assert.ok(dispatch(g,'blankRack',{id:sink.id}));
  const proposed=previewAirflow(g,'baffleAisle',{a:source.slot,b:sink.slot});
  assert.equal(proposed.error,null);
  assert.ok(sample(proposed.after,sink.id).inlet<=blanked-9);
  act(g,'baffleAisle',{a:source.slot,b:sink.slot});
  assert.ok(dispatch(g,'baffleAisle',{a:sink.slot,b:source.slot}));
  assert.equal(before-g.cash,115);
  assert.deepEqual(decode(encode(g)),g);
});
test('old saves keep their original temperatures until the optional layout simulation is activated',()=>{
  const {g,sink}=facing();
  delete g.systems[g.room].airflow;
  const previous=decode(encode(g));
  assert.equal(rackAirflow(previous).enabled,false);
  assert.equal(sample(rackAirflow(previous),sink.id).inlet,22);
  advance(previous,4);
  assert.ok(previous.rigs[0].temp<62);
  act(previous,'airflowMode',{on:true});
  assert.ok(sample(rackAirflow(previous),sink.id).inlet>40);
});
test('the cooler outlet affects local plume without increasing rated cooling or per-tick electricity',()=>{
  const {g,sink}=facing();
  const cool=g.systems[g.room].units.find(u=>u.kind==='cool');
  act(g,'moveUnit',{id:cool.id,slot:8});
  const off=rackAirflow(g), rating=roomLoad(g).cool;
  const downstream=sample(off,sink.id);
  assert.ok(downstream.fanCoverage>0);
  act(g,'rotateUnit',{id:cool.id,rotation:2});
  const away=sample(rackAirflow(g),sink.id);
  assert.ok(away.fanCoverage<downstream.fanCoverage);
  assert.ok(away.inlet>downstream.inlet);
  assert.equal(roomLoad(g).cool,rating);
});
