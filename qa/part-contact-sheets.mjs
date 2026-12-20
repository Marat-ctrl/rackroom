import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {partsList,partCategories} from '../parts-catalog.mjs';
import {partArtwork,partGeometryKey} from '../part-art.mjs';

const [folder='docs/hardware-contact',selection='all',mode='sample']=process.argv.slice(2);
const categories=selection==='all'?partCategories:selection.split(',');
if(categories.some(category=>!partCategories.includes(category))||!['sample','full'].includes(mode))
  throw Error('Usage: node qa/part-contact-sheets.mjs OUTPUT [all|gpu,cpu,...] [sample|full]');
const out=resolve(folder);
await mkdir(out,{recursive:true});
const escape=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const manifest=[];
for(const category of categories){
  const stock=partsList.filter(part=>part.category===category), seen=new Map(), collisions=[];
  for(const part of stock){
    const key=partGeometryKey(part);
    if(seen.has(key))collisions.push([seen.get(key),part.id]);
    seen.set(key,part.id);
  }
  const sample=stock.length<=18?stock:[stock[0],stock[1],...Array.from({length:8},(_,i)=>{
    const at=Math.min(stock.length-2,Math.floor((i+.5)*(stock.length-3)/8)+1);
    return stock.slice(at,at+2);
  }).flat()];
  const items=mode==='full'?stock:sample,pageSize=mode==='full'?42:18;
  const pages=Array.from({length:Math.ceil(items.length/pageSize)},(_,i)=>items.slice(i*pageSize,(i+1)*pageSize));
  for(let i=0;i<pages.length;i++){
    const name=category+(pages.length>1?'-'+(i+1):'')+'.html';
    await writeFile(join(out,name),'<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Rackroom · '+category+'</title>'+
      '<style>body{margin:0;padding:24px;color:#e5e9ec;background:#13191f;font:14px system-ui}header{margin-bottom:20px}h1{margin:.25rem 0}main{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}figure{margin:0;min-width:0;background:#1f272f;border-radius:8px;overflow:hidden}svg{display:block;width:100%;height:auto}figcaption{padding:8px}small{display:block;color:#a6b0bd}</style>'+
      '<header><small>RACKROOM · КАТАЛОГ · '+(mode==='full'?'ПОЛНЫЙ ЛИСТ':'ВЫБОРКА СОСЕДНИХ ПОЗИЦИЙ')+'</small><h1>'+category+'</h1><span>'+stock.length+' позиций · страница '+(i+1)+'/'+pages.length+'</span></header><main>'+
      pages[i].map(part=>'<figure data-part="'+escape(part.id)+'">'+partArtwork(part,{title:true})+'<figcaption>'+escape(part.name)+'<small>'+escape(part.id)+'</small></figcaption></figure>').join('')+'</main></html>');
  }
  manifest.push({category,parts:stock.length,uniqueGeometry:seen.size,collisions,pages:pages.length,illustrated:items.length});
}
await writeFile(join(out,'manifest.json'),JSON.stringify({mode,categories:manifest},null,2)+'\n');
console.log(JSON.stringify(manifest.map(({category,parts,uniqueGeometry})=>[category,parts,uniqueGeometry])));
