const shapes={
 desktop:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10M3 12l9 5 9-5',
 control:'M2 4h20v14H2z M8 22h8m-4-4v4M5 12h3l2-5 4 8 2-5h3',
 notes:'M5 3h14v18H5z M3 7h4m-4 5h4m-4 5h4m3-10h6m-6 5h6m-6 5h4',
 calc:'M5 2h14v20H5z M8 5h8v4H8z M8 13h.2m3.8 0h.2m3.8 0h.2M8 17h.2m3.8 0h.2m3.8 0h.2',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6M7 10a3 3 0 0 1 3-3',
 tube:'M2 5h20v14H2z M10 9l5 3-5 3z M6 5v14m12-14v14',
 home:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0zM2 12h20M12 2q-9 10 0 20 9-10 0-20z',
 retail:'M4 8h16l1 13H3z M8 10V6a4 4 0 0 1 8 0v4',
 delivery:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10M7.5 4.5l9 5V13',
 bank:'M2 8l10-6 10 6z M5 11v7m5-7v7m4-7v7m5-7v7M2 21h20',
 inbox:'M2 5h20v14H2z M2 6l10 8L22 6M2 19l7-7m6 0 7 7',
 news:'M3 3h15v16a2 2 0 0 0 4 0V8h-4M3 3v16a2 2 0 0 0 2 2h15M6 7h9M6 11h4v5H6zm7 0h2m-2 5h2',
 wiki:'M12 6Q7 3 2 5v15q5-2 10 0 5-2 10 0V5q-5-2-10 1v14M5 9h4m6 0h4',
 bench:'M3 18a10 10 0 1 1 18 0H3zM12 15l5-6M6 12h1m5-5v1',
 upgrade:'M3 3v18h18M6 16l5-6 3 3 7-9m-6 0h6v6',
 providers:'M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0M8 16a6 6 0 0 1 8 0M11 20a1 1 0 1 1 2 0 1 1 0 1 1-2 0',
 workbench:'M5 5h14v14H5zM9 9h6v6H9zM8 2v3m8-3v3M8 19v3m8-3v3M2 8h3m-3 8h3m14-8h3m-3 8h3',
 rent:'M3 3h18v7H3zM3 14h18v7H3zM6 7h1m-1 11h1',
 models:'M12 3l9 6-4 11H7L3 9zM3 9l14 11-5-17-5 17L21 9z',
 exit:'M12 2v10M6 5a9 9 0 1 0 12 0',
 build:'M3 21h18M6 21V3h4v18M3 7h18l-3-4H6M18 7v7h-3',
};
const alias={resume:'home',coinDesk:'bank',finance:'upgrade',system:'bench',shop:'control',business:'bank'};
export function icon(id){
 const body=id==='youtube'?'<rect x="1" y="4" width="22" height="16" rx="5" fill="#ff1939"/><path fill="white" d="M10 8l6 4-6 4z"/>':
 id==='google'?'<g fill="none" stroke-width="4"><path stroke="#4285f4" d="M12 12h9q0 5-4 7.5"/><path stroke="#34a853" d="M17 19.5A9 9 0 0 1 4 16"/><path stroke="#fbbc04" d="M4 16a9 9 0 0 1 0-8"/><path stroke="#ea4335" d="M4 8a9 9 0 0 1 14-3"/></g>':
 '<path d="'+shapes[alias[id]||id]+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
 return '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">'+body+'</svg>';
}
export function decorate(container){
 for(const b of container.querySelectorAll('button[data-os],button[data-tab],button[data-net-action=netClose]')){
   if(b.querySelector('svg'))continue;
   const key=b.dataset.os||b.dataset.tab||'exit';
   if(!shapes[alias[key]||key]&&!['google','youtube'].includes(key))continue;
   if(b.textContent==='⏻'||b.textContent==='±'){b.setAttribute('aria-label',key==='calc'?'Калькулятор':'Выйти из RackOS');b.textContent=''}
   b.insertAdjacentHTML('afterbegin',icon(key));
 }
}
