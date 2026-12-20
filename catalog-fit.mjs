const finitePositive=n=>Number.isFinite(n)&&n>0;
export function gpuLengthMm(part){
  if(part?.category!=='gpu')return null;
  if(finitePositive(part.lengthMm))return part.lengthMm;
  if(finitePositive(part.visual?.width))return part.visual.width;
  // Old cards had no authored dimensions; use a model envelope only for browsing and new cases.
  return part.slots===1?168:part.slots>=3?302:part.watts>195?268:216;
}
export function gpuClearanceMm(chassis){
  for(const field of ['maxGpuMm','gpuClearanceMm','maxGpuLengthMm']){
    if(finitePositive(chassis?.[field]))return chassis[field];
  }
  return finitePositive(chassis?.depthMm)?Math.max(145,chassis.depthMm-68):null;
}
export function fitGpuLength(part,chassis){
  if(!part||!chassis)return true;
  const detailed=part.lengthMm||part.visual||chassis.maxGpuMm||chassis.gpuClearanceMm||chassis.maxGpuLengthMm;
  const length=gpuLengthMm(part), limit=gpuClearanceMm(chassis);
  return !detailed||length===null||limit===null||length<=limit;
}
export function apiEfficiency(part){
  const useful=(part.compute??0)*(part.apiFactor??1);
  const watts=part.watts??(part.kw??0)*1000;
  return watts>0?useful/watts:0;
}
export function filterHardware(list,{maxMm,sort}={}){
  const maximum=Number(maxMm)||0;
  const result=maximum>=80&&maximum<=600?list.filter(p=>p.category!=='gpu'||gpuLengthMm(p)<=maximum):[...list];
  if(sort==='api-watt')result.sort((a,b)=>(b.category==='gpu')-(a.category==='gpu')||
    apiEfficiency(b)-apiEfficiency(a)||a.price-b.price||a.id.localeCompare(b.id));
  return result;
}
