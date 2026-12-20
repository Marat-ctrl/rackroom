import test from 'node:test';
import assert from 'node:assert/strict';
import {dispatchModel,models,stepModels,validateModels} from '../models.mjs';
import {portfolioPanel} from '../models-ui.mjs';

const gear={rig:{compute:6,vram:48,kw:.82}};
function lab(name='Текстовый помощник'){
  const game={hour:0,stage:1,room:0,rooms:1,cash:1700,models:[],nextModelId:1,rigs:[
    {id:1,kind:'rig',mode:'idle',room:0}
  ],marks:{},payments:[]};
  const cash=(amount,label)=>{game.cash+=amount;game.payments.push([label,amount]);};
  const act=(action,args)=>dispatchModel(game,action,args,{
    idle:ids=>game.rigs.filter(r=>ids.includes(r.id)).forEach(r=>r.mode='idle'),
    cash,log:()=>{},checkPower:()=>null,checkNetwork:()=>null,selectGPU:ids=>game.rigs.filter(r=>ids.includes(r.id))
  });
  const step=(hours,powered=true,online=true)=>{
    game.hour+=hours;
    return stepModels(game,hours,new Map([[1,powered?1:0]]),gear,cash,()=>{},{tariff:.85,canServe:()=>online});
  };
  assert.equal(act('train',{key:'text',name,quality:'clean',ids:[1],training:1.5}),null);
  step(15);
  assert.equal(game.models[0].phase,'ready');
  return {game,model:game.models[0],act,step};
}
const settings=(mode,patch)=>({modelId:1,mode,apiPrice:.64,subscriptionPrice:14,quota:40,...patch});
const run=(step,hours,powered=true,online=true)=>{let paid=0;for(let i=0;i<hours*4;i++)paid+=step(.25,powered,online);return paid;};

test('a named product can train a separate improved version on the player’s GPUs',()=>{
  const {game,model,act,step}=lab('  Текстовый помощник  ');
  assert.equal(model.name,'Текстовый помощник');
  assert.equal(act('train',{key:'text',name:model.name,quality:'standard',ids:[1]}),null);
  assert.equal(game.models[1].version,2);
  assert.equal(game.rigs[0].mode,'train');
  step(6);
  assert.equal(game.models[1].phase,'ready');
  assert.equal(model.phase,'ready');
  assert.equal(validateModels(JSON.parse(JSON.stringify(game)),()=>{}),true);
});

test('both tariffs share one GPU capacity, record separate sales and never pay during an outage',()=>{
  const {game,model,act,step}=lab();
  assert.equal(act('modelPricing',settings('both')),null);
  assert.equal(act('deploy',{modelId:1,ids:[1]}),null);
  const started=game.cash;
  const paid=run(step,24);
  assert.ok(model.billing.subscribers>=1);
  assert.ok(model.billing.apiEarned>0&&model.billing.subscriptionEarned>0);
  assert.ok(Math.abs(model.earned-(model.billing.apiEarned+model.billing.subscriptionEarned))<1e-8);
  assert.ok(Math.abs(game.cash-started-paid)<1e-8);
  assert.ok(model.requests<=24*gear.rig.compute*32);
  assert.ok(model.billing.subscriptionRequests<=model.requests);
  assert.ok(game.payments.some(([label])=>label==='Подписки на модель'));
  const subscribers=model.billing.subscribers, earned=model.earned, requests=model.requests;
  assert.equal(run(step,8,true,false),0);
  assert.equal(model.earned,earned);
  assert.equal(model.requests,requests);
  assert.ok(model.billing.subscribers<subscribers);
  assert.equal(validateModels(JSON.parse(JSON.stringify(game)),()=>{}),true);
});

test('a subscription-only model cannot bill API demand and cannot switch away unpaid queued API work',()=>{
  const {model,act,step}=lab();
  assert.equal(act('modelPricing',settings('subscription')),null);
  assert.equal(act('deploy',{modelId:1,ids:[1]}),null);
  assert.ok(run(step,12)>0);
  assert.equal(model.billing.apiEarned,0);
  assert.equal(model.billing.subscriptionRequests,model.requests);
  assert.equal(act('modelPricing',settings('api')),null);
  assert.equal(model.billing.subscribers,0);
  const subscriptions=model.billing.subscriptionEarned;
  run(step,12);
  assert.ok(model.billing.apiEarned>0);
  assert.equal(model.billing.subscriptionEarned,subscriptions);
});

test('legacy API prices and saves remain unchanged until pricing is explicitly configured',()=>{
  const {model,game,step,act}=lab(undefined);
  delete model.name;
  assert.equal(act('deploy',{modelId:1,ids:[1]}),null);
  assert.ok(run(step,1)>0);
  assert.ok(Math.abs(model.earned-model.requests*models.text.price)<1e-8);
  assert.equal(model.billing,undefined);
  assert.equal(validateModels(JSON.parse(JSON.stringify(game)),()=>{}),true);
  assert.equal(act('modelPricing',settings('both')),null);
  assert.equal(model.billing.apiEarned,model.earned);
});

test('pricing rejects invalid values without changing existing sales or cash',()=>{
  const {model,game,act}=lab();
  assert.equal(act('modelPricing',settings('both')),null);
  const previous=JSON.stringify(game);
  assert.match(act('modelPricing',settings('both',{quota:0})),/Квота/);
  assert.match(act('modelPricing',settings('api',{apiPrice:Infinity})),/API/);
  assert.match(act('modelPricing',settings('free')),/тариф/);
  assert.equal(JSON.stringify(game),previous);
  model.billing.subscriptionEarned=100;
  assert.equal(validateModels(game,()=>{}),false);
});

test('the pricing panel renders distinct, escaped product labels and editable terms',()=>{
  const {game}=lab('Помощник <img src=x>');
  const html=portfolioPanel(game,{freeGPUs:()=>[],rigs:gear,selectedId:1,isHall:true,market:{tariff:1}});
  assert.doesNotMatch(html,/<img src=x>/);
  for(const id of ['model-billing-mode','model-api-price','model-subscription-price','model-subscription-quota']){
    assert.match(html,new RegExp('id="'+id+'"'));
  }
  assert.match(html,/data-action="modelPricing"/);
});

test('metered client keys share capacity, stop on outages and expire without duplicate revenue',()=>{
  const {game,model,act,step}=lab();
  const args={modelId:1,client:0};
  assert.ok(act('issueKey',args));
  assert.equal(act('deploy',{modelId:1,ids:[1]}),null);
  const start=game.cash;
  assert.equal(act('issueKey',args),null);
  assert.ok(act('issueKey',args));
  assert.equal(start,game.cash);
  const k=model.keys[0];
  step(1,false);
  assert.equal(k.used,0);
  step(1);
  assert.equal(k.used,8);
  assert.equal(model.keyIncome,k.price*8);
  assert.equal(act('modelPricing',settings('both')),null);
  run(step,15);
  assert.equal(k.used,120);
  assert.ok(Math.abs(game.cash-start-model.earned)<1e-6);
  assert.ok(Math.abs(model.keyIncome-k.price*120)<1e-6);
  assert.equal(validateModels(JSON.parse(JSON.stringify(game)),()=>{}),true);
  assert.ok(act('issueKey',args));
  step(8);
  assert.equal(act('issueKey',args),null);
  assert.equal(model.keys[0].serial,2);
  assert.equal(act('revokeKey',args),null);
  step(1);
  assert.equal(model.keys[0].used,0);
  model.keys[0].price=1e6;
  assert.equal(validateModels(game,()=>{}),false);
});
