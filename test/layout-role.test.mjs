import test from 'node:test';
import assert from 'node:assert/strict';
import {floorPlanRole,previewFloorChange,validateFloorPlan} from '../floor-plan.mjs';
import {floorPlanPanel} from '../floor-plan-ui.mjs';
import {hallLayouts} from '../hall-layouts.mjs';

test('fixed engineering rows appear as such and cannot be rezoned to the wrong role',()=>{
  const system={units:[],layout:'retrofit'};
  const g={room:0,systems:[system],contracts:[],rigs:[],cash:5000};
  assert.equal(floorPlanRole(g,0),'engineering');
  assert.equal(floorPlanRole(g,3),'rack');
  assert.match(previewFloorChange(g,{type:'role',slot:0,role:'rack'}).error,/инженерн/);
  const closed=previewFloorChange(g,{type:'role',slot:0,role:'aisle'});
  assert.equal(closed.error,null);
  assert.deepEqual(closed.capacityDelta,{rack:0,engineering:-1,mixed:0,aisle:1});
  assert.equal(validateFloorPlan({...system,floorPlan:{roles:{0:'rack'},vents:{}}}),false);

  const html=floorPlanPanel({layout:hallLayouts.retrofit,live:{roles:{},vents:{}},units:[],target:{type:'role',slot:0}});
  assert.match(html,/6 площадок подходят для стоек, 3 для инженерии/);
  assert.doesNotMatch(html,/data-action="planChoice" data-key="rack"/);
});
