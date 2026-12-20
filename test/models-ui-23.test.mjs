import test from 'node:test';
import assert from 'node:assert/strict';
import {portfolioPanel} from '../models-ui.mjs';

const original={id:1,key:'text',name:'<Лоцман>',version:1,phase:'live',score:83,work:50,target:50,quality:'standard',datasetVersion:'S-1',
  coverage:.72,validation:{legacy:true},ids:[1],room:0,requests:34,dropped:5,queue:2,latency:.4,earned:12,servingCost:3,
  costPerRequest:.12,trainingCost:100,history:[],billing:{mode:'both',apiPrice:.7,subscriptionPrice:21,quota:40,
    subscribers:12,subscriptionRequests:24,availability:.95,apiEarned:5,subscriptionEarned:7}};
const revision={...original,id:2,version:2,phase:'training',work:10,validation:null,ids:[2]};
const rigs={asic:{name:'Тестовый GPU',vram:8,compute:4,kw:.2}};
const state={stage:1,systems:[{units:[]}],models:[original,revision],rigs:[
  {id:1,kind:'asic',slot:0,mode:'serve'},{id:2,kind:'asic',slot:1,mode:'train'}
]};
const panel=(selectedId=1,liveReason)=>portfolioPanel(state,{
  freeGPUs:()=>[],rigs,selectedId,market:{tariff:1},liveReason
});

test('one project keeps training, launch and sales separate with existing pricing inputs',()=>{
  const html=panel();
  assert.match(html,/<h4>Обучение<\/h4>[\s\S]*<h4>Запуск<\/h4>[\s\S]*<h4>Продажи<\/h4>/);
  assert.match(html,/id="model-billing-mode"/);
  assert.match(html,/id="model-subscription-quota"[^>]+value="40"/);
  assert.match(html,/Активные подписчики<\/span><strong>12<\/strong>/);
  assert.match(html,/Выручка API<\/span><strong>5 \$/);
});

test('version cards preserve running and training states, even if v2 is open',()=>{
  const html=panel(2);
  assert.match(html,/data-model-phase="live"[\s\S]*?&lt;Лоцман&gt; · v1[\s\S]*?Работает/);
  assert.match(html,/data-model-phase="training"[\s\S]*?&lt;Лоцман&gt; · v2[\s\S]*?20%/);
  assert.doesNotMatch(html,/<Лоцман>/);
  assert.doesNotMatch(html,/Запросы не обслуживаются/);
});

test('a live outage names the cause on both card and sales screen without confusing it with healthy zero demand',()=>{
  const html=panel(1,m=>m.id===1?'нет сети':null);
  assert.match(html,/data-model-phase="live" data-model-health="paused"/);
  assert.match(html,/Запросы не обслуживаются: нет сети/);
  assert.doesNotMatch(html,/Работает<\/span>/);
  assert.doesNotMatch(panel(1,()=>null),/Запросы не обслуживаются/);
});
