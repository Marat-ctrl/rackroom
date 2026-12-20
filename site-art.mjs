const stroke='#13252d';
const box=(x,y,w,h,fill,op=1,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" opacity="'+op+'"/>';
const ellipse=(x,y,rx,ry,fill,op=1)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+fill+'" opacity="'+op+'"/>';
const path=(d,fill,color='none',weight=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+color+'" stroke-width="'+weight+'" stroke-linecap="round" stroke-linejoin="round"/>';
const move=(x,y,scale,items)=>'<g transform="translate('+x+' '+y+') scale('+scale+')">'+items+'</g>';
const repeat=(n,make)=>Array.from({length:n},(_,i)=>make(i)).join('');
const whorl=(x,y,s)=>move(x,y,s,ellipse(0,0,38,38,'#1d3039')+ellipse(0,0,32,32,'#59717a')+
  repeat(7,i=>'<g transform="rotate('+i*360/7+')">'+path('M 2 -7 Q 6 -29 23 -16 C 21 -4 13 3 6 6 Z','#82949a')+'</g>')+
  ellipse(0,0,10,10,'#31434b')+ellipse(-1,-1,4,4,'#718b90'));
function gpu(x,y,s,finish='#bad1cb'){
  return move(x,y,s,ellipse(169,137,156,22,'#1b303a',.19)+path('M 12 30 L 229 9 L 303 40 L 301 104 L 76 129 L 10 92 Z','#263f44',stroke,1.3)+
    path('M 12 30 L 229 9 L 303 40 L 79 66 Z',finish,stroke,1.3)+path('M 79 66 L 303 40 L 301 104 L 76 129 Z','#49666d',stroke,1.2)+
    path('M 12 30 L 79 66 L 76 129 L 10 92 Z','#364f59',stroke)+path('M 12 35 L 79 71 L 300 44 M 82 121 L 296 98','none','#9bacaa',1.8)+
    '<g transform="translate(95 89) skewY(-6) scale(1 .72)">'+whorl(38,11,.78)+whorl(112,11,.78)+whorl(186,11,.78)+'</g>'+
    path('M 57 113 L 70 122 L 70 132 L 63 130 L 55 124 Z','#b49555')+
    repeat(8,i=>path('M '+(126+i*7)+' '+(29-i*.8)+' l 17 7','none','#526d6d',1.05)));
}
function rack(x,y,s,tint,front='#3f525a'){
  return move(x,y,s,ellipse(58,157,86,13,'#0c1820',.25)+path('M 6 13 L 44 0 L 119 14 L 83 30 Z',tint,stroke,1.3)+
    path('M 6 13 L 83 30 L 83 148 L 6 129 Z',front,stroke,1.3)+path('M 83 30 L 119 14 L 119 132 L 83 148 Z','#253940',stroke,1.3)+
    path('M 15 26 L 74 39 L 74 139 L 15 124 Z','#1c2b33',tint)+
    repeat(8,i=>path('M 19 '+(31+i*11)+' l 51 12 v 8 l -51 -12 Z',i%3===0?'#344d57':'#2b424a')+
    path('M 22 '+(36+i*11)+' l 22 5 m 13 3 l 9 2','none','#72898b',.85)+ellipse(66,47+i*11,1.5,1.1,i%3===0?'#ffd18d':'#9ed0af'))+
    repeat(8,i=>path('M 90 '+(37+i*12)+' l 21 -9','none','#567078',.8)));
}
function packageBox(x,y,s,palette='#ad8258'){
  return move(x,y,s,ellipse(58,95,72,11,'#17272d',.15)+path('M 0 18 L 46 0 L 106 21 L 61 43 Z','#ddc49b',stroke)+
    path('M 0 18 L 61 43 L 61 87 L 0 64 Z',palette,stroke)+path('M 61 43 L 106 21 L 106 65 L 61 87 Z','#9c775d',stroke)+
    path('M 26 8 L 85 31 L 86 55 L 78 59 L 78 36 L 19 12 Z','#f0d7a6')+
    path('M 6 32 L 26 39 L 26 54 L 6 47 Z','#e0d9c4')+
    repeat(4,i=>path('M '+(9+i*3)+' '+(37+i*1.1)+' v 6','none','#68716d',.7)));
}
function monitor(x,y,s){
  return move(x,y,s,ellipse(158,158,134,13,'#20343e',.19)+path('M 10 11 L 280 0 L 296 14 L 295 118 L 24 126 L 10 110 Z','#293c44',stroke,2)+
    path('M 24 22 L 279 12 L 280 110 L 24 118 Z','#18333f')+path('M 33 30 L 271 21 L 271 41 L 33 48 Z','#546c74')+
    repeat(3,i=>path('M '+(35+i*78)+' '+(58-i*2)+' l 66 -2 v 35 l -66 2 z',i===1?'#8a9b92':'#667e83')+
    path('M '+(39+i*78)+' '+(95-i*2)+' l 44 -1','none','#90a5a1',1.2))+
    path('M 139 121 V 143 L 103 150 L 171 154 L 200 145 L 161 141 V 120 Z','#374d56',stroke)+
    ellipse(288,109,2,2,'#9bceb9'));
}
function card(x,y,s,body,dark){
  return move(x,y,s,'<g transform="rotate(-12)">'+box(3,8,190,115,'#213139',.25,12)+box(0,0,190,115,body,1,12)+
    path('M 11 87 Q 106 86 183 22 V 104 Q 180 109 173 110 H 10 Z',dark)+box(19,31,34,27,'#c7b083',1,5)+
    path('M 20 40 H 50 M 20 48 H 50 M 33 33 V 55','none','#716b52',.8)+
    box(19,84,66,4,'#d9e3da',.7,1)+box(19,92,45,3,'#d9e3da',.4,1)+
    ellipse(161,90,12,12,'#cad9cb',.7)+ellipse(171,90,12,12,'#dce8df',.45)+'</g>');
}
function envelope(x,y,s,color='#e0dbc9'){
  return move(x,y,s,path('M 0 23 L 179 0 L 197 79 L 18 105 Z',color,stroke,1.3)+
    path('M 0 23 L 103 65 L 179 0 M 18 105 L 82 56 M 197 79 L 123 49','none','#7a8a82',1.2)+
    ellipse(106,63,12,11,'#879d85'));
}
function spark(){
  return path('M 485 128 L 535 128 L 555 107 L 606 117 L 657 77 L 702 86 L 763 32','none','#688b7a',2)+
    path('M 485 128 L 535 128 L 555 107 L 606 117 L 657 77 L 702 86 L 763 32 V 168 H 485 Z','#88a992')+
    repeat(7,i=>ellipse([485,535,555,606,657,702,763][i],[128,128,107,117,77,86,32][i],3.7,3.7,'#f3ead9'));
}
const art={
  home:()=>monitor(363,34,.97)+rack(686,64,.77,'#91a7a4')+rack(627,30,.69,'#9eb4b0')+packageBox(308,141,.58),
  retail:()=>gpu(365,24,1.10)+gpu(605,109,.56,'#b7bda9'),
  used:()=>path('M 315 151 L 652 85 L 817 140 L 480 206 Z','#e0c3a1','#977f68')+
    gpu(421,35,.91,'#b4ab96')+path('M 624 148 L 697 123 L 754 142 L 686 169 Z','#e8d8ae','#8c7661')+
    repeat(6,i=>path('M '+(655+i*4)+' '+(149+i*.9)+' l 35 -11','none','#9c8066',.72)),
  wholesale:()=>rack(570,35,1,'#a4b7aa')+rack(659,17,1.04,'#b4c3b0')+rack(732,52,.83,'#8ba69a')+
    packageBox(474,113,.83)+packageBox(391,143,.62)+packageBox(443,93,.59),
  delivery:()=>path('M 320 147 H 778 M 495 132 V 166 M 604 132 V 166 M 724 132 V 166','none','#738f8a',1.1)+
    packageBox(463,41,.96)+packageBox(572,59,.85)+packageBox(687,37,.98)+
    repeat(3,i=>ellipse(495+i*115,172,3,3,'#758984')),
  bank:()=>path('M 371 145 C 489 146 521 70 607 101 Q 683 123 814 48','none','#7b8d85',1.6)+
    card(553,68,1.08,'#52736a','#3e5e56')+card(428,96,.86,'#54646c','#3c535d')+
    repeat(5,i=>ellipse(737+i*10,147-i*13,1.8,1.8,'#718e84')),
  inbox:()=>envelope(515,55,1.18)+envelope(450,94,.85,'#d8c6a9')+envelope(623,91,.76,'#abc0bb'),
  news:()=>spark()+path('M 476 154 H 763 M 476 116 H 763 M 476 77 H 763','none','#f3ecd9',1)+
    gpu(324,78,.58,'#b7c8a9'),
  casino:()=>ellipse(614,153,167,24,'#312c3d',.18)+
    path('M 469 98 L 685 54 L 771 113 V 127 L 555 173 L 469 111 Z','#5d596b',stroke)+
    path('M 469 98 L 685 54 L 771 113 L 555 160 Z','#837b8b',stroke)+
    path('M 487 98 L 682 60 L 754 113 L 558 153 Z','#beafb8','#372f41')+
    path('M 492 99 L 586 80 L 651 128 L 558 148 Z','#a06d78','#593c55')+
    path('M 593 79 L 681 63 L 750 113 L 659 127 Z','#667899','#444d74')+
    repeat(4,i=>ellipse(632,122-i*5,24,10,'#67596e'))+ellipse(632,106,23,9,'#a696a1')+
    ellipse(632,106,14,6,'#7c6f83')+
    ellipse(707,108,12,6,'#d1c5c6')+ellipse(553,107,12,6,'#d1c5c6')
};
const palettes={
  home:['#adc0c2','#c6d1cc','#e2d7bc'],retail:['#b8cec9','#c9d6cb','#e3e1cb'],
  used:['#d6b69b','#e2c6a0','#ecddbe'],wholesale:['#acb8a5','#c1ccad','#e3dcb9'],
  delivery:['#b1c8c2','#cdd6c5','#efe0bf'],bank:['#afc3b8','#c7d4be','#e1e4c9'],
  inbox:['#b9c9c4','#d1d8c4','#e7dfbc'],news:['#b7cbb0','#ced7af','#ede6c6'],casino:['#afa6be','#c9becd','#ded3cc']
};
const cache=new Map();
export function siteArtwork(kind='home'){
  if(!Object.hasOwn(art,kind))kind='home';
  if(cache.has(kind))return cache.get(kind);
  const [base,warm,highlight]=palettes[kind];
  const floor=path('M 0 158 Q 228 154 380 139 Q 641 121 840 102 V 216 H 0 Z',warm)+
    path('M 0 188 Q 326 166 480 154 M 133 216 L 462 163 M 340 216 L 610 148 M 623 216 L 743 151','none',highlight,1);
  const dots=repeat(21,i=>repeat(3,j=>ellipse(30+i*14,154+j*11-(i%3)*1.3,.75,.75,'#344e56',.35)));
  const lines=path('M 41 34 H 262 M 41 38 H 106 M 41 103 H 268 M 268 103 L 280 91 V 54 M 41 103 V 119 H 59','none','#4d676a',.75)+
    repeat(5,i=>path('M '+(41+i*54)+' 107 v 5','none','#4d676a',.75));
  const image='<svg class="site-art site-art--'+kind+'" xmlns="http://www.w3.org/2000/svg" width="840" height="216" viewBox="0 0 840 216" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">'+
    box(0,0,840,216,base)+ellipse(558,126,356,124,warm,.6)+ellipse(659,16,316,61,highlight,.34)+floor+lines+dots+art[kind]()+'</svg>';
  cache.set(kind,image);
  return image;
}
