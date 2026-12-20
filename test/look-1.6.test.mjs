import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {getSurface,contactMaterial,makeRoomLighting} from '../look.mjs';

test('finish recipes use physically distinct cached materials',()=>{
  const powder=getSurface('powder');
  const zinc=getSurface('galvanized');
  const steel=getSurface('brushed');
  assert.equal(powder.metalness,0);
  assert.ok(zinc.metalness<steel.metalness);
  assert.ok(steel.anisotropy>0);
  assert.equal(getSurface('brushed-steel'),steel);
  assert.notDeepEqual(zinc.normalMap.image.data,steel.normalMap.image.data);
  assert.equal(powder.map.colorSpace,THREE.SRGBColorSpace);
  assert.equal(powder.normalMap.colorSpace,THREE.NoColorSpace);
  assert.equal(powder.roughnessMap.colorSpace,THREE.NoColorSpace);
  assert.equal(getSurface('powder'),powder);
});

test('grilles carry cutouts without extra normal or roughness textures',()=>{
  const grille=getSurface('grille');
  const {data}=grille.map.image;
  const alpha=new Set();
  for(let i=3;i<data.length;i+=4)alpha.add(data[i]);
  assert.ok(alpha.has(0));
  assert.ok(alpha.has(255));
  assert.ok(grille.alphaTest>0);
  assert.equal(grille.normalMap,null);
  assert.equal(grille.roughnessMap,null);
});

test('all generated artwork stays below 2 MB of base pixels',()=>{
  const finishes=['powder','galvanized','brushed','plastic','rubber','concrete','grille','wood',
    'cloth','cardboard','pbr-tile','tile-warm','paint','glass'];
  const textures=new Set([contactMaterial().map]);
  for(const name of finishes){
    const material=getSurface(name);
    for(const field of ['map','normalMap','roughnessMap'])if(material[field])textures.add(material[field]);
  }
  const bytes=[...textures].reduce((sum,texture)=>sum+texture.image.data.byteLength,0);
  assert.ok(bytes<2_000_000);
});

test('three room light presets work without optional HDR extensions',()=>{
  const scene=new THREE.Scene();
  const renderer={extensions:{has:()=>false},shadowMap:{}};
  const lighting=makeRoomLighting(scene,renderer);
  const hemisphere=scene.children.find(object=>object.isHemisphereLight);
  lighting.sync('bedroom',false);
  const bedroom=hemisphere.color.getHex();
  assert.equal(renderer.shadowMap.enabled,true);
  lighting.sync(0,false);
  const garage=hemisphere.color.getHex();
  lighting.sync(1,true);
  const hall=hemisphere.color.getHex();
  assert.equal(new Set([bedroom,garage,hall]).size,3);
  assert.equal(scene.environment,null);
  assert.equal(renderer.shadowMap.enabled,false);
  lighting.renew();
  assert.equal(hemisphere.color.getHex(),hall);
  lighting.dispose();
  assert.equal(scene.children.length,0);
});
