import test from 'node:test';
import assert from 'node:assert/strict';
import {frontScreen} from '../front-screen.mjs';

test('only readable save metadata exposes Continue',()=>{
  assert.doesNotMatch(frontScreen({screen:'menu'}),/data-front-action="continue"/);
  const html=frontScreen({screen:'menu',save:{site:'Гараж',day:2,kind:'Основная игра'}});
  assert.match(html,/data-front-action="continue"/);
  assert.match(html,/Гараж/);
  assert.match(html,/День 2/);
});
test('replacement confirmation offers export before actually replacing local game',()=>{
  const html=frontScreen({screen:'confirm'});
  assert.match(html,/data-front-action="export"/);
  assert.match(html,/data-front-action="confirmNew"/);
  assert.match(html,/data-front-action="back"/);
});
test('loading reports stage and error offers recovery without fabricated percentages',()=>{
  const loading=frontScreen({screen:'loading',stage:'Читаю сохранение',stages:['Читаю сохранение','Открываю сцену']});
  assert.match(loading,/Читаю сохранение/);
  assert.doesNotMatch(loading,/value=.*100/);
  const error=frontScreen({screen:'error',error:'<script>oops</script>'});
  assert.doesNotMatch(error,/<script>/);
  for(const action of ['retry','ecoRetry','import'])assert.ok(error.includes('data-front-action="'+action+'"'),action);
});
test('images are local and every setting matches the app contract',()=>{
  assert.doesNotMatch(frontScreen({screen:'menu',art:{home:'https://example.com/image.jpg'}}),/<img /);
  assert.match(frontScreen({screen:'menu',art:{home:'data:image/jpeg;base64,YQ=='}}),/<img /);
  const html=frontScreen({screen:'settings',theme:'dark',eco:true});
  for(const mode of ['theme','eco','glass','sound','tips'])assert.ok(html.includes('data-front-setting="'+mode+'"'),mode);
  assert.match(html,/value="dark" selected/);
});
