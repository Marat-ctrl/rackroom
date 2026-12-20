import test from 'node:test';
import assert from 'node:assert/strict';
import {partsById,partsList,partCounts,legacyParts} from '../parts-catalog.mjs';

test('expanded catalog indexes 2,000 parts and preserves the 500 originals in the nine workshop categories',()=>{
  assert.deepEqual(partCounts,{gpu:320,cpu:240,ram:260,drive:240,board:220,psu:180,cooling:180,link:160,case:200});
  assert.equal(partsList.length,2000);
  assert.equal(legacyParts.length,500);
  for(const p of legacyParts)assert.equal(partsById[p.id],p);
  assert.equal(Object.keys(partsById).length,2000);
  assert.equal(partsById.constructor,undefined);
  for(const part of partsList){
    assert.equal(partsById[part.id],part);
    assert([0,1,2].includes(part.level),part.id);
    assert.equal(typeof part.family,'string',part.id);
    assert(part.price>0,part.id);
  }
});
