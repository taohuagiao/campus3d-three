import * as T from 'three';
import {createSkyDome} from '../terrain.js';

const sunlight = new T.Vector3(-.54,.86,-.38).normalize();
const haze = '#dce9ee';

// Follow in light space. Snap by whole shadow texels, with a dead band so
// walking or small head turns don't require a new depth pass every frame.
export function daylight(renderer,scene){
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.NeutralToneMapping;
  renderer.toneMappingExposure=1.06;
  const maps=renderer.shadowMap;
  maps.enabled=true;
  maps.type=T.PCFSoftShadowMap;
  maps.autoUpdate=false;
  maps.needsUpdate=true;
  renderer.domElement.addEventListener('webglcontextrestored',()=>{maps.needsUpdate=true});

  scene.background=new T.Color(haze);
  scene.fog=new T.Fog(haze,135,870);
  const sky=createSkyDome();
  sky.frustumCulled=false;
  const sun=new T.DirectionalLight('#fff0da',2.28);
  const hemi=new T.HemisphereLight('#e0efff','#c1b5a3',1.53);
  sun.castShadow=true;
  scene.add(sky,hemi,sun,sun.target);

  const shadow=sun.shadow,cam=shadow.camera;
  shadow.mapSize.set(2048,2048);
  shadow.intensity=.83;
  const right=new T.Vector3().crossVectors(cam.up,sunlight).normalize();
  const up=new T.Vector3().crossVectors(sunlight,right);
  const focus=new T.Vector3(),dir=new T.Vector3();
  let lastWidth=0;
  function update(eye){
    const pos=eye.position;
    sky.position.copy(pos);
    const height=Math.max(0,pos.y-20);
    scene.fog.near=135+height*1.18;
    scene.fog.far=870+height*1.65;
    const width=height<28?128:height<95?320:height<220?740:1220;
    eye.getWorldDirection(dir);
    focus.copy(pos).addScaledVector(dir,Math.min(width*.27,20+height));
    focus.y=Math.min(20,Math.max(0,focus.y));
    const target=sun.target.position;
    if(lastWidth===width && target.distanceToSquared(focus)<(width*.083)**2 && !maps.needsUpdate)return;
    lastWidth=width;
    const texel=width/shadow.mapSize.x;
    const snapped=axis=>Math.round(focus.dot(axis)/texel)*texel;
    target.copy(right).multiplyScalar(snapped(right)).addScaledVector(up,snapped(up))
      .addScaledVector(sunlight,snapped(sunlight));
    sun.position.copy(target).addScaledVector(sunlight,width+120);
    const half=width/2;
    Object.assign(cam,{left:-half,right:half,top:half,bottom:-half,near:1,far:2*width+240});
    cam.updateProjectionMatrix();
    shadow.normalBias=Math.min(.26,texel*.62);
    shadow.bias=-.25*texel/cam.far;
    maps.needsUpdate=true;
  }
  return {update,shadow};
}
