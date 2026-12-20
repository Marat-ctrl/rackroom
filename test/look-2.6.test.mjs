import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {getSurface,makeRoomLighting} from '../look.mjs';

const channel=(texture,u,v,c)=>{
  const {data,width,height}=texture.image;
  return data[4*(Math.floor(u*width)+width*Math.floor(v*height))+c];
};

test('contact wear polishes the handle and bench only near the touch zones',()=>{
  for(const [worn,base,u,v] of [['brushed-handle','brushed',.5,.5],['wood-bench','wood',.66,.25]]){
    const material=getSurface(worn), clean=getSurface(base);
    assert.notEqual(material,clean);
    assert.equal(material.metalness,clean.metalness);
    assert.equal(material.normalMap,clean.normalMap);
    assert.equal(channel(material.roughnessMap,.02,.02,1),channel(clean.roughnessMap,.02,.02,1));
    assert.ok(channel(material.roughnessMap,u,v,1)<channel(clean.roughnessMap,u,v,1)-12);
  }
});

test('Eco compensates for black panel readability without shadow maps',()=>{
  const scene=new THREE.Scene();
  const renderer={extensions:{has:()=>false},shadowMap:{}};
  const lighting=makeRoomLighting(scene,renderer);
  const hemisphere=scene.children.find(object=>object.isHemisphereLight);
  lighting.sync('hall');
  const normal=hemisphere.intensity;
  lighting.sync('hall',true);
  assert.ok(hemisphere.intensity>normal);
  assert.equal(renderer.shadowMap.enabled,false);
  lighting.sync('hall');
  assert.equal(hemisphere.intensity,normal);
});
