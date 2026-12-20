import * as THREE from 'three';

// Static occupancy in room coordinates. Rebuild only when the layout changes.
// Two mip levels give soft contact shading without a second scene render.
const width=128,height=48,depth=128;
export function lightField(){
  const data=new Uint8Array(width*height*depth);
  const texture=new THREE.Data3DTexture(data,width,height,depth);
  texture.format=THREE.RedFormat;
  texture.generateMipmaps=true;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
  texture.unpackAlignment=1;
  const scale=new THREE.Vector3();
  const matrix=new THREE.Matrix4(),inverse=new THREE.Matrix4();
  const coord=new THREE.Vector3();
  const unit=new THREE.Box3(new THREE.Vector3(-.5,-.5,-.5),new THREE.Vector3(.5,.5,.5));
  const bounds=new THREE.Box3();
  function rebuild(w,d,layers){
    scale.set(1/(w+1),1/4,1/(d+1));
    data.fill(0);
    const sx=(w+1)/width,sy=4/height,sz=(d+1)/depth;
    for(const layer of layers){
      if(!layer)continue;
      layer.updateMatrixWorld(true);
      layer.traverse(mesh=>{
        if(!mesh.isInstancedMesh||!mesh.material.isMeshStandardMaterial||mesh.material.transparent)return;
        for(let i=0;i<mesh.count;i++){
          mesh.getMatrixAt(i,matrix);
          matrix.premultiply(mesh.matrixWorld);
          bounds.copy(unit).applyMatrix4(matrix);
          const {min,max}=bounds;
          if(max.y<.085||max.x-min.x<.025||max.z-min.z<.025||max.y-min.y<.028)continue;
          const x0=Math.max(0,Math.floor(min.x/sx+width/2)),x1=Math.min(width,Math.ceil(max.x/sx+width/2));
          const y0=Math.max(0,Math.floor(min.y/sy)),y1=Math.min(height,Math.ceil(max.y/sy));
          const z0=Math.max(0,Math.floor(min.z/sz+depth/2)),z1=Math.min(depth,Math.ceil(max.z/sz+depth/2));
          inverse.copy(matrix).invert();
          const e=inverse.elements;
          const margin=j=>.5+.34*(Math.abs(e[j])*sx+Math.abs(e[j+4])*sy+Math.abs(e[j+8])*sz);
          const a=margin(0),b=margin(1),c=margin(2);
          for(let z=z0;z<z1;z++)for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
            coord.set((x+.5-width/2)*sx,(y+.5)*sy,(z+.5-depth/2)*sz).applyMatrix4(inverse);
            if(Math.abs(coord.x)<a&&Math.abs(coord.y)<b&&Math.abs(coord.z)<c)data[(z*height+y)*width+x]=255;
          }
        }
      });
    }
    texture.needsUpdate=true;
  }
  return {texture,scale,rebuild,dispose:()=>texture.dispose()};
}
