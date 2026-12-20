import test from 'node:test';
import assert from 'node:assert/strict';
import {partsList,partsById,partCounts} from '../parts-catalog.mjs';
import {decode, dispatch, encode, finance, newGame} from '../sim.mjs';
import {workshopPresets} from '../workshop.mjs';

test('all catalog items are purchasable after the first hall and survive serialization',()=>{
  let g=newGame();
  g.cash=g.openingCash=1e7;
  assert.equal(dispatch(g,'hall'),null);
  for(const row of partsList)assert.equal(dispatch(g,'workshopBuyPart',{id:row.id}),null,row.id);
  const bought=partsList.reduce((n,row)=>n+row.price,0);
  assert.equal(Object.keys(g.workshop.stock).length,partsList.length);
  assert.equal(Object.values(g.workshop.stock).reduce((a,b)=>a+b),partsList.length);
  assert.equal(g.cash,1e7-520-bought);
  assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
  g=decode(encode(g));
  assert.deepEqual(Object.fromEntries(Object.keys(partCounts).map(k=>[k,Object.keys(g.workshop.stock).filter(id=>partsById[id].category===k).length])),partCounts);
});

test('installed upgrade incurs service downtime and cannot duplicate an assembly or a new part',()=>{
  let g=newGame();
  g.cash=g.openingCash=10000;
  assert.equal(dispatch(g,'workshopBuild',{name:'Бюджетная карта',presetId:'mining',buyMissing:true}),null);
  assert.equal(dispatch(g,'workshopInstall',{id:1,slot:0}),null);
  const prior=g.workshop.builds[0].config.gpus[0];
  const change={...workshopPresets.mining.config,gpus:['gpu-flint-02']};
  assert.equal(dispatch(g,'workshopSwap',{id:1,name:'Новая карта',config:change,buyMissing:true}),null);
  assert.equal(g.workshop.stock[prior],1);
  assert.equal(g.workshop.stock['gpu-flint-02'],undefined);
  assert.notEqual(dispatch(g,'mode',{mode:'mine',id:1}),null);
  g=decode(encode(g));
  assert.equal(g.rigs[0].serviceUntil,.5);
  assert.notEqual(dispatch(g,'workshopInstall',{id:1,slot:1}),null);
  assert.ok(Math.abs(finance(g).cashDrift)<1e-8);
});
