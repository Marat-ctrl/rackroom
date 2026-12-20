function plan(id,name,width,depth,columns,rows,pitchX,pitchZ,startZ,price,description,constraints){
  const slots=Array.from({length:columns*rows},(_,i)=>Object.freeze([
    (i%columns-(columns-1)/2)*pitchX,
    Math.floor(i/columns)*pitchZ+startZ
  ]));
  return Object.freeze({id,name,width,depth,columns,slots:Object.freeze(slots),price,description,...(constraints?{constraints:Object.freeze({...constraints,engineeringSlots:Object.freeze(constraints.engineeringSlots)})}:{})});
}

export const standardHallPrice=520;
export const hallExpansionPremium=460;
export const hallLayouts=Object.freeze({
  compact:plan('compact','Компактный зал',11,8,4,2,2.35,2.55,-1.275,420,'Восемь площадок и один проход между рядами.'),
  standard:plan('standard','Стандартный зал',12,11,4,3,2.45,2.55,-3,standardHallPrice,'Двенадцать площадок в трёх рядах.'),
  long:plan('long','Вытянутый зал',9.6,14,3,4,2.45,2.75,-4.125,650,'Четыре коротких ряда с длинным продольным проходом.'),
  large:plan('large','Большой зал',13,14,4,4,2.60,2.75,-4.125,800,'Шестнадцать площадок и широкие проходы.'),
  retrofit:plan('retrofit','Переоборудованный зал',9.4,10.4,3,3,2.45,2.65,-2.65,455,'Девять площадок, из них три только для инженерных модулей. Общий ввод 12 кВт, дешёвое помещение.',{feedKw:12,engineeringSlots:[0,1,2],siteCost:1.35}),
  edge:plan('edge','Городской зал',8.4,7.4,3,2,2.38,2.55,-1.275,365,'Три стойки и три площадки для инженерных модулей. Общий ввод 6 кВт, высокая аренда.',{feedKw:6,engineeringSlots:[0,1,2],siteCost:2.55})
});

export function layoutForSystem(system){
  const chosen=system?.layout;
  return Object.hasOwn(hallLayouts,chosen)?hallLayouts[chosen]:hallLayouts.standard;
}
export function hallLayout(g,room=g.room){
  return layoutForSystem(g.systems[room]);
}
export function hallLayoutPrice(layout='standard',expansion=false){
  const id=typeof layout==='string'?layout:layout?.id;
  if(!Object.hasOwn(hallLayouts,id))return null;
  return hallLayouts[id].price+(expansion?hallExpansionPremium:0);
}
export function adjacentHallSlots(layout,a,b){
  const plan=typeof layout==='string'?hallLayouts[layout]:layout;
  if(!plan||![a,b].every(i=>Number.isInteger(i)&&i>=0&&i<plan.slots.length))return false;
  const col=i=>i%plan.columns, row=i=>Math.floor(i/plan.columns);
  return Math.abs(row(a)-row(b))+Math.abs(col(a)-col(b))===1;
}

export function hallPlacementAllowed(layout,slot,kind){
  const engineering=layout.constraints?.engineeringSlots;
  return !engineering||engineering.includes(slot)===(kind!=='rack');
}
