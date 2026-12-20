import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,dispatch,garagePrice,newGame} from '../sim.mjs';
import {firstRunCard,firstRunHint,firstRunStats,starterPanel} from '../first-run.mjs';
import {createRackAudio} from '../first-run-audio.mjs';

function fresh(){
  const g=newGame({start:'bedroom'});
  g.cash=g.openingCash=250;
  return g;
}
test('starter choices compare price and draw without silently charging for a second PC',()=>{
  const g=fresh(), html=starterPanel(g,{tips:true});
  assert.match(html,/data-key="gpu-used"/);
  assert.match(html,/data-key="gpu-compact"/);
  assert.match(html,/170\s+\$/);
  assert.match(html,/245\s+\$/);
  assert.match(html,/640\s+Вт/);
  assert.match(html,/490\s+Вт/);
  assert.equal((html.match(/<img/g)??[]).length,2);
  assert.equal(starterPanel(g,{tips:false}),'');
  assert.equal(starterPanel(newGame(),{tips:true}),'');
});
test('starter card tracks actual purchase, first powered tick, exchange and garage',()=>{
  for(const id of ['gpu-used','gpu-compact']){
    const g=fresh();
    assert.equal(firstRunHint(g).step,'1 / 4');
    assert.match(firstRunCard(g,{tips:true}),/data-action="skipTips"/);
    assert.equal(firstRunCard(g,{tips:false}),'');
    assert.equal(dispatch(g,'buy',{kind:id,slot:0}),null);
    assert.equal(firstRunHint(g).step,'2 / 4');
    assert.equal(starterPanel(g,{tips:true}),'');
    assert.equal(dispatch(g,'mode',{id:g.rigs[0].id,mode:'mine'}),null);
    advance(g,.125);
    assert.ok(g.alt>0);
    assert.ok(g.operations.mining.energy>0);
    assert.match(firstRunStats(g),/Электричество/);
    assert.equal(firstRunHint(g).step,'3 / 4');
    for(let i=0;i<200&&(g.cash<garagePrice||!g.marks.sold);i++){
      advance(g,.125);
      if(g.alt>.01)assert.equal(dispatch(g,'swap'),null);
      if(g.btc>1e-8)assert.equal(dispatch(g,'sellCoins'),null);
    }
    assert.equal(firstRunHint(g).step,'4 / 4');
    assert.equal(dispatch(g,'garage'),null);
    assert.equal(firstRunHint(g),null);
  }
});
test('audio context starts only after opt-in and explicit gesture; pause stops playback',async()=>{
  let contexts=0, plays=0;
  class FakeAudio{
    currentTime=1;
    state='running';
    destination={};
    constructor(){contexts++;}
    createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}};}
    createOscillator(){return {frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){},start(){plays++;},stop(){},type:'sine'};}
    resume(){this.state='running';return Promise.resolve();}
    close(){this.state='closed';return Promise.resolve();}
  }
  const audio=createRackAudio({Context:FakeAudio});
  assert.equal(audio.play('installation'),false);
  assert.equal(await audio.unlock(),false);
  assert.equal(contexts,0);
  audio.setEnabled(true);
  assert.equal(audio.play('install'),false);
  assert.equal(await audio.unlock(),true);
  assert.equal(contexts,1);
  assert.equal(audio.play('install'),true);
  assert.ok(plays>0);
  audio.setPaused(true);
  assert.equal(audio.play('delivery'),false);
  audio.setPaused(false);
  audio.setEnabled(false);
  assert.equal(audio.play('start'),false);
  audio.dispose();
});

test('fresh launch adds an illustrated goal and points to the first real action',()=>{
  const game=fresh();
  const options={tips:true,welcome:true};
  const intro=firstRunCard(game,options);
  assert.match(intro,/Твой первый дата-центр/);
  assert.match(intro,/Выбрать первую карту/);
  assert.equal((intro.match(/<svg/g)??[]).length,3);
  assert.doesNotMatch(firstRunCard(game,{tips:true}),/Первый запуск/);
  assert.equal(firstRunCard(game,{...options,tips:false}),'');
  assert.equal(dispatch(game,'buy',{kind:'gpu-used',slot:0}),null);
  assert.doesNotMatch(firstRunCard(game,options),/Первый запуск/);
});
test('master gain keeps the saved volume and applies changes to the active context',async()=>{
 const levels=[];
 class Audio{
   state='running';currentTime=0;
   createGain(){return {gain:{setValueAtTime:v=>levels.push(v)},connect(){},disconnect(){}}}
   close(){return Promise.resolve()}
 }
 const rack=createRackAudio({Context:Audio});
 rack.setVolume(37);rack.setEnabled(true);await rack.unlock();
 rack.setVolume(0);rack.setVolume(100);
 assert.deepEqual(levels,[.37,0,1]);rack.dispose();
});
