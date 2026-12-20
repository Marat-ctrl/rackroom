import test from 'node:test';
import assert from 'node:assert/strict';
import {models,datasets,migrateModels,dispatchModel,stepModels,validateModels,projectModel} from '../models.mjs';

const gear={used:{compute:1,vram:8,kw:.64},new:{compute:3,vram:48,kw:.82}};
function portfolio(){
  const g={hour:0,stage:1,room:0,rooms:1,cash:1700,models:[],nextModelId:1,rigs:[
    {id:1,kind:'used',mode:'idle',room:0},{id:2,kind:'new',mode:'idle',room:0}
  ],ledger:[],marks:{}};
  const idle=ids=>{for(const r of g.rigs) if(ids.includes(r.id))r.mode='idle';};
  const cash=(amount,label)=>{g.cash+=amount;g.ledger.push({amount,label});};
  const log=(label,amount)=>g.ledger.push({amount,label});
  const selectGPU=(ids,vram)=>ids.map(id=>g.rigs.find(r=>r.id===id)).filter(r=>r&&gear[r.kind].vram>=vram&&['idle','mine'].includes(r.mode));
  const hooks={idle,cash,log,selectGPU,checkPower:()=>null,checkNetwork:()=>true};
  const act=(action,args)=>dispatchModel(g,action,args,hooks);
  const step=(hours,factors=[1,1],tariff=.85)=>{g.hour+=hours;return stepModels(g,hours,new Map(factors.map((level,i)=>[i+1,level])),gear,cash,log,{tariff});};
  return {g,hooks,act,step};
}

test('training and serving reserve separate rigs and neither overwrites other models',()=>{
  const {g,step,act}=portfolio();
  assert.equal(act('train',{key:'text',quality:'standard',ids:[1]}),null);
  step(40); assert.equal(g.models[0].phase,'ready');
  assert.equal(act('deploy',{modelId:1,ids:[1]}),null);
  assert.match(act('train',{key:'text',quality:'clean',ids:[1]}),/GPU/);
  assert.equal(act('train',{key:'vision',quality:'clean',ids:[2],training:1.25}),null);
  step(5);
  assert.deepEqual(g.models.map(m=>m.phase),['live','training']);
  assert.ok(g.models[0].earned>0); assert.ok(g.models[1].work>0);
  assert.equal(act('stopModel',{modelId:2}),null);
  assert.equal(g.rigs[1].mode,'idle'); assert.equal(g.rigs[0].mode,'serve');
  assert.equal(g.models[1].phase,'cancelled');
});
test('failed resource checks charge neither money nor a reservation',()=>{
  const {g,hooks,act}=portfolio();
  const cash=g.cash;
  hooks.checkPower=()=> 'Нет питания в стойке.';
  assert.equal(act('train',{key:'text',quality:'standard',ids:[1]}),'Нет питания в стойке.');
  assert.equal(g.cash,cash); assert.equal(g.rigs[0].mode,'idle');
  assert.match(act('train',{key:'text',quality:'standard',ids:[1,1]}),/GPU/);
});
test('quality comes from a repeatable separate validation split and training budget',()=>{
  const scenarios=[1,1.5].map(training=>{
    const {g,act,step}=portfolio();
    act('train',{key:'text',quality:'standard',ids:[2],training});step(40);
    return g.models[0];
  });
  assert.equal(scenarios[0].validation.total,480);
  assert.ok(scenarios[1].score>scenarios[0].score);
  assert.equal(scenarios[0].phase,'ready');
  const {g,act,step}=portfolio();
  act('train',{key:'text',quality:'standard',ids:[2]});step(40);
  assert.deepEqual(g.models[0].validation,scenarios[0].validation);
});
test('inference queues unmet requests, measures cost and releases resources after stopping',()=>{
  const {g,step,act}=portfolio();
  act('train',{key:'text',quality:'standard',ids:[1]});step(40);
  act('deploy',{modelId:1,ids:[1]});step(2);
  assert.ok(g.models[0].requests>0); assert.ok(g.models[0].queue>0);
  assert.ok(g.models[0].costPerRequest>0); assert.ok(g.models[0].latency>0);
  step(20,[0,1]); assert.ok(g.models[0].dropped>0);
  act('stopModel',{modelId:1}); assert.equal(g.models[0].queue,0);
  assert.equal(g.rigs[0].mode,'idle');
});
test('legacy live models keep counters, active assignments and numeric ID',()=>{
  const {g}=portfolio();
  delete g.models; delete g.nextModelId;
  g.model={key:'text',quality:'clean',room:0,ids:[1],phase:'live',work:37,target:37,score:80,requests:12,dropped:3,earned:6};
  g.rigs[0].mode='serve';
  migrateModels(g);
  assert.equal(g.models[0].id,1); assert.equal(g.models[0].earned,6);
  assert.equal(g.models[0].phase,'live'); assert.equal(g.nextModelId,2);
  const claimed=[];assert.equal(validateModels(g,(ids,room,mode)=>claimed.push({ids,room,mode})),true);
  assert.deepEqual(claimed,[{ids:[1],room:0,mode:'serve'}]);
  g.models[0].queue=-1;assert.equal(validateModels(g,()=>{}),false);
});
test('projection separates prelaunch spend, rate, horizon, and payback range',()=>{
  const p=projectModel(models.text,datasets.standard,3,.8,.85,24);
  assert.ok(p.costBeforeRevenue>datasets.standard.price);assert.ok(p.expectedDemand>0);
  assert.ok(p.paybackLow>p.trainingHours);assert.ok(p.paybackHigh>=p.paybackLow);
  assert.ok(p.net<24*p.apiNetHourly);
  assert.equal(projectModel(models.text,datasets.standard,0,.8,.85,24),null);
});
