// Local fan plane is XY. A single instanced geometry contains all nine swept blades.
import {BufferGeometry,Float32BufferAttribute} from 'three';
export function rotorGeometry(){
  const points=[],indices=[];
  for(let n=0;n<9;n++){
    for(let i=0;i<=6;i++){
      const u=i/6,r=.119+.365*u,mid=n*Math.PI*2/9+.56*u*u;
      for(const edge of [-1,1]){
        const angle=mid+edge*(.31-.10*u);
        const index=points.length/3;
        points.push(r*Math.cos(angle),r*Math.sin(angle),edge*(.025-.012*u)+.014*Math.sin(Math.PI*u));
        if(i&&edge===1)indices.push(index-3,index-1,index,index-3,index,index-2);
      }
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(points,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
}

export function towerCooling(b,x,z,running){
  const y=1.105,cz=z+.044;
  for(let i=0;i<15;i++)b.surface('brushed',0x9aa4aa,x-.049+i*.005,y,cz,.002,.135,.124);
  for(const dz of [-.042,-.014,.014,.042]){
    b.tube?.('brushed',0xbc7546,.008,x-.06,y-.057,cz+dz,x+.032,y-.057,cz+dz);
    b.disk(0xcd9162,x+.028,y-.057,cz+dz,.009,.008,.009,0,0,Math.PI/2);
  }
  b.surface('plastic',0x232b32,x+.036,y,cz,.019,.133,.133);
  b.disk(running?0x5dc3bc:0x576267,x+.047,y,cz,.128,.005,.128,0,0,Math.PI/2);
  b.disk(0x10161c,x+.05,y,cz,.119,.004,.119,0,0,Math.PI/2);
  b.rotor?.(0x697b83,x+.057,y,cz,.117,.117,.117,0,Math.PI/2);
  b.disk(0x394149,x+.058,y,cz,.036,.015,.036,0,0,Math.PI/2);
  b.disk(0xc2c9c6,x+.067,y,cz,.018,.003,.018,0,0,Math.PI/2);
  for(const dy of [-.058,.058])for(const dz of [-.058,.058])
    b.disk(0xbfc7c8,x+.047,y+dy,cz+dz,.008,.005,.008,0,0,Math.PI/2);
}

export function rearPanel(b,x,z){
  const back=z-.296;
  for(const y of [1.053,1.083,1.113,1.143]){
    b.surface('brushed',0xb8bec0,x-.083,y,back,.043,.023,.011);
    b.surface('rubber',0x0e141b,x-.083,y,back-.006,.034,.016,.004);
    b.surface('plastic',y>1.10?0x276bb6:0x767f80,x-.083,y+.003,back-.009,.031,.005,.003);
  }
  for(let i=0;i<3;i++){
    const px=x-.067+i*.066;
    b.surface('brushed',0xb6bcbf,px,.954,back,.051,.021,.012);
    b.surface('rubber',0x11181d,px,.954,back-.008,.043,.014,.006);
  }
  b.surface('powder',0x272d32,x,.843,back,.241,.102,.021);
  b.surface('grille',0x101518,x-.044,.843,back-.014,.135,.085,.01);
  b.surface('rubber',0x090e11,x+.067,.85,back-.018,.065,.049,.024);
  b.surface('plastic',0x41484d,x+.067,.85,back-.032,.048,.031,.008);
  for(const side of [-1,1])for(const y of [.805,1.226])
    b.disk(0x909799,x+side*.144,y,z-.264,.016,.012,.016,Math.PI/2);
}
