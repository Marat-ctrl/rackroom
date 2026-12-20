export function utilities(root){
 const wins=new Map();
 let layer=10;
 function open(key){
   const existing=wins.get(key);
   if(existing){existing.hidden=false;existing.style.zIndex=++layer;return}
   const notes=key==='notes',panel=document.createElement('section');
   panel.className='os-tool';
   panel.style.left=notes?'6%':'38%';
   panel.style.top=notes?'9%':'15%';
   panel.style.zIndex=++layer;
   panel.innerHTML='<header><strong>'+(notes?'Заметки':'Калькулятор')+'</strong><button title="Свернуть">—</button><button title="Закрыть">×</button></header>'+
     (notes?'<textarea maxlength="50000" placeholder="Планы, цены и расчёты…" aria-label="Текст заметки"></textarea><small></small>':
     '<output>0</output><div>'+['C','⌫','%','÷',7,8,9,'×',4,5,6,'−',1,2,3,'+',0,'.','±','='].map(x=>'<button>'+x+'</button>').join('')+'</div>');
   root.append(panel);wins.set(key,panel);
   const head=panel.firstElementChild;
   head.children[1].onclick=()=>panel.hidden=true;
   head.children[2].onclick=()=>{wins.delete(key);panel.remove()};
   panel.onpointerdown=()=>panel.style.zIndex=++layer;
   head.onpointerdown=e=>{
     if(e.target.closest('button'))return;
     const x=e.clientX-panel.offsetLeft,y=e.clientY-panel.offsetTop;
     head.setPointerCapture(e.pointerId);
     head.onpointermove=m=>{
       panel.style.left=Math.max(0,Math.min(root.clientWidth-panel.offsetWidth,m.clientX-x))+'px';
       panel.style.top=Math.max(0,Math.min(root.clientHeight-panel.offsetHeight,m.clientY-y))+'px';
     };
     head.onlostpointercapture=()=>head.onpointermove=null;
   };
   if(notes){
     const area=panel.querySelector('textarea'),status=panel.querySelector('small');
     try{area.value=localStorage.getItem('rackos.note')||''}catch{}
     area.oninput=()=>{try{localStorage.setItem('rackos.note',area.value);status.textContent='Сохранено на этом компьютере'}catch{status.textContent='Не удалось сохранить'}};
     area.focus();
   }else{
     let a=0,op='',fresh=true;
     const out=panel.querySelector('output');
     panel.querySelector('div').onclick=e=>{
       if(e.target.tagName!=='BUTTON')return;
       const k=e.target.textContent,n=Number(out.value);
       if(k==='C'||!Number.isFinite(n)){out.value='0';a=0;op='';fresh=true;return}
       if(/[0-9.]/.test(k)){
         let t=fresh?'0':out.value;fresh=false;
         if(k==='.'&&t.includes('.'))return;
         if(t.length<15)out.value=(t==='0'&&k!=='.'?'':t)+k;
       }else if(k==='⌫')out.value=out.value.slice(0,-1).replace(/^-$|^$/,'0');
       else if(k==='±'||k==='%')out.value=String(k==='±'?-n:n/100);
       else{
         if(!fresh||!op)a=({'+':a+n,'−':a-n,'×':a*n,'÷':a/n})[op]??n;
         out.value=Number.isFinite(a)?String(+a.toPrecision(12)):'Ошибка';
         op=k==='='?'':k;fresh=true;
       }
     };
   }
 }
 return {open,clear(){wins.clear();root.replaceChildren()}};
}
