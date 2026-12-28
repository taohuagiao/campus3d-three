import { MathUtils } from 'three';
import { createEffects } from './transform-effects.js';
import { buildMilkDragon } from './milk-dragon.js';

export function createTransform(root,frog) {
  const dragon=buildMilkDragon();
  const {shadow}=dragon;
  root.add(dragon.root,frog.root,shadow);
  const effects=createEffects(root);
  let avatar='dragon',progress=0,elapsed=0,interrupted=false;
  function reset(){
    interrupted=false;
    progress=elapsed=0;
    frog.root.visible=avatar==='frog';
    dragon.root.visible=!frog.root.visible;
    effects(0);
  }
  function select(id){
    if(!['dragon','goofy','frog'].includes(id))return;
    avatar=id;
    reset();
  }
  reset();
  function update(dt,held,time,stride,speed,jump,audioTime,motion={}) {
    interrupted=!held && progress>0 && (interrupted || speed>0 || jump>0);
    const duration=held ? .35 : interrupted ? .15 : .25;
    progress=MathUtils.clamp(progress+(held?dt:-dt)/duration,0,1);
    if(progress<1e-8)progress=0;
    if(progress>1-1e-8)progress=1;
    const p=progress;
    const lift=.22*Math.sin(Math.PI*MathUtils.smoothstep(p,.16,.86));
    const actor=frog.root.visible?frog.root:dragon.root;
    actor.position.y=lift;
    if(frog.root.visible){
      if(p===1)elapsed=audioTime ?? elapsed+dt;
      else elapsed=0;
      if(p>.5)frog.pose(elapsed);
      else frog.walk(time,stride,motion,jump);
    }else dragon.pose(time,stride,motion,jump,avatar==='goofy',MathUtils.smoothstep(p,0,1));
    shadow.position.y=.035-jump;
    shadow.material.opacity=.21/(1+jump+lift*3);
    shadow.scale.setScalar((frog.root.visible?.78:1)/(1+.35*(lift+jump)));
    effects(p,time,jump,lift);
    return p;
  }
  return {update,reset,select,get avatar(){return avatar},get progress(){return progress}};
}
