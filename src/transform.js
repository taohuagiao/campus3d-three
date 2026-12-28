import { MathUtils } from 'three';
import { createEffects } from './transform-effects.js';
import { buildMilkDragon } from './milk-dragon.js';

const smooth=MathUtils.smoothstep;
// Complementary screen-door masks keep the depth buffer intact, including
// the eyes, skin and clothes. No transparent sorting or duplicate silhouettes.
function dissolve(model,blend,appearing) {
  const materials=new Set();
  model.traverse(node=>{if(node.isMesh)materials.add(node.material)});
  for(const material of materials) {
    material.customProgramCacheKey=()=>`transform-${appearing}`;
    material.onBeforeCompile=shader=>{
      shader.uniforms.formMix=blend;
      shader.fragmentShader='uniform float formMix;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        float grain=fract(52.982 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056,.00583715))));
        if(grain ${appearing?'>=':'<'} formMix) discard;
      `);
    };
  }
}

export function createTransform(root,frog) {
  const dragon=buildMilkDragon();
  const {shadow}=dragon;
  root.add(dragon.root,frog.root,shadow);
  const effects=createEffects(root);
  const mix={value:0};
  dissolve(dragon.root,mix,false);
  dissolve(frog.root,mix,true);
  let progress=0,elapsed=0,interrupted=false;
  function reset(){
    interrupted=false;
    progress=elapsed=mix.value=0;
    dragon.root.visible=true;
    frog.root.visible=false;
    effects(0);
  }
  reset();
  function update(dt,held,time,stride,speed,jump,audioTime,motion) {
    // A single movement frame should still complete the fast return.
    interrupted=!held && progress>0 && (interrupted || speed>0 || jump>0);
    const duration=held ? .35 : interrupted ? .15 : .25;
    progress=MathUtils.clamp(progress+(held?dt:-dt)/duration,0,1);
    if(progress<1e-8)progress=0;
    if(progress>1-1e-8)progress=1;
    const p=progress;
    const lift=.22*Math.sin(Math.PI*smooth(p,.16,.86));
    const squeeze=.14*smooth(p,0,.16)*(1-smooth(p,.16,.3))
      +.11*smooth(p,.76,.86)*(1-smooth(p,.86,1));
    const stretch=1-squeeze+.08*Math.sin(Math.PI*smooth(p,.17,.48));
    mix.value=smooth(p,.38,.66);
    dragon.root.visible=mix.value<1;
    frog.root.visible=mix.value>0;
    const scale=1-.23*mix.value;
    dragon.root.scale.set(scale/Math.sqrt(stretch),scale*stretch,scale/Math.sqrt(stretch));
    frog.root.scale.set(1/Math.sqrt(stretch),stretch,1/Math.sqrt(stretch));
    dragon.root.position.y=frog.root.position.y=lift;
    if(dragon.root.visible) dragon.pose(time,stride,motion,jump);
    if(p===1)elapsed=audioTime ?? elapsed+dt;
    // Hold the last pose through the reverse dissolve, not frame zero.
    else if(!frog.root.visible)elapsed=0;
    if(frog.root.visible)frog.pose(elapsed);
    shadow.position.y=.035-jump;
    shadow.material.opacity=.21/(1+jump+lift*3);
    shadow.scale.setScalar((1-.22*mix.value)/(1+.35*(lift+jump)));
    effects(p,time,jump,lift);
    return p;
  }
  return {update,reset,get progress(){return progress}};
}
