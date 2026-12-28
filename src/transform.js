import { MathUtils } from 'three';
import { createEffects } from './transform-effects.js';
import { buildStudent } from './student.js';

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
  const student=buildStudent();
  const {shadow}=student;
  root.add(student.root,frog.root,shadow);
  const effects=createEffects(root);
  const mix={value:0};
  dissolve(student.root,mix,false);
  dissolve(frog.root,mix,true);
  let progress=0,open=0;
  function reset(){
    progress=open=mix.value=0;
    student.root.visible=true;
    frog.root.visible=false;
    effects(0);
  }
  reset();
  function update(dt,held,time,stride,speed,jump,level) {
    const fast=speed>0 || jump>0;
    progress=MathUtils.clamp(progress+dt*(held?1/.85:fast?-1/.24:-1/.6),0,1);
    if(progress<1e-8)progress=0;
    if(progress>1-1e-8)progress=1;
    const p=progress;
    const lift=.31*Math.sin(Math.PI*smooth(p,.16,.86));
    const squeeze=.14*smooth(p,0,.16)*(1-smooth(p,.16,.3))
      +.11*smooth(p,.76,.86)*(1-smooth(p,.86,1));
    const stretch=1-squeeze+.08*Math.sin(Math.PI*smooth(p,.17,.48));
    mix.value=smooth(p,.38,.66);
    student.root.visible=mix.value<1;
    frog.root.visible=mix.value>0;
    const scale=1-.23*mix.value;
    student.root.scale.set(scale/Math.sqrt(stretch),scale*stretch,scale/Math.sqrt(stretch));
    frog.root.scale.set(1/Math.sqrt(stretch),stretch,1/Math.sqrt(stretch));
    student.root.position.y=frog.root.position.y=lift;
    if(student.root.visible) student.pose(time,stride,speed,jump);
    if(frog.root.visible) {
      const amplitude=level ?? (.5+.36*Math.sin(time*32));
      const desired=smooth(p,.7,1)*(.15+.85*amplitude);
      open+=(desired-open)*(1-Math.exp(-dt*28));
      frog.pose(time,open,smooth(p,.5,.92));
    } else open=0;
    shadow.position.y=.035-jump;
    shadow.material.opacity=.21/(1+jump+lift*3);
    shadow.scale.setScalar((1-.22*mix.value)/(1+.35*(lift+jump)));
    effects(p,time,jump,lift);
    return p;
  }
  return {update,reset,get progress(){return progress}};
}
