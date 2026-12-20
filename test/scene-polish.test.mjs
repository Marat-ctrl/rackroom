import test from 'node:test';
import assert from 'node:assert/strict';
import {addBedroomComputer,createBedroom} from '../bedroom.mjs';
import {createInterior} from '../interiors.mjs';

function capture(){
  const marks=[];
  const shape=()=>{};
  const group={add:shape};
  return {marks,builder:{box:shape,led:shape,disk:shape,contact:shape,powder:shape,surface:shape,tube:shape,
    decal:(name)=>marks.push(name),build:()=>group}};
}
test('home display stays blank until RackOS opens while fans follow workload',()=>{
  const rig={mode:'mine',offline:false,tripped:false};
  for(const [state,present] of [[rig,true],[{...rig,offline:true},false],[{...rig,tripped:true},false],[null,false]]){
    const c=capture();
    addBedroomComputer(c.builder,state,'normal',()=>0x6a9377);
    assert.ok(!c.marks.some(key=>['home-console','bench-screen','screen-bounce'].includes(key)));
    assert.equal(c.marks.filter(l=>l==='fan-running').length,present?2:0);
  }
});
test('desktop lamp and garage task lighting are locally baked into the scene',()=>{
  const room=capture(),garage=capture();
  createBedroom(()=>room.builder,()=>null);
  createInterior(0,0,[],{parts:()=>garage.builder,label:()=>null});
  assert.ok(room.marks.includes('desk-lamp-glow'));
  assert.ok(garage.marks.includes('bench-lamp-glow'));
});
