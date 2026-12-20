let menu;
let consent;
let isInstalled=false;
let optionSeries=0;

function element(tag,className,caption){
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(caption!==undefined)node.textContent=caption;
  return node;
}

function sourceSelect(target){
  if(!(target instanceof Element))return null;
  const control=target.closest('select');
  return control&&!control.matches(':disabled,[multiple]')&&control.size<=1?control:null;
}

function placeList(){
  if(!menu)return;
  const {source,list,owner}=menu;
  if(!source.isConnected||(owner&&!owner.open)){closeList();return;}
  const bounds=source.getBoundingClientRect();
  const inset=10, gap=5;
  const viewport=document.documentElement;
  const width=Math.min(viewport.clientWidth-2*inset,Math.max(bounds.width,menu.hasHints?286:180));
  if(!bounds.width||bounds.bottom<0||bounds.top>viewport.clientHeight){closeList();return;}
  const topSpace=bounds.top-gap-inset;
  const bottomSpace=viewport.clientHeight-bounds.bottom-gap-inset;
  const naturalHeight=Math.min(list.scrollHeight+2,320);
  const isAbove=bottomSpace<naturalHeight&&topSpace>bottomSpace;
  const available=isAbove?topSpace:bottomSpace;
  const height=Math.min(naturalHeight,available);
  if(height<24){closeList();return;}
  Object.assign(list.style,{
    width:width+'px',
    maxHeight:height+'px',
    left:Math.max(inset,Math.min(bounds.left,viewport.clientWidth-width-inset))+'px',
    top:(isAbove?bounds.top-gap-height:bounds.bottom+gap)+'px'
  });
}

function closeList({restore=false}={}){
  if(!menu)return;
  const {list,source,observer}=menu;
  menu=null;
  observer.disconnect();
  list.remove();
  source.removeAttribute('aria-controls');
  source.removeAttribute('aria-expanded');
  if(restore&&source.isConnected)source.focus({preventScroll:true});
}

function optionIsDisabled(option){
  return option.matches(':disabled')||option.hidden||!!option.closest('optgroup[hidden]');
}

function setActive(index){
  if(!menu||index<0||!menu.rows[index])return;
  const {rows,list}=menu;
  rows[menu.active]?.removeAttribute('data-active');
  const row=rows[index];
  menu.active=index;
  row.dataset.active='';
  list.setAttribute('aria-activedescendant',row.id);
  const rowRect=row.getBoundingClientRect(),listRect=list.getBoundingClientRect();
  if(rowRect.bottom>listRect.bottom)list.scrollTop+=rowRect.bottom-listRect.bottom+5;
  if(rowRect.top<listRect.top)list.scrollTop+=rowRect.top-listRect.top-5;
}

function selectOption(index){
  const {source}=menu;
  const chosen=source.options[index];
  if(!chosen||optionIsDisabled(chosen))return;
  const changed=index!==source.selectedIndex;
  closeList({restore:true});
  if(changed){
    source.selectedIndex=index;
    source.dispatchEvent(new Event('input',{bubbles:true}));
    source.dispatchEvent(new Event('change',{bubbles:true}));
  }
}

function openList(source){
  closeList();
  if(!source.options.length)return;
  const owner=source.closest('dialog[open]');
  const list=element('div','game-select-list');
  const id='game-select-'+(++optionSeries);
  list.id=id;
  list.tabIndex=-1;
  list.setAttribute('role','listbox');
  list.setAttribute('aria-label',source.getAttribute('aria-label')||source.labels?.[0]?.querySelector('span')?.textContent?.trim()||source.labels?.[0]?.firstChild?.textContent?.trim()||'Варианты');
  if(typeof list.showPopover==='function')list.setAttribute('popover','manual');
  const rows=[...source.options].map((option,index)=>{
    if(option.hidden||option.closest('optgroup[hidden]'))return null;
    const row=element('div','game-select-option');
    row.id=id+'-'+index;
    row.dataset.optionIndex=index;
    row.setAttribute('role','option');
    row.setAttribute('aria-selected',String(index===source.selectedIndex));
    if(optionIsDisabled(option))row.setAttribute('aria-disabled','true');
    const words=element('span','game-select-words');
    words.append(element('span','',option.label));
    if(option.dataset.hint)words.append(element('small','',option.dataset.hint));
    row.append(words,element('span','game-select-mark'));
    list.append(row);
    return row;
  });
  const observer=new MutationObserver(changes=>{
    if(!source.isConnected||(owner&&!owner.open)){closeList();return;}
    if(changes.some(change=>change.target===source||source.contains(change.target))){
      if(changes.some(change=>change.type!=='attributes'||!['aria-controls','aria-expanded'].includes(change.attributeName)))closeList({restore:true});
      else markOpen(source,list);
    }
  });
  menu={source,owner,list,rows,observer,active:-1,hasHints:!!source.querySelector('option[data-hint]'),typed:'',typedAt:0};
  const host=owner||document.body;
  host.append(list);
  if(list.hasAttribute('popover'))list.showPopover();
  markOpen(source,list);
  observer.observe(host,{childList:true,subtree:true});
  observer.observe(source,{attributes:true,childList:true,characterData:true,subtree:true});
  if(owner)observer.observe(owner,{attributes:true,attributeFilter:['open'],childList:true,subtree:true});
  placeList();
  if(!menu)return;
  const index=optionIsDisabled(source.options[source.selectedIndex]??source.options[0])||source.selectedIndex<0
    ?[...source.options].findIndex(option=>!optionIsDisabled(option)):source.selectedIndex;
  setActive(index);
  list.focus({preventScroll:true});
}

function markOpen(source,list){
  if(source.getAttribute('aria-controls')!==list.id)source.setAttribute('aria-controls',list.id);
  if(source.getAttribute('aria-expanded')!=='true')source.setAttribute('aria-expanded','true');
}

function seekKey(event){
  const {source,active}=menu;
  const options=[...source.options];
  const indices=options.map((option,index)=>optionIsDisabled(option)?-1:index).filter(index=>index!==-1);
  if(!indices.length)return;
  if(event.key==='Home')setActive(indices[0]);
  else if(event.key==='End')setActive(indices.at(-1));
  else if(['ArrowDown','ArrowUp','PageDown','PageUp'].includes(event.key)){
    const direction=event.key.endsWith('Down')?1:-1;
    const stride=event.key.startsWith('Page')?7:1;
    const next=indices.indexOf(active)+direction*stride;
    setActive(indices[Math.max(0,Math.min(indices.length-1,next))]);
  }else if(event.key==='Enter'||event.key===' '){if(!event.repeat)selectOption(active);}
  else if(event.key.length===1&&!event.ctrlKey&&!event.metaKey&&!event.altKey){
    const now=performance.now();
    const letter=event.key.toLocaleLowerCase();
    const typed=now-menu.typedAt<650?menu.typed+letter:letter;
    const search=typed.length>1&&[...typed].every(character=>character===letter)?letter:typed;
    menu.typed=typed;
    menu.typedAt=now;
    const start=indices.indexOf(active)+(search.length===1?1:0);
    const order=indices.slice(start).concat(indices.slice(0,start));
    const match=order.find(index=>options[index].label.trim().toLocaleLowerCase().startsWith(search));
    if(match!==undefined)setActive(match);
  }
}

export function installGameControls(){
  if(isInstalled)return;
  isInstalled=true;
  document.documentElement.classList.add('game-controls');
  document.addEventListener('pointerdown',event=>{
    if(menu&&!menu.list.contains(event.target)&&event.target!==menu.source)closeList();
    const source=sourceSelect(event.target);
    if(!source||event.button!==0)return;
    event.preventDefault();
    source.focus({preventScroll:true});
    if(menu?.source===source)closeList({restore:true});
    else openList(source);
  },true);
  document.addEventListener('mousedown',event=>{
    if(sourceSelect(event.target)&&event.button===0)event.preventDefault();
  },true);
  document.addEventListener('click',event=>{
    const row=event.target.closest('.game-select-option');
    if(menu&&row&&menu.list.contains(row)){selectOption(Number(row.dataset.optionIndex));return;}
    const source=sourceSelect(event.target);
    if(!source)return;
    event.preventDefault();
    if(event.detail===0&&menu?.source!==source)openList(source);
  },true);
  window.addEventListener('keydown',event=>{
    if(consent){if(!consent.contains(event.target))event.preventDefault();return;}
    if(menu){
      event.stopImmediatePropagation();
      if(event.key==='Tab'){closeList({restore:true});return;}
      event.preventDefault();
      if(event.key==='Escape')closeList({restore:true});
      else seekKey(event);
      return;
    }
    const source=sourceSelect(event.target);
    if(!source||event.ctrlKey||event.metaKey||!['ArrowDown','ArrowUp','Enter',' ','Home','End','F4'].includes(event.key))return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if(!event.repeat)openList(source);
  },true);
  document.addEventListener('focusin',event=>{
    if(menu&&event.target!==menu.source&&!menu.list.contains(event.target))closeList();
  });
  document.addEventListener('scroll',event=>{
    if(menu&&event.target!==menu.list)placeList();
  },true);
  window.addEventListener('resize',placeList);
}

export function confirmGame(message,{title='Подтверждение',approve='Подтвердить',cancel='Отмена',danger=false}={}){
  if(consent)return Promise.resolve(false);
  closeList({restore:true});
  const previousFocus=document.activeElement;
  const prompt=element('dialog','game-confirm');
  const heading=element('h2','',title);
  const copy=element('p','',message);
  heading.id='game-confirm-title';
  copy.id='game-confirm-description';
  prompt.setAttribute('aria-labelledby',heading.id);
  prompt.setAttribute('aria-describedby',copy.id);
  const actions=element('div','game-confirm-actions');
  const reject=element('button','',cancel), accept=element('button',danger?'game-confirm-danger':'primary',approve);
  reject.type=accept.type='button';
  actions.append(reject,accept);
  prompt.append(heading,copy,actions);
  document.body.append(prompt);
  consent=prompt;
  return new Promise(resolve=>{
    function finish(approved){
      if(consent!==prompt)return;
      consent=null;
      prompt.close();
      prompt.remove();
      if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
      resolve(approved);
    }
    reject.addEventListener('click',()=>finish(false));
    accept.addEventListener('click',()=>finish(true));
    prompt.addEventListener('cancel',event=>{event.preventDefault();finish(false);});
    prompt.addEventListener('close',()=>finish(false));
    prompt.addEventListener('keydown',event=>event.stopPropagation());
    prompt.showModal();
    reject.focus({preventScroll:true});
  });
}
