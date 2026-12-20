import test from 'node:test';
import assert from 'node:assert/strict';
import {findWikiArticles,wikiPage} from '../wiki-ui.mjs';

test('indexes concrete gameplay guides and folds Russian spelling and punctuation',()=>{
  const results=findWikiArticles('');
  assert.ok(results.length>=7);
  assert.equal(new Set(results.map(a=>a.id)).size,results.length);
  assert.deepEqual(findWikiArticles('УЧЁТ ЭЛЕКТРИЧЕСТВА!').map(a=>a.id),findWikiArticles('учет электричества').map(a=>a.id));
  assert.equal(findWikiArticles('подписка API')[0]?.id,'models');
  assert.equal(findWikiArticles('RTX 9000000').length,0);
});
test('searching and opening an article preserve the query and expose named game actions',()=>{
  const html=wikiPage({}, {query:'Б/У',article:'first-card'});
  assert.match(html,/value="Б\/У"/);
  assert.match(html,/data-net-action="wikiIndex"/);
  assert.match(html,/data-net-page="used"/);
  assert.match(html,/data-net-action="wikiJump" data-id="shop"/);
  assert.match(html,/<ol/);
  assert.doesNotMatch(html,/https?:\/\//);
});
test('empty queries, invalid IDs and markup in the search are handled safely',()=>{
  assert.match(wikiPage({}, {article:'missing'}),/Все статьи/);
  const html=wikiPage({}, {query:'"><img src=x>'});
  assert.match(html,/&quot;&gt;&lt;img/);
  assert.doesNotMatch(html,/<img src=/);
  assert.match(html,/Ничего не найдено/);
});
