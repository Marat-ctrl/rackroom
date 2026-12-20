import assert from 'node:assert/strict';
import test from 'node:test';
import {dispatch,newGame,encode,decode} from '../sim.mjs';
import {monitors,displayFor,monitorShop} from '../monitors.mjs';
test('all displays fit the desk, charge once and survive JSON export',()=>{
 const g=newGame({start:'bedroom'});
 assert.equal(new Set(monitors.map(m=>m.id)).size,48);
 assert.equal(displayFor(decode(encode(g))),undefined);
 for(const m of monitors){
   assert.ok(m.w<.84&&m.h<.43);
   g.cash=m.price;
   assert.equal(dispatch(g,'displayBuy',{id:m.id}),null);
   assert.equal(g.cash,0);
   assert.ok(dispatch(g,'displayBuy',{id:m.id}));
   assert.equal(displayFor(decode(encode(g))),m);
   assert.equal(dispatch(g,'displayEquip',{id:'stock'}),null);
   assert.equal(dispatch(g,'displayEquip',{id:m.id}),null);
 }
});
test('display ownership and filters',()=>{
 const g=newGame({start:'bedroom'});
 assert.ok(dispatch(g,'displayBuy',{id:'halo-34'}));
 assert.ok(dispatch(g,'displayEquip',{id:'halo-34'}));
 assert.match(monitorShop(g,{size:'34',panel:'OLED'}),/1 из 48/);
 g.monitors={active:'halo-34',owned:[]};assert.throws(()=>decode(encode(g)));
});
