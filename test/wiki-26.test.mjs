import test from 'node:test';
import assert from 'node:assert/strict';
import {partsList} from '../parts-catalog.mjs';
import {findWikiArticles,wikiPage} from '../wiki-ui.mjs';

test('wiki mounts only a page of catalog parts with stable exact IDs',()=>{
  const count=html=>[...html.matchAll(/data-net-action="wikiPart" data-id="([^"]+)"/g)].map(match=>match[1]);
  const first=count(wikiPage({}));
  const second=count(wikiPage({}, {partPage:1}));
  assert.ok(first.length>0&&first.length<=24);
  assert.equal(first.length,second.length);
  assert.equal(first.filter(id=>second.includes(id)).length,0);
  assert.match(wikiPage({}, {partPage:Number.POSITIVE_INFINITY}),/data-id="gpu-flint-01"/);
  assert.match(wikiPage({}, {partPage:999999}),new RegExp('data-id="'+partsList.at(-1).id+'"'));
});

test('each exact catalog ID opens its own entry; special object keys do not open entries',()=>{
  for(const part of partsList){
    const html=wikiPage({}, {partId:part.id});
    assert.ok(html.includes('data-part="'+part.id+'"'),part.id);
    assert.ok(html.includes('<dl'),part.id);
  }
  assert.doesNotMatch(wikiPage({}, {partId:'__proto__'}),/<dl/);
  const part=partsList.at(-1);
  assert.ok(wikiPage({}, {query:part.id}).includes('data-id="'+part.id+'"'));
});

test('new guides keep original guides and link into actionable panels',()=>{
  assert.equal(findWikiArticles('').length,20);
  for(const [query,id] of [['перестановка','interior'],['api ключи','api-keys'],['подписки прибыль','ai-sales'],['казино','club']])
    assert.equal(findWikiArticles(query)[0].id,id);
  assert.match(wikiPage({}, {article:'psu-sizing'}),/data-net-action="wikiStore" data-id="psu"/);
  assert.match(wikiPage({}, {article:'read-bench'}),/data-net-page="bench"/);
  assert.match(wikiPage({}, {article:'training-limits'}),/data-net-action="wikiJump" data-id="models"/);
});
