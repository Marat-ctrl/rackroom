import test from 'node:test';
import assert from 'node:assert/strict';
import {achievementProgress,syncAchievements,validateAchievements} from '../achievements.mjs';
import {achievementsPanel} from '../achievements-ui.mjs';

const fresh=()=>({hour:0,marks:{},systems:[{site:'bedroom'}],rigs:[],models:[]});

test('first read reconciles an older save quietly and does not change cash',()=>{
  const g={...fresh(),hour:56,cash:220,marks:{bought:true},systems:[{site:'bedroom'},{site:'garage'}]};
  assert.deepEqual(syncAchievements(g),[]);
  assert.equal(g.achievements.earned['first-rig'],null);
  assert.equal(g.achievements.earned.garage,null);
  assert.equal(g.cash,220);
  assert.ok(validateAchievements(g));
});

test('completed events unlock only once and survive reload and later removal',()=>{
  const g=fresh();syncAchievements(g);g.hour=2;
  g.usedGpu={phase:'diagnosed'};
  assert.deepEqual(syncAchievements(g),['Проверено под нагрузкой']);
  const loaded=JSON.parse(JSON.stringify(g));delete loaded.usedGpu;loaded.hour=4;
  assert.deepEqual(syncAchievements(loaded),[]);
  assert.equal(loaded.achievements.earned['used-card'],2);
  assert.ok(validateAchievements(loaded));
});

test('bench coverage persists once old reports roll out; canceled runs never count',()=>{
  const g=fresh();syncAchievements(g);
  for(const [index,profile] of ['gpu','cpu','disk','api'].entries()){
    g.hour=index+1;
    g.bench={history:[{profile,status:'cancelled'}]};syncAchievements(g);
    assert.equal(achievementProgress(g).rows.find(a=>a.id==='bench-set').progress,index);
    g.bench.history=[{profile,status:'finished'}];syncAchievements(g);
  }
  g.bench.history=[];syncAchievements(g);
  const a=achievementProgress(g).rows.find(a=>a.id==='bench-set');
  assert.equal(a.progress,4);assert.ok(a.earned);
});

test('daily contract requires a successful result, commercial badges require real operation',()=>{
  const g=fresh();
  syncAchievements(g);
  g.dayContract={phase:'failed'};
  g.models.push({phase:'ready',billing:{subscriptionEarned:0}});
  assert.deepEqual(syncAchievements(g),['Модель готова']);
  g.hour=1;g.dayContract.phase='won';
  g.models[0].phase='live';g.models[0].billing.subscriptionEarned=2;
  assert.deepEqual(syncAchievements(g),['API в эфире','Оплаченная подписка','Сутки по SLA']);
});

test('filters are read-only; separate scenarios never unlock main-game badges',()=>{
  const g={...fresh(),scenario:{},marks:{bought:true}};
  assert.deepEqual(syncAchievements(g),[]);assert.equal(g.achievements,undefined);
  assert.equal(validateAchievements(g),true);
  delete g.scenario;syncAchievements(g);
  const base=JSON.stringify(g);
  const earned=achievementsPanel(g,'earned');
  assert.match(earned,/Первое устройство/);
  assert.doesNotMatch(earned,/Сутки по SLA/);
  assert.equal(JSON.stringify(g),base);
});

test('save validation rejects invalid keys, future timestamps and duplicate profile data',()=>{
  const g=fresh();syncAchievements(g);
  g.achievements.earned.invalid=null;assert.equal(validateAchievements(g),false);
  delete g.achievements.earned.invalid;g.achievements.earned['first-rig']=1;assert.equal(validateAchievements(g),false);
  delete g.achievements.earned['first-rig'];g.achievements.profiles=['gpu','gpu'];assert.equal(validateAchievements(g),false);
});
