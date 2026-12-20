import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,dispatch,encode,decode,advance,finance,inspectWorkshopStorage} from '../sim.mjs';
import {networkHooks,networkState} from '../net-state.mjs';
import {workshopPresets} from '../workshop.mjs';

test('legacy migration keeps cash, gear and existing launch format',()=>{
  const game=newGame();
  dispatch(game,'buy',{kind:'gpu-used',slot:0});
  delete game.net;
  const restored=decode(encode(game));
  assert.equal(restored.cash,game.cash);
  assert.deepEqual(restored.rigs,game.rigs);
  assert.deepEqual(restored.contracts,game.contracts);
  assert.equal(restored.net.version,1);
  assert.equal(finance(restored).cashDrift,0);
});
test('used drive survives purchase receiving, installation, dismantling and sale',()=>{
  let game=newGame();game.cash=5000;
  const config=workshopPresets.mining.config;
  const id=config.drives[0];
  const receipt=networkHooks(game,{});assert.equal(receipt.receive(id,.67),true);
  assert.equal(dispatch(game,'workshopBuild',{config,buyMissing:true}),null);
  const build=game.workshop.builds[0];
  assert.ok(Math.abs(build.driveWear[0]-.67)<1e-8);
  assert.equal(dispatch(game,'workshopInstall',{id:build.id,slot:0}),null);
  game=decode(encode(game));
  assert.ok(Math.abs(inspectWorkshopStorage(game,1).drives[0].wear-.67)<1e-8);
  assert.equal(dispatch(game,'workshopUninstall',{id:build.id}),null);
  assert.equal(dispatch(game,'workshopDismantle',{id:build.id}),null);
  assert.deepEqual(game.workshop.usedDrives[id],[.67]);
  assert.equal(networkHooks(game,{}).remove(id,.1),false);
  assert.equal(networkHooks(game,{}).remove(id,.67),true);
  assert.equal(game.workshop.stock[id],undefined);
});
test('invalid negative bank movement or stock wear breaks import, never repairs a copy silently',()=>{
  const game=newGame();
  networkState(game).walletNet='bad';
  assert.throws(()=>decode(encode(game)));
  delete game.net;
  assert.equal(networkHooks(game,{}).receive('drive-shale-01',.3),true);
  game.workshop.usedDrives['drive-shale-01']=[10];
  assert.throws(()=>decode(encode(game)));
});
test('inactive 1.7 data can advance without depositing or imposing any website costs',()=>{
  const game=newGame({start:'bedroom'});
  advance(game,3);
  assert.equal(Object.keys(game.net.banks.accounts).length,0);
  assert.equal(game.net.world.casino.balance,0);
  assert.ok(Math.abs(finance(game).cashDrift)<1e-8);
  assert.ok(game.net.journal.every(r=>['Аренда помещения','Обслуживание','Электричество'].includes(r.label)));

});
