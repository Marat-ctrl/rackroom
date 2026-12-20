import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,decode,dispatch,dispatchCategories,dispatchStatus,encode,finance,newGame,offers,roomLoad} from '../sim.mjs';
import {applyOldHallSchedule,configureOldHallPower,createOldHallScenario,scheduleOldHall,observeOldHall,oldHallRestriction,oldHallSaveKey,oldHallStatus,validateOldHall} from '../old-hall.mjs';

const fixture=()=>createOldHallScenario({newGame,dispatch,offers,configurePower:configureOldHallPower});
function act(g,action,args={}){
  assert.equal(oldHallRestriction(g,action,args),null,action+' restriction');
  assert.equal(dispatch(g,action,args),null,action);
}
function play(g,hours){
  for(let left=hours;left>1e-8&&oldHallStatus(g).status==='active';left-=.25){
    const step=Math.min(left,.25);applyOldHallSchedule(g,g.hour+step);advance(g,step);
    observeOldHall(g,step);
  }
  return oldHallStatus(g);
}
const hooks=Object.freeze({newGame,dispatch,offers,configurePower:configureOldHallPower});
test('isolated fixture starts with a weak branch, existing equipment and a real active SLA',()=>{
  const g=fixture(), normal=newGame();
  assert.equal(oldHallSaveKey,'rackroom.scenario.old-hall.1');
  assert.equal(normal.scenario,undefined);assert.equal(g.rigs.length,3);assert.equal(g.contracts.length,1);
  assert.equal(g.rigs.filter(r=>r.mode==='rent').length,1);assert.equal(roomLoad(g,g.room).zones[0].feed,3.10);
  assert.equal(dispatchStatus(g).electrical.capacityKw,4.15);
  assert.equal(g.cash,280);assert.equal(finance(g).cashDrift,0);
  assert.equal(validateOldHall(g),true);assert.deepEqual(decode(encode(g)),g);
  assert.ok(oldHallRestriction(g,'buy',{kind:'gpu-used'}));
  assert.ok(oldHallRestriction(g,'build',{kind:'feed'}));
  assert.ok(oldHallRestriction(g,'endContract',{proceed:true}));
  assert.equal(oldHallRestriction(g,'build',{kind:'cool'}),null);
  assert.equal(oldHallRestriction(normal,'buy'),null);
});
test('inherited priority without a repair produces a real SLA failure',()=>{
  const g=fixture(), result=play(g,40);
  assert.equal(result.status,'failed');assert.equal(result.reason,'sla');assert.ok(result.penalty>0);
  assert.ok(result.downtime>result.allowedDowntime);
});
test('moving mining loads to the B circuits produces a clean paid settlement',()=>{
  const g=fixture(), before=g.rigs.length;
  for(const id of g.scenario.minerRacks){
    act(g,'routeUnit',{id,zone:1,proceed:true});
    act(g,'assignPowerRack',{id,circuits:['B']});
  }
  assert.equal(roomLoad(g,g.room).zones[1].kw,2.3);
  assert.equal(dispatchStatus(g).mode,'manual');
  const power=dispatchStatus(g).electrical;
  assert.equal(power.assignments.filter(job=>job.reason===null).length,3);
  const result=play(g,40);
  assert.equal(result.status,'won');assert.equal(result.penalty,0);assert.ok(result.paid>0);
  assert.equal(g.rigs.length,before);assert.ok(Math.abs(finance(g).cashDrift)<1e-7);
});
test('scheduling priority and airflow succeed without transferring the mining racks',()=>{
  const g=fixture();
  act(g,'setDispatchOrder',{order:['rental',...dispatchCategories.filter(key=>key!=='rental')]});
  act(g,'setDispatchCap',{category:'mining',percent:65});
  act(g,'airflowMode',{on:true});
  act(g,'rotateUnit',{id:g.scenario.minerRacks[0],rotation:2,proceed:true});
  assert.equal(scheduleOldHall(g,{enabled:true}),null);
  play(g,3);
  assert.equal(oldHallStatus(g).schedule.phase,'running');
  assert.equal(g.systems[g.room].dispatchControl.caps.mining,0);
  assert.ok(oldHallRestriction(g,'setDispatchCap',{category:'mining',percent:100}));
  assert.deepEqual(decode(encode(g)),g);
  play(g,3);
  assert.equal(oldHallStatus(g).schedule.phase,'complete');
  assert.equal(g.systems[g.room].dispatchControl.caps.mining,65);
  assert.ok(oldHallStatus(g).reportRefs.some(row=>row.type==='cool'&&row.energyCost>0));
  const result=play(g,40);
  assert.equal(result.status,'won');assert.equal(result.penalty,0);
  for(const rack of g.systems[g.room].units.filter(u=>g.scenario.minerRacks.includes(u.id))){
    assert.equal(rack.zone,0);assert.deepEqual(g.systems[g.room].electricalPower.racks[rack.id],['A']);
  }
  assert.ok(result.protectedHours>20);assert.ok(Math.abs(finance(g).cashDrift)<1e-7);
});
test('success or failure freezes the scenario outcome rather than paying twice',()=>{
  const g=createOldHallScenario(hooks);play(g,40);
  const old=oldHallStatus(g);advance(g,2);observeOldHall(g,2);
  assert.deepEqual(oldHallStatus(g),old);
  assert.ok(oldHallRestriction(g,'mode',{mode:'idle'}));
});

test('cancelling an active maintenance window restores the previous mining cap immediately',()=>{
  const g=fixture();
  act(g,'setDispatchCap',{category:'mining',percent:43});
  assert.equal(scheduleOldHall(g,{enabled:true}),null);play(g,3);
  assert.equal(g.systems[g.room].dispatchControl.caps.mining,0);
  assert.equal(scheduleOldHall(g,{enabled:false}),null);
  assert.equal(g.systems[g.room].dispatchControl.caps.mining,43);
  assert.equal(oldHallStatus(g).schedule.phase,'cancelled');
  assert.equal(scheduleOldHall(g,{enabled:false})===null,false);
});
