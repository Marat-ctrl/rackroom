import test from 'node:test';
import assert from 'node:assert/strict';
import {benchPage} from '../bench-ui.mjs';
import {dispatch,newGame} from '../sim.mjs';

const game=()=>newGame({start:'bedroom'});
const fixture=()=>{const g=game();assert.equal(dispatch(g,'buy',{kind:'gpu-used',slot:0}),null);return g;};

test('bench exposes only game controls, offers four workloads, and disables an empty start',()=>{
  const html=benchPage(game());
  for(const key of ['gpu','cpu','disk','api'])assert.match(html,new RegExp('value="'+key+'"'));
  assert.match(html,/data-net-action="benchStart"/);
  assert.match(html,/disabled[^>]*>Запустить тест/);
  assert.match(html,/не запускает бенчмарк на Mac/);
});
test('equipment list brings assembly names and selected benchmark into the form',()=>{
  const html=benchPage(fixture(),{selectedId:1,profile:'api',length:'long'});
  assert.match(html,/name="rigId"[\s\S]*value="1" selected/);
  assert.match(html,/value="api" selected/);
  assert.match(html,/value="long" selected/);
  assert.doesNotMatch(html,/<script\b|\bhttps?:\/\//i);
});

test('actual readings and a previous comparable run appear in the report',()=>{
  const g=fixture();
  const prior={id:1,rigId:1,room:0,name:'GPU Б/У',profile:'api',length:'short',started:1,total:1,time:1,elapsed:1,status:'finished',energy:.4,cost:.1,
    samples:[{t:.25,temp:60,kw:.4,value:46,local:70,network:48,net:.3,latency:91,queue:3,errors:.04}]};
  const latest={...prior,id:2,samples:[{...prior.samples[0],value:68,net:1}]};
  g.bench={nextId:3,active:null,history:[prior,latest]};
  const html=benchPage(g,{reportId:2});
  assert.match(html,/Предел GPU без сети[\s\S]*70 зап\.\/ч/);
  assert.match(html,/Сетевой предел с тарифом[\s\S]*48 зап\.\/ч/);
  assert.match(html,/p95 задержки[\s\S]*91 мс/);
  assert.match(html,/Прошлый прогон[\s\S]*46 зап\.\/ч[\s\S]*68 зап\.\/ч/);
  assert.match(html,/<svg[^>]*role="img"/);
  assert.match(html,/data-net-action="benchParts"/);
});
test('in progress shows the outage reason but no fabricated chart',()=>{
  const g=fixture();
  g.systems[0].power=false;
  g.bench={nextId:2,history:[],active:{id:1,rigId:1,room:0,name:'GPU Б/У',profile:'gpu',length:'long',total:3,time:0,elapsed:.5,status:'running',samples:[],energy:0,cost:0}};
  const html=benchPage(g);
  assert.match(html,/Нет питания/);
  assert.match(html,/data-net-action="benchCancel"/);
  assert.match(html,/Нет замеров/);
  assert.doesNotMatch(html,/<polyline/);
});
