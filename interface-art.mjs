const hardware=['gpu','cpu','ram','drive','board','psu','cooling','link','case'];
const sites=['retail','used','wholesale','bank','delivery','models'];
const services=['providers','wiki','inbox','news'];
const layouts={hardware:[3,3],sites:[2,3],services:[2,2]};
const tile=(items,key)=>{
  const at=items.indexOf(key);return at<0?null:at;
};
export function categoryShortcut(key){return hardware.includes(key)?key:null;}
export function partTile(part){
  if(!part||part.id?.startsWith('placement-'))return null;
  if(part.category==='case'&&(part.rack||part.sizeU>0)||part.category==='link'&&part.role==='storage'||
    part.category==='drive'&&['m2','m.2'].includes(part.formFactor)||
    part.category==='cooling'&&part.radiatorMm>0||part.category==='psu'&&part.redundant)return null;
  return tile(hardware,part.category);
}
export const siteTile=key=>tile(sites,key);
export const serviceTile=key=>tile(services,key);
export function atlasTile(sheet,index){
  if(!Object.hasOwn(layouts,sheet)||!Number.isInteger(index)||index<0||index>=layouts[sheet][0]*layouts[sheet][1])return null;
  const [cols,rows]=layouts[sheet];
  return {x:index%cols*100/(cols-1),y:Math.floor(index/cols)*100/(rows-1),scaleX:100*cols,scaleY:100*rows};
}
export function atlasCss(sheet,bytes){
  if(!Object.hasOwn(layouts,sheet))throw Error('Неизвестный набор иллюстраций.');
  if(bytes.length>190000||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)
    throw Error('Атлас интерфейса должен быть JPEG не больше 190 КБ.');
  return ':root{--'+sheet+'-art:url(data:image/jpeg;base64,'+bytes.toString('base64')+')}'+
    '.art-atlas[data-sheet="'+sheet+'"] .art-fallback{visibility:hidden}';
}
