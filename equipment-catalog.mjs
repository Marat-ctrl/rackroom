const rig=(name,stats)=>Object.freeze({name,...stats});
export const equipmentVariants=Object.freeze({
  'gpu-compact':rig('Компактная GPU 12 ГБ',{price:245,kw:.49,rate:12,compute:1.35,vram:12,u:2,maintenanceFactor:1.15,family:'gpu'}),
  'gpu-inference':rig('Сервер инференса 32 ГБ',{price:680,kw:.51,rate:16,compute:3.85,vram:32,u:6,hall:true,dual:true,maintenanceFactor:.78,family:'gpu'})
});

const facility=(kind,name,stats)=>Object.freeze({kind,name,span:1,...stats});
export const facilityVariants=Object.freeze({
  'feed-high':facility('feed','Электроввод 14 кВт',{price:220,capacity:14,drawKw:0,maintenancePerHour:.07}),
  'ups-long':facility('ups','ИБП длительного резерва',{price:255,capacity:10,drawKw:.035,maintenancePerHour:.09}),
  'cool-row':facility('cool','Рядный охладитель 6,4 кВт',{price:190,capacity:6.4,drawKw:.065,maintenancePerHour:.10}),
  'cool-liquid':facility('cool','Жидкостный охладитель 9,5 кВт',{price:330,capacity:9.5,drawKw:.12,maintenancePerHour:.19})
});
export function facilitySpec(unit){
  if(!Object.hasOwn(facilityVariants,unit?.variant))return null;
  const spec=facilityVariants[unit.variant];
  return spec.kind===unit.kind?spec:null;
}
export function equipmentOverhead(units=[]){
  let drawKw=0,maintenancePerHour=0;
  for(const unit of units){
    const spec=facilitySpec(unit);
    if(!spec)continue;
    drawKw+=spec.drawKw;
    maintenancePerHour+=spec.maintenancePerHour;
  }
  return {drawKw,maintenancePerHour};
}
