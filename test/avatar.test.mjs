import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3} from 'three';
import {createAvatar} from '../avatar.mjs';

test('technician stands at floor level in metre units',()=>{
  const a=createAvatar();
  const bounds=new Box3().setFromObject(a.group);
  assert.ok(Math.abs(bounds.min.y)<.012);
  assert.ok(bounds.max.y>1.68&&bounds.max.y<1.78);
  assert.ok(bounds.max.x-bounds.min.x<.61);
  let count=0;a.group.traverse(m=>count+=m.isMesh?1:0);
  assert.ok(count<45);
  a.dispose();
});
test('walk alternates boots without sinking, and settles without input',()=>{
  const a=createAvatar(), left=a.group.getObjectByName('left boot'), right=a.group.getObjectByName('right boot');
  const strides=[];
  for(let i=0;i<60;i++){
    a.update(1.7,1/60);
    strides.push(left.position.z-right.position.z);
    assert.ok(left.position.y>=.037&&right.position.y>=.037);
  }
  assert.ok(Math.max(...strides)>.28&&Math.min(...strides)<-.28);
  for(let i=0;i<30;i++)a.update(0,1/60);
  assert.ok(Math.abs(left.position.z-right.position.z)<.01);
  a.update(NaN,Infinity);
  assert.ok(Number.isFinite(left.position.y));
  a.dispose();
});
test('walk and sprint plant the support boot and keep the sole above the floor',()=>{
  for(const speed of [2.15,3.3]){
    const avatar=createAvatar(), boots=['left boot','right boot'].map(name=>avatar.group.getObjectByName(name));
    const bootBounds=new Box3();
    const previous=boots.map(boot=>boot.position.clone());
    let plantedFrames=0;
    for(let i=0;i<180;i++){
      avatar.update(speed,1/120);
      for(let j=0;j<boots.length;j++){
        const boot=boots[j];
        bootBounds.setFromObject(boot,true);
        assert.ok(bootBounds.min.y>=-.001,'sole must not cross floor');
        if(i>50&&boot.position.y===.0435&&previous[j].y===.0435){
          plantedFrames++;
          const drift=Math.abs(boot.position.z-previous[j].z+speed/120);
          assert.ok(drift<.003,'plant motion must counter character travel');
        }
        previous[j].copy(boot.position);
      }
    }
    assert.ok(plantedFrames>100);
    avatar.dispose();
  }
});
