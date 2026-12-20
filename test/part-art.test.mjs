import test from 'node:test';
import assert from 'node:assert/strict';
import {partsList,partCategories} from '../parts-catalog.mjs';
import {partArtwork,partGeometryKey} from '../part-art.mjs';
import {categoryImage,partImage} from '../art-image.mjs';

test('every catalog component has finite, self-contained product artwork',()=>{
  let max=0;
  for(const part of partsList){
    const art=partArtwork(part);
    assert.ok(art.startsWith('<svg class="part-art" viewBox="0 0 250 134"'));
    assert.match(art,/aria-hidden="true"/);
    assert.doesNotMatch(art,/\b(?:NaN|Infinity|undefined)\b|\bhref=|<image\b/);
    max=Math.max(max,art.length);
  }
  assert.ok(max<10500,max+' bytes per product illustration');
});

test('families and functional variants change the visible shape',()=>{
  const representative=partCategories.map(category=>partsList.find(part=>part.category===category));
  assert.equal(new Set(representative.map(part=>partArtwork(part))).size,partCategories.length);
  const samples=[partsList.find(part=>part.category==='drive'&&part.media==='hdd'),
    partsList.find(part=>part.category==='drive'&&part.media==='ssd'&&part.interface==='nvme'&&part.formFactor==='m2'),
    partsList.find(part=>part.category==='drive'&&part.media==='ssd'&&part.interface==='sata')];
  assert.ok(samples.every(Boolean));
  assert.equal(new Set(samples.map(part=>partArtwork(part))).size,3);
  assert.match(partArtwork(representative[0],{title:'<mark>&'}),/<title>&lt;mark&gt;&amp;<\/title>/);
  assert.equal(partArtwork({category:'constructor'}),'');
});

test('all projected product geometries stay distinct with every color and label removed',()=>{
  const geometry=new Map();
  for(const part of partsList){
    const key=partGeometryKey(part);
    assert.ok(key.length>200,part.id);
    assert.ok(!geometry.has(key),part.id+' duplicates '+geometry.get(key));
    assert.doesNotMatch(key,/<text|<title| (?:fill|stroke)=/);
    geometry.set(key,part.id);
  }
  assert.equal(geometry.size,partsList.length);
});

test('each product uses a lazy standalone illustration, not the category atlas',()=>{
  const [first,second]=partsList;
  assert.match(partImage(first),/^<img class="part-art"[^>]+decoding="async" loading="lazy" src="data:image\/svg\+xml,/);
  assert.notEqual(partImage(first),partImage(second));
  assert.doesNotMatch(partImage(first),/art-atlas|data-tile=/);
  assert.match(categoryImage(first.category),/art-atlas/);
});
