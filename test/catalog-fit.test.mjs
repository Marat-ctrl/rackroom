import test from 'node:test';
import assert from 'node:assert/strict';
import {fitGpuLength,gpuLengthMm,filterHardware} from '../catalog-fit.mjs';
test('cross-generation builds enforce actual GPU and chassis dimensions without rejecting old saves',()=>{
  const existing={category:'gpu',watts:100,slots:2},legacyCase={category:'case',depthMm:280};
  assert.equal(fitGpuLength(existing,legacyCase),true);
  assert.equal(fitGpuLength({category:'gpu',lengthMm:240},legacyCase),false);
  assert.equal(fitGpuLength({category:'gpu',lengthMm:190},{maxGpuMm:190}),true);
  assert.equal(gpuLengthMm({category:'cpu',lengthMm:45}),null);
});
test('length filter is inclusive and efficiency sort ranks performance per watt, not price',()=>{
  const row=(id,length,watts,compute)=>({id,category:'gpu',lengthMm:length,watts,compute,price:200});
  const list=[row('slow',200,200,7),row('long',240,180,9),row('good',220,90,6)];
  assert.deepEqual(filterHardware(list,{maxMm:220,sort:'api-watt'}).map(x=>x.id),['good','slow']);
  assert.deepEqual(filterHardware(list,{maxMm:199}).map(x=>x.id),[]);
  assert.equal(filterHardware(list,{maxMm:'invalid'}).length,3);
});
