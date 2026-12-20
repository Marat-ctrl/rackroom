import test from 'node:test';
import assert from 'node:assert/strict';
import {careerAction,stepCareer,noteCareer,careerView,validateCareer} from '../career-paths.mjs';

const game=()=>({hour:3,stage:0,rooms:2,systems:[{site:'bedroom'},{site:'garage'}],cash:450,rigs:[],models:[],nextModelId:1,operations:{mining:{income:0,energy:0}}});
const gp={name:'GPU',kw:.4,rate:13};
const hooks={rigSpec:()=>gp,watts:()=>gp.kw,efficiency:new Map([[12,1]])};

test('old and scenario saves need no career data and cannot accidentally get cash',()=>{
  const g=game();
  assert.equal(validateCareer(g),true);
  stepCareer(g,1,hooks);
  assert.equal(g.career,undefined);
  assert.match(careerAction({...g,challenge:{}},'careerJoin',{key:'mining'}),/режиме|сценар/i);
  assert.match(careerAction({...g,systems:[{site:'bedroom'}]},'careerJoin',{key:'mining'}),/гараж/i);
});

test('only actually operating efficient low-draw GPUs earn mining time; claim is once',()=>{
  const g=game(), income=[];
  g.rigs.push({id:12,kind:'gpu',mode:'mine',temp:60});
  assert.equal(careerAction(g,'careerJoin',{key:'mining'}),null);
  assert.equal(careerAction(g,'careerJoin',{key:'rental'}),null);
  stepCareer(g,2,{...hooks,efficiency:new Map()});
  assert.equal(careerView(g).find(p=>p.id==='mining').milestones[0].ready,false);
  stepCareer(g,2,hooks);
  assert.equal(careerView(g).find(p=>p.id==='mining').milestones[0].ready,true);
  const c={cash:(...args)=>income.push(args)};
  assert.equal(careerAction(g,'careerClaim',{key:'mining:0'},c),null);
  assert.match(careerAction(g,'careerClaim',{key:'mining:0'},c),/уже/i);
  assert.equal(income.length,1);
});

test('rental counts real settlement once, rejects penalties, and needs multiple clients',()=>{
  const g=game();
  careerAction(g,'careerJoin',{key:'rental'});
  noteCareer(g,'rental',{id:'a:1',client:'А',paid:600,penalty:50,uptime:.99});
  noteCareer(g,'rental',{id:'a:2',client:'А',paid:600,penalty:0,uptime:1});
  noteCareer(g,'rental',{id:'a:2',client:'А',paid:600,penalty:0,uptime:1});
  assert.equal(g.career.rental.terms.length,1);
  assert.equal(careerView(g).find(p=>p.id==='rental').milestones[1].ready,false);
  noteCareer(g,'rental',{id:'b:1',client:'Б',paid:500,penalty:0,uptime:.99});
  noteCareer(g,'rental',{id:'c:1',client:'Б',paid:500,penalty:0,uptime:.99,backup:true});
  assert.ok(careerView(g).find(p=>p.id==='rental').milestones.every(m=>m.ready));
  assert.equal(validateCareer(JSON.parse(JSON.stringify(g))),true);
});

test('AI credits models started since enrollment only, and uses actual profit and served requests',()=>{
  const g=game();
  g.nextModelId=2;
  g.models=[{id:1,phase:'live',score:98,earned:2000,requests:700,dropped:0,trainingCost:100,servingCost:20}];
  careerAction(g,'careerJoin',{key:'ai'});
  stepCareer(g,1,hooks);
  let progress=()=>careerView(g).find(p=>p.id==='ai').milestones.map(m=>m.ready);
  assert.deepEqual(progress(),[false,false,false]);
  g.models.push({id:2,phase:'ready',score:70,earned:0,requests:0,dropped:0,trainingCost:120,servingCost:0,quality:'clean'});
  stepCareer(g,1,hooks);assert.deepEqual(progress(),[true,false,false]);
  Object.assign(g.models[1],{phase:'live',earned:120,requests:110,dropped:15,servingCost:10});
  stepCareer(g,1,hooks);assert.deepEqual(progress(),[true,true,false]);
  Object.assign(g.models[1],{earned:300,requests:230,dropped:4,servingCost:15});
  stepCareer(g,1,hooks);assert.deepEqual(progress(),[true,true,true]);
});

test('invalid persisted values, forged completion, and missing cash handler are rejected',()=>{
  const g=game();
  careerAction(g,'careerJoin',{key:'mining'});
  g.career.mining.claimed=[2];
  assert.equal(validateCareer(g),false);
  g.career.mining.claimed=[];g.career.mining.hours=Infinity;
  assert.equal(validateCareer(g),false);
  g.career.mining.hours=2;
  assert.match(careerAction(g,'careerClaim',{key:'mining:0'}),/касс/i);
  assert.equal(g.career.mining.claimed.length,0);
});

test('actual mining on an efficient GPU gives real reward immediately on coin sale, including while paused',async()=>{
  const {newGame,dispatch,advance,encode,decode,finance}=await import('../sim.mjs');
  const g=newGame();
  assert.equal(dispatch(g,'careerJoin',{key:'mining'}),null);
  assert.equal(dispatch(g,'buy',{kind:'gpu-efficient',slot:0}),null);
  assert.equal(dispatch(g,'mode',{id:g.rigs[0].id,mode:'mine'}),null);
  advance(g,18);
  assert.equal(dispatch(g,'swap'),null);
  assert.equal(dispatch(g,'sellCoins'),null);
  const before=g.cash;
  for(let i=0;i<3;i++)assert.equal(dispatch(g,'careerClaim',{key:'mining:'+i}),null);
  assert.ok(Math.abs(g.cash-before-300)<1e-8);
  assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
  assert.deepEqual(decode(encode(g)).career.mining.claimed,[0,1,2]);
});

test('actual trained and deployed API crosses all three AI requirements, and pays once through the ledger',async()=>{
  const {newGame,dispatch,advance,decode,encode,finance}=await import('../sim.mjs');
  const g=newGame();g.cash=g.openingCash=6500;
  const act=(action,args)=>assert.equal(dispatch(g,action,args),null,action);
  act('buy',{kind:'gpu-used',slot:0});act('mode',{id:1,mode:'mine'});
  advance(g,1);act('swap');act('sellCoins');
  act('careerJoin',{key:'ai'});act('hall');
  for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot});
  act('buy',{kind:'gpu-server',slot:0,u:0});
  act('train',{key:'text',quality:'clean',ids:[2],training:1});
  advance(g,10);
  assert.equal(g.models[0].phase,'ready');
  assert.equal(g.models[0].score,96);
  act('deploy',{modelId:g.models[0].id,ids:[2]});advance(g,20);
  assert.ok(g.models[0].requests>=200);
  assert.ok(g.models[0].earned-g.models[0].trainingCost-g.models[0].servingCost>=120);
  const before=g.cash;
  for(let i=0;i<3;i++)act('careerClaim',{key:'ai:'+i});
  assert.ok(Math.abs(g.cash-before-495)<1e-8);
  assert.deepEqual(decode(encode(g)).career.ai.claimed,[0,1,2]);
  assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
});

test('actual rental settlements report real clients and a connected UPS, then pay the three milestones once',async()=>{
  const {newGame,dispatch,advance,offers,decode,encode,finance}=await import('../sim.mjs');
  const g=newGame();g.cash=g.openingCash=6500;
  const act=(action,args)=>assert.equal(dispatch(g,action,args),null,action);
  act('buy',{kind:'gpu-used',slot:0});act('mode',{id:1,mode:'mine'});
  advance(g,1);act('swap');act('sellCoins');
  act('careerJoin',{key:'rental'});act('hall');
  for(const [slot,kind] of ['rack','feed','cool','net','ups'].entries())act('build',{kind,slot});
  act('buy',{kind:'gpu-server',slot:0,u:0});
  for(let i=0;i<5;i++){
    const offer=offers(g).find(row=>row.key==='gpu');
    act('contract',{offerId:offer.id,ids:[2]});
    advance(g,g.contracts[0].offer.hours+.25);
  }
  assert.ok(new Set(g.career.rental.terms.map(term=>term.client)).size>=2);
  assert.ok(g.career.rental.terms.some(term=>term.backup));
  assert.ok(g.career.rental.terms.reduce((n,term)=>n+term.paid,0)>=1400);
  const cash=g.cash;
  for(let i=0;i<3;i++)act('careerClaim',{key:'rental:'+i});
  assert.ok(Math.abs(g.cash-cash-430)<1e-8);
  assert.match(dispatch(g,'careerClaim',{key:'rental:2'}),/уже/i);
  assert.deepEqual(decode(encode(g)).career.rental.claimed,[0,1,2]);
  assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
});
