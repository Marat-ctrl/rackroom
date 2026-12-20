const template=document.createElement('template');
const previous=new WeakMap();

function key(node){
  if(node.nodeType!==1)return null;
  if(node.id)return 'id:'+node.id;
  for(const name of ['data-slot','data-yard-slot','data-u','data-room','data-gpu','data-lease-gpu']){
    if(node.hasAttribute(name))return name+':'+node.getAttribute(name);
  }
  if(node.dataset?.netPage)return 'page:'+node.dataset.netPage;
  if(node.dataset?.netAction){
    const attrs=node.dataset;
    const named=node.matches('form')?node.querySelector('input[type=hidden][name=account], input[type=hidden][name=id],input[type=hidden][name=amount]')?.value:null;
    return 'net:'+attrs.netAction+':'+(attrs.store??'')+':'+(attrs.id??named??attrs.page??'');
  }
  return node.hasAttribute('data-action')?'action:'+node.getAttribute('data-action')+':'+(node.getAttribute('data-key')||''):null;
}
function patchNode(target,source,keepDraft){
  if(target.nodeType===3){
    if(target.data!==source.data)target.data=source.data;
    return;
  }
  if(target.nodeType!==1)return;
  const isDraft=keepDraft&&Boolean(target.name)&&target.name===source.name;
  let draft;
  if(isDraft&&target.tagName==='SELECT'){
    const selected=[...target.options].find(x=>x.defaultSelected&&!x.disabled)??[...target.options].find(x=>!x.disabled);
    if(selected&&target.value!==selected.value)draft=target.value;
  }
  if(isDraft&&target.tagName==='INPUT'&&target.type===source.type&&target.type!=='hidden'){
    if(['checkbox','radio'].includes(target.type)){
      if(target.checked!==target.defaultChecked)draft=target.checked;
    }else if(target.value!==target.defaultValue)draft=target.value;
  }
  if(isDraft&&target.tagName==='TEXTAREA'&&target.value!==target.defaultValue)draft=target.value;
  for(const attr of [...target.attributes])if(!(target.tagName==='DETAILS'&&attr.name==='open')&&!source.hasAttribute(attr.name))target.removeAttribute(attr.name);
  for(const attr of source.attributes)if(target.getAttribute(attr.name)!==attr.value)target.setAttribute(attr.name,attr.value);
  for(let i=0;i<source.childNodes.length;i++){
    const expected=source.childNodes[i], current=target.childNodes[i];
    if(!current){target.append(expected.cloneNode(true));continue;}
    const match=current.nodeName===expected.nodeName&&key(current)===key(expected);
    if(match)patchNode(current,expected,keepDraft);
    else target.replaceChild(expected.cloneNode(true),current);
  }
  while(target.childNodes.length>source.childNodes.length)target.lastChild.remove();
  if(target.tagName==='SELECT'){
    const value=typeof draft==='string'&&[...target.options].some(o=>o.value===draft&&!o.disabled)?draft:source.value;
    if(target.value!==value)target.value=value;
  }
  if(target.tagName==='TEXTAREA'&&typeof draft==='string'&&target.value!==draft)target.value=draft;
  if(target.tagName==='INPUT'){
    if(target.type==='checkbox'||target.type==='radio'){const check=typeof draft==='boolean'?draft:source.checked;if(target.checked!==check)target.checked=check;}
    if(['number','text','search'].includes(target.type)&&document.activeElement!==target){const value=typeof draft==='string'?draft:source.value;if(target.value!==value)target.value=value;}
  }
}

export function paint(element,html,{keepDraft=false}={}){
  if(previous.get(element)===html)return;
  previous.set(element,html);
  template.innerHTML=html;
  const container=element.cloneNode(false);
  container.append(template.content.cloneNode(true));
  patchNode(element,container,keepDraft);
}
