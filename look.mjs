import {lightField} from './room-light-field.mjs';
import * as THREE from 'three';

const surfaces = new Map();
const recipes = {
  powder:    {seed:62, grain:.034, bump:.023, rough:.69, spread:.12, metal:0, pixels:64},
  galvanized:{seed:15, grain:.052, bump:.014, rough:.46, spread:.17, metal:.79},
  brushed:   {seed:26, grain:.058, bump:.024, rough:.36, spread:.14, metal:.93},
  plastic:   {seed:17, grain:.014, bump:.005, rough:.45, spread:.044, metal:0, pixels:64},
  rubber:    {seed:42, grain:.048, bump:.030, rough:.92, spread:.08, metal:0, pixels:64},
  concrete:  {seed:31, grain:.18, bump:.061, rough:.76, spread:.19, metal:0},
  grille:    {seed:6,  grain:.022, bump:0, rough:.64, spread:.09, metal:.14, pixels:256},
  wood:      {seed:21, grain:.163, bump:.027, rough:.49, spread:.18, metal:0},
  cloth:     {seed:39, grain:.074, bump:.037, rough:.97, spread:.06, metal:0, pixels:64},
  cardboard: {seed:44, grain:.058, bump:.024, rough:.94, spread:.06, metal:0, pixels:64},
  'pbr-tile':{seed:55, grain:.064, bump:.021, rough:.48, spread:.11, metal:0},
  'tile-warm':{seed:56,grain:.077,bump:.039, rough:.66, spread:.09, metal:0},
  paint:     {seed:73, grain:.020, bump:.005, rough:.81, spread:.04, metal:0, pixels:64},
};

const finishes = {'wood-bench':'wood','brushed-handle':'brushed'};
const side = 128;
const turn = Math.PI * 2;
const mix = (a,b,t) => a+(b-a)*t;
const ease = t => t*t*(3-2*t);
const byte = value => Math.round(THREE.MathUtils.clamp(value,0,1)*255);
const fract = value => value-Math.floor(value);
function grain(x,y,seed) {
  let bits = Math.imul(x+seed,0x76121ace) ^ Math.imul(y+11,0x698c1af9);
  bits ^= bits >>> 16;
  bits = Math.imul(bits,0x7feb352d);
  bits ^= bits >>> 15;
  return (bits>>>0)/4294967296;
}

function noise(u,v,countX,countY,seed) {
  const x = u*countX, y = v*countY;
  const ix=Math.floor(x), iy=Math.floor(y);
  const sx=ease(x-ix), sy=ease(y-iy);
  const sample=(a,b)=>grain((a%countX+countX)%countX,(b%countY+countY)%countY,seed);
  return mix(mix(sample(ix,iy),sample(ix+1,iy),sx),mix(sample(ix,iy+1),sample(ix+1,iy+1),sx),sy);
}

function surfaceHeight(kind,u,v,x,y,seed) {
  const fine = grain(x,y,seed);
  const detail = noise(u,v,31,37,seed+7);
  const recess = noise(u,v,8,7,seed+13);
  const broad = noise(u,v,3,4,seed+17);
  if(kind==='wood'){
    const bend=.024*Math.sin(turn*v)+.010*Math.sin(turn*2*v);
    const long = noise(u+bend,v,54,4,seed);
    const pores=noise(u+bend*.32,v,96,6,seed+31);
    const annual=.5+.5*Math.sin(turn*(u*12+bend*19+noise(u,v,4,4,seed+5)*.81));
    return .57*long+.22*annual+.14*pores+.07*fine;
  }
  if(kind==='galvanized') {
    // Facets are zinc spangles, not parallel scratches.
    const cells=13,xu=u*cells,yv=v*cells,gx=Math.floor(xu),gy=Math.floor(yv);
    let first=Infinity,second=Infinity,facet=0;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const tx=(gx+i+cells)%cells,ty=(gy+j+cells)%cells;
      const dx=xu-(gx+i+.17+grain(tx,ty,seed+20)*.68);
      const dy=yv-(gy+j+.17+grain(tx,ty,seed+29)*.68);
      const d=dx*dx+dy*dy;
      if(d<first){second=first;first=d;facet=grain(tx,ty,seed+10);}
      else if(d<second)second=d;
    }
    const edge=THREE.MathUtils.clamp((second-first)*6,0,1);
    return .66*facet+.21*noise(u,v,24,20,seed+12)+.13*fine-.13*(1-edge);
  }
  if(kind==='brushed'){
    const lines=noise(u,v,6,104,seed);
    return .74*lines+.17*noise(u,v,12,30,seed+18)+.09*fine;
  }
  if(kind==='cloth'){
    const weave=(
      Math.sin(u*turn*22)*(.44+.38*Math.cos(v*turn*21))+
      Math.sin(v*turn*21)*(.44+.38*Math.cos(u*turn*22))
    );
    return .50+.21*weave+.18*(fine-.5);
  }
  if(kind==='concrete') {
    const pits=fine<.049 ? -.30 : 0;
    return .35*broad+.33*recess+.24*detail+.08*fine+pits;
  }
  if(kind==='cardboard') return .50*noise(u,v,67,13,seed)+.26*detail+.24*fine;
  if(kind==='pbr-tile'||kind==='tile-warm'){
    const fleck=fine>.955?.17:fine<.06?-.19:0;
    return .31*detail+.40*broad+.29*fine+fleck;
  }
  if(kind==='rubber') return .48*noise(u,v,64,69,seed)+.35*fine+.17*detail;
  return .54*fine+.27*detail+.19*recess;
}

function dataMap(channels,width,height,srgb=false) {
  const map=new THREE.DataTexture(channels,width,height,THREE.RGBAFormat,THREE.UnsignedByteType);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=4;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  if(srgb) map.colorSpace=THREE.SRGBColorSpace;
  map.needsUpdate=true;
  return map;
}

function touchWear(kind,u,v) {
  function patch(cx,cy,rx,ry) {
    const radius=Math.min(1,Math.hypot((u-cx)/rx,(v-cy)/ry));
    return 1-ease(radius);
  }
  if(kind==='wood-bench'){
    const contact=Math.max(patch(.66,.25,.19,.18),.7*patch(.36,.36,.13,.20));
    return contact*(.58+.42*noise(u,v,19,17,82));
  }
  if(kind==='brushed-handle') return patch(.5,.5,.38,.43);
  return 0;
}

function authoredMaps(kind,recipe) {
  const pattern=finishes[kind]??kind;
  const pixels=recipe.pixels??side;
  const height = new Float32Array(pixels*pixels);
  for(let y=0;y<pixels;y++) for(let x=0;x<pixels;x++){
    height[y*pixels+x]=surfaceHeight(pattern,x/pixels,y/pixels,x,y,recipe.seed);
  }
  const albedo = new Uint8Array(pixels*pixels*4);
  const physical = recipe.bump?new Uint8Array(albedo.length):null;
  const normal = recipe.bump&&pattern===kind?new Uint8Array(albedo.length):null;
  const at=(x,y)=>height[((y+pixels)%pixels)*pixels+(x+pixels)%pixels];
  for(let y=0;y<pixels;y++) for(let x=0;x<pixels;x++){
    const i = 4*(y*pixels+x);
    const h = at(x,y)-.5;
    const polish=touchWear(kind,x/pixels,y/pixels);
    if(normal){
      const dx = (at(x+1,y)-at(x-1,y))*recipe.bump*9;
      const dy = (at(x,y+1)-at(x,y-1))*recipe.bump*9;
      const length = Math.hypot(dx,dy,1);
      normal.set([byte(.5+dx/(2*length)),byte(.5+dy/(2*length)),byte(.5+.5/length),255],i);
    }
    const tint = byte(.945+h*recipe.grain*2.35+polish*.044);
    const rough = byte(recipe.rough+h*recipe.spread-polish*.14);
    physical?.set([255,rough,255,255],i);
    let alpha = 255;
    if(kind==='grille') {
      const row = Math.floor(y/8);
      const ox = fract((x+(row%2)*4)/8)-.5;
      const oy = fract(y/8)-.5;
      const edge = Math.hypot(ox,oy)-.365;
      alpha=byte(.5+edge*8);
    }
    albedo.set([tint,tint,tint,alpha],i);
  }
  return {
    map:dataMap(albedo,pixels,pixels,true),
    ...(physical?{roughnessMap:dataMap(physical,pixels,pixels),normalMap:normal?dataMap(normal,pixels,pixels):getSurface(pattern).normalMap}:{}),
  };
}

// Shared uniforms follow the active scene, including the Eco switch.
const roomUniforms={
  rrRoom:{value:0},rrScale:{value:new THREE.Vector3()},rrField:{value:null},
  rrQuality:{value:false}
};
const roomShader=/* glsl */`
uniform int rrRoom;
uniform bool rrQuality;
uniform highp sampler3D rrField;
uniform vec3 rrScale;

// Intersect the incoming key light with the window plane in world space.
// Soft penumbra grows with distance from the frame.
float rrWindow(vec3 p){
  if(rrRoom==2)return 1.0;
  bool home=rrRoom==0;
  float d=home?p.z+2.95:p.x+4.62;
  vec2 pane=home?vec2(p.x+.82-.38*d,p.y-1.97+.60*d)
                :vec2(p.z+.83-.39*d,p.y-1.58+.46*d);
  vec2 limit=home?vec2(1.06,.50):vec2(.98,.46);
  float blur=.014+.018*max(d,0.);
  vec2 mask=1.-smoothstep(limit-blur,limit+blur,abs(pane));
  vec2 bars=smoothstep(vec2(.016-blur),vec2(.024+blur),abs(pane+vec2(0.,home?.14:.008)));
  float frame=mix(bars.x*bars.y,1.,smoothstep(.02,.17,blur));
  return .34+1.98*mask.x*mask.y*frame;
}
`;
const lights=THREE.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  `getDirectionalLightInfo( directionalLight, directLight );
  #if UNROLLED_LOOP_INDEX == 0
    directLight.color *= rrWindow(rrPoint);
  #endif`);
function shadeRoom(shader){
  Object.assign(shader.uniforms,roomUniforms);
  // Preserve texel density on large painted surfaces and floor slabs.
  if(['Rackroom powder','Rackroom concrete','Rackroom paint','Rackroom cloth'].includes(this.name)){
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      #ifdef USE_INSTANCING
        vec3 rrAxis=abs(normal);
        vec3 rrSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vec2 rrUV=max(vec2(1.),vec2(mix(rrSize.x,rrSize.z,rrAxis.x),mix(rrSize.y,rrSize.z,rrAxis.y))*.85);
        vMapUv*=rrUV;
        vNormalMapUv*=rrUV;
        vRoughnessMapUv*=rrUV;
      #endif
    `);
  }
  shader.fragmentShader=roomShader+shader.fragmentShader
    .replace('#include <lights_fragment_begin>',`
      vec3 rrPoint=cameraPosition-vViewPosition*mat3(viewMatrix);
      ${lights}`)
    .replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      vec3 rrNormal=normal*mat3(viewMatrix);
      float upFacing=rrNormal.y;
      float junction=(1.-smoothstep(.0,.32,rrPoint.y))*(1.-abs(upFacing));
      float skyAccess=1.-.28*max(-upFacing,0.)-.19*junction;
      if(rrQuality){
        vec3 uvw=rrPoint*rrScale+vec3(.5,0.,.5);
        vec3 dir=rrNormal*rrScale;
        float nearOcc=textureLod(rrField,uvw+dir*.113,.8).r;
        float farOcc=textureLod(rrField,uvw+dir*.235,1.9).r;
        float occ=smoothstep(.04,.77,nearOcc*.56+farOcc*.64);
        skyAccess*=1.-.69*occ;
        reflectedLight.directDiffuse*=1.-.23*occ;
        reflectedLight.directSpecular*=1.-.31*occ;
      }
      // Diffuse bounce from the floor and cooler light near the glazing.
      float windowDistance=rrRoom==0?length(rrPoint-vec3(-.82,1.97,-2.95)):length(rrPoint-vec3(-4.62,1.58,-.83));
      vec3 bounce=rrRoom==2?vec3(.98,1.,1.05):
        vec3(1.,.96,.89)+vec3(.23,.41,.76)/(1.+.45*windowDistance*windowDistance);
      reflectedLight.indirectDiffuse*=skyAccess*bounce;
      reflectedLight.indirectSpecular*=mix(.22,1.,skyAccess);
      // Rough reflections of the twin runs of ceiling lights on raised tiles.
      if(rrQuality&&rrRoom==2&&upFacing>.94&&rrPoint.y<.09){
        vec3 r=reflect(normalize(rrPoint-cameraPosition),rrNormal);
        vec2 hit=rrPoint.xz+r.xz*(3.10-rrPoint.y)/max(r.y,.15);
        vec2 dims=1./rrScale.xz-vec2(.54);
        float lane=abs(abs(hit.x)-.28*dims.x);
        vec4 dz=abs(hit.y-vec4(-.332,-.155,.067,.279)*dims.y);
        float along=min(min(dz.x,dz.y),min(dz.z,dz.w));
        float blur=.12+roughnessFactor*.65;
        float strip=(1.-smoothstep(.72,1.+blur,lane))*(1.-smoothstep(.0,blur,along));
        reflectedLight.indirectSpecular+=vec3(.39,.48,.59)*strip*skyAccess*pow(1.-roughnessFactor,2.);
      }
    `);
}

// A distant, hazy skyline behind the actual pane geometry. Only the windows
// run this fragment program. A small view offset gives parallax on approach.
function daylightPane(){
  const mat=new THREE.MeshBasicMaterial({color:0xffffff});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 rrPane;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      rrPane=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
    `);
    shader.fragmentShader='varying vec3 rrPane;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 rayDir=normalize(rrPane-cameraPosition);
      vec2 horizon=vec2(rrPane.z < -2.8 ? rrPane.x+rayDir.x : rrPane.z+rayDir.z,
                        rrPane.y-(rrPane.z < -2.8 ? 1.97 : 1.58)+.24*rayDir.y);
      vec3 sky=mix(vec3(2.28,2.1,1.77),vec3(.58,1.15,2.05),smoothstep(-.18,.54,horizon.y));
      for(int layer=0;layer<2;layer++){
        float row=float(layer);
        float col=horizon.x*(6.-row*2.)+row*2.7;
        float roof=-.27-row*.12+.26*fract(sin(floor(col)*39.42+row*14.37)*437.13);
        float edge=max(.012,fwidth(horizon.y));
        float block=(1.-smoothstep(roof-edge,roof+edge,horizon.y))*smoothstep(.0,.08,fract(col));
        vec2 grid=fract(vec2(col*5.,(roof-horizon.y)*26.));
        float windows=smoothstep(.15,.32,grid.x)*(1.-smoothstep(.62,.85,grid.x))
                     *smoothstep(.10,.31,grid.y)*(1.-smoothstep(.61,.88,grid.y));
        vec3 facade=vec3(.58,.79,.96)*(1.-row*.34)*(.97-.19*windows);
        sky=mix(sky,facade,block*.84);
      }
      outgoingLight=sky;
      #include <opaque_fragment>
    `);
  };
  return mat;
}

export function getSurface(kind) {
  if(kind==='steel'||kind==='brushed-steel')kind='brushed';
  if(kind==='daylight'){
    if(!surfaces.has(kind))surfaces.set(kind,daylightPane());
    return surfaces.get(kind);
  }
  if(kind!=='glass'&&!Object.hasOwn(recipes,kind)&&!Object.hasOwn(finishes,kind))kind='powder';
  const pattern=finishes[kind]??kind;
  if(surfaces.has(kind))return surfaces.get(kind);
  let material;
  if(kind==='glass'){
    material=new THREE.MeshPhysicalMaterial({
      color:0xffffff,roughness:.115,metalness:0,transparent:true,opacity:.22,
      depthWrite:false,clearcoat:.42,clearcoatRoughness:.12,
    });
  } else {
    const recipe=recipes[pattern];
    const Material=pattern==='brushed'?THREE.MeshPhysicalMaterial:THREE.MeshStandardMaterial;
    material=new Material({
      color:0xffffff, roughness:recipe.bump?1:recipe.rough, metalness:recipe.metal,
      envMapIntensity:kind==='concrete'||kind==='cardboard'||kind==='cloth'?.47:.79,
      ...(pattern==='brushed'?{anisotropy:.42,anisotropyRotation:Math.PI*.5}:{}),
      ...(kind==='grille'?{alphaTest:.46,side:THREE.DoubleSide,forceSinglePass:true}:{}),
      ...authoredMaps(kind,recipe),
    });
  }
  if(kind!=='glass'){
    material.onBeforeCompile=shadeRoom;
    material.customProgramCacheKey=()=>['powder','concrete','paint','cloth'].includes(kind)?'room-metric':'room-uv';
  }
  material.name='Rackroom '+kind;
  surfaces.set(kind,material);
  return material;
}

let contact;
export function contactMaterial() {
  if(contact)return contact;
  const width=64;
  const channels=new Uint8Array(width*width*4);
  for(let y=0;y<width;y++) for(let x=0;x<width;x++){
    const x2=(x/(width-1)-.5)*2, y2=(y/(width-1)-.5)*2;
    const distance=Math.min(1,Math.pow(Math.abs(x2),4)+Math.pow(Math.abs(y2),4));
    channels.set([255,255,255,byte(.62*Math.pow(1-distance,3))],4*(y*width+x));
  }
  contact=new THREE.MeshBasicMaterial({
    color:0x101414,map:dataMap(channels,width,width),transparent:true,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  });
  return contact;
}

const rooms = {
  bedroom: {
    base:[.148,.137,.121], sky:0xf4eee2, ground:0x887568, ambient:.61,
    key:0xffe6bc, keyLevel:2.65, keyPlace:[-3.04,4.8,-8], fill:0xd9eaff, fillLevel:.62, fillPlace:[4,4,5],
    rim:0xffe6c6, rimLevel:.20, rimPlace:[-3,3,7], exposure:1.04, reflections:.79,
    shadow:[.90,.012],
    panels:[
      {az:-2.06,elev:.62,length:.53,width:.32,strength:2.85,tint:[.83,.92,1]},
      {az:.32,elev:1.02,length:.87,width:.23,strength:.65,tint:[1,.94,.81]},
      {az:1.84,elev:.32,length:.42,width:.32,strength:.29,tint:[1,.84,.68]},
    ],
  },
  garage: {
    base:[.123,.110,.096], sky:0xf4eadc, ground:0x736960, ambient:.63,
    key:0xffe9cb, keyLevel:3.0, keyPlace:[-8,3.68,-3.12], fill:0xd9e8ff, fillLevel:.79, fillPlace:[3,6,3],
    rim:0xf6d8b8, rimLevel:.25, rimPlace:[1,3,-8], exposure:1.07, reflections:.92,
    shadow:[.88,.013],
    panels:[
      {az:.75,elev:.87,length:.78,width:.14,strength:2.61,tint:[1,.89,.73]},
      {az:-2.1,elev:.47,length:.61,width:.25,strength:.71,tint:[.76,.86,1]},
      {az:2.2,elev:.18,length:.43,width:.41,strength:.25,tint:[1,.78,.62]},
    ],
  },
  hall: {
    base:[.126,.140,.155], sky:0xe5eef6, ground:0x737776, ambient:.82,
    key:0xf1f7ff, keyLevel:1.85, keyPlace:[3,10,2], fill:0xd3e4f0, fillLevel:.77, fillPlace:[-5,5,-4],
    rim:0xfff1df, rimLevel:.29, rimPlace:[1,4,-8], exposure:1.03, reflections:1.12,
    shadow:[.74,.015],
    panels:[
      {az:.95,elev:.95,length:.87,width:.092,strength:3.1,tint:[.89,.95,1]},
      {az:2.41,elev:1.08,length:.95,width:.11,strength:2.5,tint:[.99,1,.97]},
      {az:-1.55,elev:.49,length:.54,width:.21,strength:.34,tint:[.87,.93,1]},
    ],
  },
};

function environment({base,panels}) {
  const width=256,height=128;
  const fields=new Uint16Array(width*height*4);
  for (let y=0;y<height;y++) for(let x=0;x<width;x++){
    const elev=((y+.5)/height-.5)*Math.PI;
    const az=((x+.5)/width-.5)*turn;
    const ceiling=Math.max(0,Math.sin(elev));
    const rgb=base.map(c=>c*(.30+ceiling*.88));
    for (const {az:heading,elev:tilt,length,width:panelWidth,strength,tint} of panels){
      const offset=Math.atan2(Math.sin(az-heading),Math.cos(az-heading));
      const panel=Math.exp(-Math.pow(offset/length,4)-Math.pow((elev-tilt)/panelWidth,4));
      for(let c=0;c<3;c++)rgb[c]+=strength*tint[c]*panel;
    }
    const i=4*(y*width+x);
    for(let c=0;c<3;c++)fields[i+c]=THREE.DataUtils.toHalfFloat(rgb[c]);
    fields[i+3]=THREE.DataUtils.toHalfFloat(1);
  }
  const tex=new THREE.DataTexture(fields,width,height,THREE.RGBAFormat,THREE.HalfFloatType);
  tex.mapping=THREE.EquirectangularReflectionMapping;
  tex.minFilter=tex.magFilter=THREE.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

export function makeRoomLighting(scene, renderer) {
  const field=lightField();
  roomUniforms.rrScale.value=field.scale;
  roomUniforms.rrField.value=field.texture;
  const ambient = new THREE.HemisphereLight();
  const key = new THREE.DirectionalLight();
  const fill = new THREE.DirectionalLight();
  const rim = new THREE.DirectionalLight();
  key.position.set(6,9,3);
  key.shadow.camera.left=-8;
  key.shadow.camera.right=8;
  key.shadow.camera.top=8;
  key.shadow.camera.bottom=-8;
  key.shadow.camera.far=25;
  key.shadow.mapSize.set(1536,1536);
  key.shadow.normalBias=.026;
  key.shadow.bias=-.00015;
  key.shadow.radius=3.1;
  key.shadow.intensity=.58;
  fill.position.set(-5,5,-4);
  rim.position.set(1,3,-8);
  scene.add(ambient,key,fill,rim);

  const filters=new Map();
  const canFilter=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float');
  let activeStage=null, reduced;
  function sync(stage,eco=false) {
    const keyName=Object.hasOwn(rooms,stage)?stage:stage>0?'hall':'garage';
    if(activeStage===keyName&&reduced===eco)return;
    const preset=rooms[keyName];
    activeStage=keyName;
    reduced=eco;
    roomUniforms.rrRoom.value={bedroom:0,garage:1,hall:2}[keyName];
    roomUniforms.rrQuality.value=!eco;
    const span=keyName==='bedroom'?5.4:keyName==='garage'?6.5:9;
    Object.assign(key.shadow.camera,{left:-span,right:span,top:span,bottom:-span});
    key.shadow.camera.updateProjectionMatrix();
    key.castShadow=!eco;
    renderer.shadowMap.enabled=!eco;
    renderer.shadowMap.needsUpdate=!eco;
    key.shadow.intensity=preset.shadow[0];
    key.shadow.normalBias=preset.shadow[1];
    ambient.color.setHex(preset.sky);
    ambient.groundColor.setHex(preset.ground);
    ambient.intensity=preset.ambient+(eco ? .095 : 0);
    for(const [light,tint,level,position] of [
      [key,preset.key,preset.keyLevel,preset.keyPlace],
      [fill,preset.fill,preset.fillLevel,preset.fillPlace],
      [rim,preset.rim,preset.rimLevel,preset.rimPlace],
    ]){
      light.color.setHex(tint);
      light.intensity=level;
      light.position.set(...position);
    }
    if(canFilter&&!filters.has(keyName)){
      const source=environment(preset);
      const pmrem=new THREE.PMREMGenerator(renderer);
      try {
        filters.set(keyName,pmrem.fromEquirectangular(source));
      } finally {
        source.dispose();
        pmrem.dispose();
      }
    }
    scene.environment=filters.get(keyName)?.texture??null;
    scene.environmentIntensity=preset.reflections;
    if(!scene.environment)ambient.intensity+=.22;
    renderer.toneMappingExposure=preset.exposure;
  }

  function renew(){
    for(const filtered of filters.values())filtered.dispose();
    filters.clear();
    const stage=activeStage;activeStage=null;
    if(stage!==null)sync(stage,reduced);
  }
  return {
    sync,renew,rebuild:field.rebuild,
    dispose(){
      field.dispose();
      key.shadow.dispose();
      scene.remove(ambient,key,fill,rim);
      scene.environment=null;
      for(const filtered of filters.values())filtered.dispose();
      filters.clear();
    },
  };
}
