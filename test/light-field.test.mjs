import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {lightField} from '../room-light-field.mjs';
import {getSurface,makeRoomLighting} from '../look.mjs';

test('contact shading follows rearranged instance transforms and clears the old position',()=>{
  const field=lightField();
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),getSurface('wood'),1);
  const group=new THREE.Group();
  group.add(mesh);
  mesh.setMatrixAt(0,new THREE.Matrix4().makeTranslation(0,.5,0));
  const voxel=x=>field.texture.image.data[(64*48+6)*128+x];
  field.rebuild(7,7,[group]);
  assert.equal(voxel(64),255);
  assert.equal(voxel(96),0);
  group.position.x=2;
  field.rebuild(7,7,[group]);
  assert.equal(voxel(64),0);
  assert.equal(voxel(96),255);
  mesh.material=getSurface('glass');
  field.rebuild(7,7,[group]);
  assert.equal(voxel(96),0);
  assert.ok(field.texture.image.data.length<1_000_000);
  field.dispose();mesh.dispose();mesh.geometry.dispose();
});
test('surface uniforms switch rooms and disable volume shading in eco mode',()=>{
  const room=makeRoomLighting(new THREE.Scene(),{extensions:{has:()=>false},shadowMap:{}});
  const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
  getSurface('paint').onBeforeCompile(shader);
  for(const [index,name] of ['bedroom','garage','hall'].entries()){
    room.sync(name);
    assert.equal(shader.uniforms.rrRoom.value,index);
    assert.equal(shader.uniforms.rrQuality.value,true);
    room.sync(name,true);
    assert.equal(shader.uniforms.rrQuality.value,false);
  }
  assert.match(shader.fragmentShader,/directLight.color \*= rrWindow/);
  assert.match(shader.vertexShader,/vNormalMapUv\*=rrUV/);
  room.dispose();
});
