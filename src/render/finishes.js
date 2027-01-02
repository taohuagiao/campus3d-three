import {coatGlass,coatFacade} from './glass.js';
import * as T from 'three';

// A small linear radiance map. Three r174 caches its PMREM by source texture.
let sky;
function reflection(){
  if(sky)return sky;
  const w=256,h=128,data=new Uint8Array(w*h*4);
  const ground=new T.Color('#777566'),horizon=new T.Color('#ecf4ff'),blue=new T.Color('#74afe2');
  const color=new T.Color();
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const t=y/h-.5;
    color.copy(horizon).lerp(t<0?ground:blue,Math.min(1,Math.abs(t)*(t<0?12:3)));
    const i=(y*w+x)*4;
    data[i]=255*color.r;data[i+1]=255*color.g;data[i+2]=255*color.b;data[i+3]=255;
  }
  sky=new T.DataTexture(data,w,h);
  sky.mapping=T.EquirectangularReflectionMapping;
  sky.magFilter=sky.minFilter=T.LinearFilter;
  sky.needsUpdate=true;
  return sky;
}

const coatings={
  steel:[.39,.68,.65],brushedsteel:[.41,.74,.68],
  aluminium:[.36,.61,.57],frame:[.51,.31,.39],
  plaster:[.91,0],tile:[.68,0],brick:[.86,0],cement:[.93,0],porcelain:[.63,0]
};
export function buildingFinish(mat){
  if(!mat.isMeshStandardMaterial)return;
  const kind=mat.name.split('/').pop().toLowerCase();
  if(['glass','glazing','laminated'].includes(kind))return coatGlass(mat,kind==='laminated');
  const coat=coatings[kind];
  if(!Array.isArray(coat))return;
  const [rough,metal,amount]=coat;
  if(!mat.roughnessMap)mat.roughness=rough;
  if(!mat.metalnessMap)mat.metalness=metal;
  if(amount&&!mat.envMap){
    mat.envMap=reflection();
    mat.envMapIntensity=amount;
  }
}
export const sharedReflection=map=>map===sky;

// Fade at the local shadow boundary instead of drawing a hard rectangular cut.
const shadowCode=T.ShaderChunk.shadowmap_pars_fragment.replace(
  'shadowCoord.xyz /= shadowCoord.w;',
  `shadowCoord.xyz /= shadowCoord.w;
   vec2 edge = abs(shadowCoord.xy - 0.5);
   shadowIntensity *= 1.0 - smoothstep(0.32, 0.5, max(edge.x, edge.y));`
);
function soften(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmap_pars_fragment>',shadowCode);
}
export function shadowReceiver(mat){
  if(mat.userData?.windowTexture){
    mat.onBeforeCompile=shader=>{soften(shader);coatFacade(shader)};
  }else if(!mat.transparent&&(mat.isMeshLambertMaterial||mat.isMeshStandardMaterial))mat.onBeforeCompile=soften;
}
