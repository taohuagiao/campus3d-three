import { buildTomori } from './tomori.js';
import { MathUtils } from 'three';
import { createEffects } from './transform-effects.js';
import { buildMilkDragon } from './milk-dragon.js';

export function createTransform(root,frog) {
  const dragon=buildMilkDragon(),tomori=buildTomori();
  const {shadow}=dragon;
  root.add(dragon.root,frog.root,tomori.root,shadow);
  const effects=createEffects(root);
  const models=new Map([['frog',frog]]);
  function add(id,model){
    model.root.visible=false;
    root.add(model.root);
    models.set(id,model);
  }
  let avatar='dragon',progress=0,elapsed=0,interrupted=false;
  const isDragon=()=>avatar==='dragon'||avatar==='goofy';
  function show(active){
    for(const [id,model] of models)model.root.visible=id===active;
    tomori.root.visible=active==='tomori';
    dragon.root.visible=active==='dragon' || active==='goofy';
  }
  function reset(){
    interrupted=false;
    progress=elapsed=0;
    show(avatar);
    effects(0);
  }
  function select(id){
    if(!models.has(id) && !['dragon','goofy','tomori'].includes(id))return;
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
    const amount=MathUtils.smoothstep(p,0,1);
    const changesModel=!isDragon() && avatar!=='frog' && avatar!=='pink';
    const active=held && changesModel ? 'frog' : avatar;
    show(active);
    const model=models.get(active);
    if(model===frog || active==='pink'){
      // Keep the final laugh pose during release so the torso unfolds
      // from its current bend instead of snapping to frame zero.
      if(p===1)elapsed=audioTime ?? elapsed+dt;
      else if(!p)elapsed=0;
      model.walk(time,stride,motion,jump,amount,elapsed);
    }else{
      elapsed=0;
      if(model)model.walk(time,stride,motion,jump);
      else if(tomori.root.visible)tomori.pose(time,stride,motion,jump);
      else dragon.pose(time,stride,motion,jump,held || avatar==='goofy',held?amount:0);
    }
    shadow.position.y=.035-jump;
    shadow.material.opacity=.21/(1+jump);
    shadow.scale.setScalar((model ? .78 : 1)/(1+.35*jump));
    effects(changesModel?p:0,time,jump);
    return p;
  }
  return {update,reset,select,add,isDragon,model:id=>models.get(id),get avatar(){return avatar},get progress(){return progress}};
}
