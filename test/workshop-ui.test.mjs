import test from 'node:test';
import assert from 'node:assert/strict';
import {newWorkshopView,workshopPanel,workshopViewAction,workshopViewChange} from '../workshop-ui.mjs';
import {dispatchWorkshop,workshopParts,workshopPresets} from '../workshop.mjs';
const w=(view,id,key,g={cash:5000})=>workshopViewAction(g,view,id,key);
const field=(view,k,v)=>workshopViewChange(view,{dataset:{workshopInput:k},value:v});
const numberOfCards=html=>(html.match(/class="work-part"/g)||[]).length;

test('all category navigation stays bounded to 12 items per page',()=>{
  const view=newWorkshopView(),g={cash:1000};
  const first=workshopPanel(g,view);
  assert.equal(numberOfCards(first),12);
  assert.equal((first.match(/data-action="wCategory"/g)||[]).length,9);
  assert.ok(first.includes('Страница 1 из 20'));
  w(view,'wPage','1');
  const second=workshopPanel(g,view);
  assert.equal(numberOfCards(second),12);
  assert.ok(second.includes('Страница 2 из 20'));
  assert.notEqual(first,second);
});

test('global search matches names and attributes and filters availability',()=>{
  const view=newWorkshopView(),g={cash:1000};
  field(view,'query','Flint');
  assert.equal(numberOfCards(workshopPanel(g,view)),10);
  field(view,'filter','stock');
  assert.equal(numberOfCards(workshopPanel(g,view)),0);
  assert.equal(dispatchWorkshop(g,'workshopBuyPart',{id:'gpu-flint-02'}),null);
  const html=workshopPanel(g,view);
  assert.equal(numberOfCards(html),1);
  assert.ok(html.includes('Склад: 1'));
  assert.ok(html.includes(workshopParts['gpu-flint-02'].name));
});

test('compare supports two to four parts and provides a reason at the limit',()=>{
  const view=newWorkshopView(),g={cash:1000};
  for(let i=1;i<=4;i++)w(view,'wCompare','gpu-flint-0'+i);
  assert.equal(view.compare.length,4);
  assert.match(w(view,'wCompare','gpu-flint-05').notice,/до четырёх/);
  assert.ok(workshopPanel(g,view).includes('Сравнение · 4/4'));
  w(view,'wCompare','gpu-flint-03');
  assert.equal(view.compare.length,3);
  assert.ok(workshopPanel(g,view).includes('Сравнение · 3/4'));
});

test('preset builder shows live specs, buys missing components, and exposes install',()=>{
  const view=newWorkshopView(),g={cash:5000};
  w(view,'wPreset','training');
  const html=workshopPanel(g,view);
  assert.ok(html.includes('Запас питания'));
  assert.ok(html.includes('Докупить и собрать'));
  const req=w(view,'wBuildBuy','',g);
  assert.equal(req.dispatch,'workshopBuild');
  assert.deepEqual(req.args.config,workshopPresets.training.config);
  assert.equal(req.args.buyMissing,true);
  assert.equal(dispatchWorkshop(g,req.dispatch,req.args),null);
  w(view,'wMode','stock');
  assert.ok(workshopPanel(g,view,{rack:'rack-1',u:0}).includes('Установить в стойку rack-1, U1'));
  const mount=workshopViewAction(g,view,'wInstall','1',{rack:'rack-1',u:0});
  assert.deepEqual(mount.args,{id:1,rack:'rack-1',u:0});
});

test('incomplete drafts explain compatibility and can still be corrected',()=>{
  const view=newWorkshopView(),g={cash:1000};
  w(view,'wUse','cpu-m4-4e');
  w(view,'wCategory','board');
  field(view,'query','board-t5');
  const html=workshopPanel(g,view);
  assert.ok(html.includes('Сокет M4 не подходит к плате T5.'));
  assert.equal((html.match(/data-action="wUse"/g)||[]).length,6);
  field(view,'filter','compatible');
  assert.equal(numberOfCards(workshopPanel(g,view)),0);
  w(view,'wUse','board-t5-plus');
  w(view,'wMode','builder');
  assert.ok(workshopPanel(g,view).includes('Сокет M4 не подходит к плате T5.'));
});

test('editing counts installed parts as reusable and escapes user build names',()=>{
  const view=newWorkshopView(),g={cash:5000};
  assert.equal(dispatchWorkshop(g,'workshopBuild',{name:'<img src=x>',presetId:'training',buyMissing:true}),null);
  w(view,'wMode','stock',g);
  const html=workshopPanel(g,view);
  assert.ok(html.includes('&lt;img src=x&gt;'));
  assert.ok(!html.includes('<img src=x>'));
  w(view,'wEdit','1',g);
  const edit=workshopPanel(g,view);
  assert.ok(edit.includes('<dt>Докупить</dt><dd>0 $</dd>'));
  assert.equal(w(view,'wBuild','',g).dispatch,'workshopSwap');
});

test('progression hides locked parts by default and exposes the threshold when browsing all',()=>{
  const view=newWorkshopView(),g={cash:5000,stage:0,systems:[{site:'bedroom'}]};
  field(view,'query','gpu-basin-09');
  assert.equal(numberOfCards(workshopPanel(g,view)),0);
  field(view,'filter','all');
  const html=workshopPanel(g,view);
  assert.equal(numberOfCards(html),1);
  assert.match(html,/Откроется в машинном зале/);
  assert.match(html,/data-action="wBuy" data-key="gpu-basin-09" disabled/);
  w(view,'wPreset','api',g);
  assert.match(workshopPanel(g,view),/data-action="wBuildBuy" disabled/);
});
