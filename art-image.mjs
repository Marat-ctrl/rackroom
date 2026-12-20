import {partArtwork} from './part-art.mjs';
import {siteArtwork} from './site-art.mjs';
import {atlasTile,partTile,siteTile,serviceTile,categoryShortcut} from './interface-art.mjs';

const parts=new Map(), sites=new Map();
const image=(className,svg,width,height,lazy=false)=>'<img class="'+className+'" alt="" width="'+width+'" height="'+height+'" decoding="async"'+
  (lazy?' loading="lazy"':'')+' src="data:image/svg+xml,'+encodeURIComponent(svg).replace(/'/g,'%27')+'">';
function atlas(sheet,index,cls,fallback=''){
  const tile=atlasTile(sheet,index);
  return tile?'<span class="art-atlas '+cls+'" aria-hidden="true" data-sheet="'+sheet+'" data-tile="'+index+
    '" style="--art-pos:'+tile.x+'% '+tile.y+'%;--art-size:'+tile.scaleX+'% '+tile.scaleY+
    '%">'+fallback+'<span class="art-cell"></span></span>':fallback;
}
export function partImage(part){
  if(parts.has(part.id))return parts.get(part.id);
  const rendered=image('part-art',partArtwork(part),250,134,true);
  if(parts.size>=128)parts.delete(parts.keys().next().value);
  parts.set(part.id,rendered);
  return rendered;
}
export function categoryImage(category){
  if(!categoryShortcut(category))return '';
  return atlas('hardware',partTile({category}),'art-category');
}
export function siteImage(kind,{siteBrowser=false}={}){
  const key=kind==='home'&&siteBrowser?'internet-home':kind;
  if(sites.has(key))return sites.get(key);
  const generated=siteTile(key==='internet-home'?'models':kind==='bench'?'used':kind), service=serviceTile(kind);
  const fallback=image('site-art'+(generated===null&&service===null?'':' art-fallback'),siteArtwork(kind),800,220,true);
  const rendered=generated!==null?atlas('sites',generated,'art-venue',fallback):atlas('services',service,'art-venue',fallback);
  sites.set(key,rendered);
  return rendered;
}
