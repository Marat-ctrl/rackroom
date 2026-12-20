import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,advance,dispatch,encode} from '../sim.mjs';
import {workshopPresets,workshopParts,designWorkshopBuild} from '../workshop.mjs';
import {shopQuote} from '../net-shops.mjs';
import {previewUpgrade} from '../upgrade-preview.mjs';

function build(preset='training'){
  const g=newGame();
  g.cash=g.openingCash=12000;
  assert.equal(dispatch(g,'hall',{}),null);
  for(const [slot,kind] of ['rack','feed','cool','net'].entries())assert.equal(dispatch(g,'build',{kind,slot}),null);
  assert.equal(dispatch(g,'workshopBuild',{presetId:preset,buyMissing:true}),null);
  const rack=g.systems[g.room].units[0].id;
  assert.equal(dispatch(g,'workshopInstall',{id:1,rack,u:0}),null);
  return g;
}
function replaceable(config,field,category,accept){
  const before=workshopParts[config[field][0]];
  return Object.values(workshopParts).find(p=>p.category===category&&accept(p,before)&&designWorkshopBuild({...config,[field]:[p.id,...config[field].slice(1)]}).spec);
}
const draft=(partId,workload='api')=>({partId,store:'wholesale',buildId:1,workload,slot:0});

test('API forecast does not improve with a faster GPU on a constrained WAN; no state or spend changes',()=>{
  const g=build('api');
  assert.equal(dispatch(g,'providerOrder',{plan:'loop-300'}),null);
  advance(g,2);
  const config=g.workshop.builds[0].config;
  const gpu=replaceable(config,'gpus','gpu',(p,before)=>p.compute>before.compute);
  assert.ok(gpu,'fixture needs a compatible faster GPU');
  const before=encode(g);
  const report=previewUpgrade(g,draft(gpu.id));
  assert.equal(report.error,null);
  assert.equal(report.before.value,report.after.value);
  assert.ok(report.after.local>report.before.local);
  assert.match(report.after.limit,/провайдер/i);
  assert.equal(report.cost,shopQuote(g,gpu.id,'wholesale').unitCents*2/100);
  assert.equal(encode(g),before);
});

test('training data selected as resident in RAM gains nothing from faster storage',()=>{
  const g=build();
  const config=g.workshop.builds[0].config;
  const disk=replaceable(config,'drives','drive',(p,before)=>p.read>before.read);
  assert.ok(disk,'fixture needs a compatible faster drive');
  const report=previewUpgrade(g,draft(disk.id,'cached'));
  assert.equal(report.error,null);
  assert.ok(report.after.spec.readMBps>report.before.spec.readMBps);
  assert.equal(report.before.value,report.after.value);
  assert.equal(report.before.unit,'ед./ч');
});

test('same workshop compatibility gate gives named PSU error rather than imaginary gain',()=>{
  const g=build('api');
  const outcome=previewUpgrade(g,draft('psu-atx-450'));
  assert.match(outcome.error,/питан|Корпус/i);
  assert.ok(outcome.before.spec.headroomW>0);
  assert.equal(outcome.after,null);
});

test('UI distinguishes projection, renders valid form, and escapes a custom build label',async()=>{
  const {upgradePreviewPage}=await import('../upgrade-preview-ui.mjs');
  const g=build('training');
  g.workshop.builds[0].name='<img src=x onerror=alert(1)>';
  const markup=upgradePreviewPage(g,draft('drive-slip-07','cached'));
  assert.match(markup,/Оценка, не измерение/);
  assert.match(markup,/Результат не изменится/);
  assert.match(markup,/data-net-action="upgradeCompare"/);
  assert.match(markup,/name="buildId"/);
  assert.match(markup,/&lt;img src=x/);
  assert.doesNotMatch(markup,/<img src=x/);
});
