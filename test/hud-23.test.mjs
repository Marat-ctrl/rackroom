import assert from 'node:assert/strict';
import test from 'node:test';
import {paneGroup,rackroomNotices,modelServiceReason} from '../hud.mjs';

test('business subsections have one top-level entry',()=>{
  for(const key of ['rent','models','finance','enterprise','garageClient','special'])assert.equal(paneGroup(key),'business');
  assert.equal(paneGroup('freeBuild'),'build');assert.equal(paneGroup('walkService'),'shop');assert.equal(paneGroup('alertDesk'),'system');
});
const g={rooms:2,room:1,hour:96,systems:[{site:'bedroom',power:true},{power:true,units:[
  {kind:'rack',id:'A',slot:0,zone:0},{kind:'rack',id:'B',slot:1,zone:1}
]}],rigs:[
  {id:1,rack:'A',room:1,slot:0,mode:'serve'},{id:2,rack:'B',room:1,slot:1,mode:'train'}
],models:[]};
test('live rack issue points to impacted rack; stable key and no duplicate rack alert',()=>{
  const zones=[{zone:0,online:true,network:false,netAvailable:0},{zone:1,online:true,network:true,netAvailable:2}];
  const options={zones,assignments:[],incident:{type:'net',start:95,length:3},offline:()=>false};
  const rows=rackroomNotices(g,options);
  assert.equal(rows[0].rack,'A');assert.equal(rows[0].reason,'нет сети');
  assert.equal(rows.length,1);assert.deepEqual(rows,rackroomNotices({...g,hour:97},options));
  assert.deepEqual(rackroomNotices(g,{...options,incident:null,zones:zones.map(x=>({...x,network:true,netAvailable:2}))}),[]);
});
test('delivery shows only while actionable on home site; power failure beats network',()=>{
  const home={...g,room:0,usedGpu:{phase:'delivered'}};
  assert.equal(rackroomNotices(home,{zones:[]})[0].kind,'delivery');
  assert.equal(rackroomNotices({...home,room:1},{zones:[]}).some(n=>n.kind==='delivery'),false);
  assert.equal(modelServiceReason(g,{id:5,phase:'live',room:1,ids:[1]},{zones:[{zone:0,online:false,network:false}]}),'нет питания');
  assert.equal(modelServiceReason(g,{phase:'training',ids:[2]},{zones:[]}),null);
});
