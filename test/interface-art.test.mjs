import assert from 'node:assert/strict';
import test from 'node:test';
import {partTile,siteTile,atlasCss,categoryShortcut} from '../interface-art.mjs';
test('uses separate representative artwork for each hardware class',()=>{
  const keys=['gpu','cpu','ram','drive','board','psu','cooling','link','case'];
  assert.equal(new Set(keys.map(category=>partTile({category}))).size,9);
  assert.equal(partTile({category:'case',rack:true}),null);
  assert.equal(partTile({category:'link',role:'storage'}),null);
  assert.equal(partTile({category:'gpu',id:'placement-gpu-server'}),null);
  assert.equal(partTile({category:'gpu',id:'gpu-flint-01'}),0);
});
test('website panels remain distinct; no generated visuals for the actual game locations',()=>{
  assert.equal(new Set(['retail','used','wholesale','bank','delivery','models'].map(siteTile)).size,6);
  assert.equal(siteTile('home'),null);
  assert.equal(siteTile('casino'),null);
});
test('bloated or invalid resource data cannot enter the offline build',()=>{
  assert.throws(()=>atlasCss('hardware',Buffer.from('bad')),/JPEG/);
  const bytes=Buffer.from([255,216,255,1,2,255,217]);
  const css=atlasCss('hardware',bytes);
  assert.match(css,/data:image\/jpeg;base64,/);
  assert.match(css,/--hardware-art/);
});
test('category tags are whitelisted and return no unsafe routing',()=>{
  assert.equal(categoryShortcut('gpu'),'gpu');
  assert.equal(categoryShortcut('nope'),null);
  assert.equal(categoryShortcut('__proto__'),null);
});
