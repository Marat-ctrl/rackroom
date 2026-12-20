import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,decode,dispatch,encode,enterpriseOffers,finance,newGame,nextIncident,offers} from '../sim.mjs';
import {challengePanel} from '../challenges-ui.mjs';
import {challengeStatus,challengeSaveKey,challengeBestKey,createChallenge,betterChallengeRecord,validateChallenge} from '../challenges.mjs';

const hooks={newGame,dispatch,advance,enterpriseOffers,offers};
const create=id=>createChallenge(id,hooks);
function act(g,action,args={}){
  assert.equal(dispatch(g,action,args),null,action);
}

test('challenge saves are isolated and an active attempt round-trips with its fixed heat schedule',()=>{
  const hot=create('heat-week'), move=create('live-move');
  assert.equal(newGame().challenge,undefined);
  assert.notEqual(challengeSaveKey('heat-week'),challengeSaveKey('live-move'));
  assert.notEqual(challengeSaveKey('heat-week'),challengeBestKey('heat-week'));
  assert.equal(validateChallenge(hot),true);
  assert.equal(validateChallenge(move),true);
  assert.equal(nextIncident(hot).start,hot.challenge.startedAt+24);
  advance(hot,8);
  assert.deepEqual(decode(encode(hot)),hot);
});

test('doing nothing in the hot hall loses the live API to actual workload allocation',()=>{
  const g=create('heat-week');advance(g,80);
  const result=challengeStatus(g);
  assert.equal(result.status,'failed');
  assert.equal(result.reason,'service-down');
  assert.equal(result.lastIssue,'cooling');
  assert.ok(result.downtime>result.allowedDowntime);
});

test('cooling headroom keeps the full hot-week workload running',()=>{
  const g=create('heat-week');
  act(g,'build',{kind:'cool',slot:6,zone:0});
  act(g,'build',{kind:'cool',slot:7,zone:0});
  advance(g,169);
  const result=challengeStatus(g);
  assert.equal(result.status,'won');
  assert.equal(result.downtime,0);
  assert.ok(result.minerHours>result.targetMinerHours);
  assert.ok(result.requests>0);
  assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
  assert.deepEqual(decode(encode(g)),g);
});

test('API-first dispatch can win heat week without buying equipment',()=>{
  const g=create('heat-week'), count=g.systems[1].units.length;
  act(g,'setDispatchMode',{mode:'critical'});
  advance(g,169);
  const result=challengeStatus(g);
  assert.equal(result.status,'won');
  assert.equal(result.downtime,0);
  assert.equal(g.systems[1].units.length,count);
  assert.ok(result.minerHours>=result.targetMinerHours);
  const record=betterChallengeRecord(g,null);
  assert.equal(record.id,'heat-week');
  assert.deepEqual(betterChallengeRecord(g,record),record);
});

test('a live move fails when reserve struggles through a real grid outage',()=>{
  const g=create('live-move'), id=g.challenge.programId;
  act(g,'enterpriseLaunch',{enterpriseId:id});
  act(g,'enterpriseHandover',{enterpriseId:id,proceed:true});
  advance(g,42);
  const result=challengeStatus(g);
  assert.equal(result.status,'failed');
  assert.equal(result.reason,'service-down');
  assert.ok(result.downtime>0);
});

test('higher reserve UPS capacity can protect the early cutover',()=>{
  const g=create('live-move'), id=g.challenge.programId;
  act(g,'build',{kind:'ups',slot:5,zone:0});
  act(g,'enterpriseLaunch',{enterpriseId:id});
  act(g,'enterpriseHandover',{enterpriseId:id,proceed:true});
  advance(g,45);
  const result=challengeStatus(g);
  assert.equal(result.status,'won');assert.equal(result.downtime,0);
  assert.equal(result.handover,'passed');assert.ok(result.paid>0);
  assert.deepEqual(decode(encode(g)),g);
});

test('waiting for the outage to finish keeps the existing contract and uses no extra hardware',()=>{
  const g=create('live-move'), id=g.challenge.programId;
  const event=nextIncident(g,2);
  assert.equal(event.type,'grid');
  advance(g,event.start+event.length-g.hour);
  assert.equal(challengeStatus(g).programPhase,'awaiting');
  act(g,'enterpriseLaunch',{enterpriseId:id});
  act(g,'enterpriseHandover',{enterpriseId:id,proceed:true});
  advance(g,41);
  assert.equal(challengeStatus(g).status,'won');
  assert.equal(challengeStatus(g).downtime,0);
});

test('a missed handover is a distinct losing condition even if there is no outage',()=>{
  const g=create('live-move'), id=g.challenge.programId;
  advance(g,15);
  act(g,'enterpriseLaunch',{enterpriseId:id});
  advance(g,40.5);
  assert.equal(challengeStatus(g).status,'failed');
  assert.equal(challengeStatus(g).reason,'handover');
});

test('powering down the active old site during the transition counts as downtime',()=>{
  const g=create('live-move');
  act(g,'room',{room:1});act(g,'power',{on:false});advance(g,.25);
  assert.equal(challengeStatus(g).status,'failed');
  assert.equal(challengeStatus(g).lastIssue,'power');
});

test('panel includes both separate saves, cutover controls, and an honest terminal result',()=>{
  const listing=challengePanel(newGame(),{},new Set(['heat-week']));
  assert.match(listing,/Продолжить «Жаркая неделя»/);
  assert.match(listing,/Открыть «Переезд без простоя»/);
  const g=create('live-move'), id=g.challenge.programId;
  assert.match(challengePanel(g),/data-action="enterpriseLaunch"/);
  act(g,'enterpriseLaunch',{enterpriseId:id});
  assert.match(challengePanel(g),/data-action="enterpriseHandover"/);
  advance(g,42);
  assert.match(challengePanel(g),/Превышен допустимый простой/);
  assert.doesNotMatch(challengePanel(g),/data-action="enterpriseHandover"/);
});
