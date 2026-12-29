import { MathUtils } from 'three';
import { buildMilkDragon } from './milk-dragon.js';

export function createTransform(root,frog) {
  const dragon=buildMilkDragon();
  const {shadow}=dragon;
  root.add(dragon.root,shadow);
  if(frog)root.add(frog.root);
  const models=new Map(frog ? [['frog',frog]] : []);
  function add(id,model){
    model.root.visible=false;
    root.add(model.root);
    models.set(id,model);
  }
  let avatar=frog?'frog':'dragon',progress=0,elapsed=0,interrupted=false;
  const isDragon=()=>avatar==='dragon';
  function show(active){
    for(const [id,model] of models)model.root.visible=id===active;
    dragon.root.visible=active==='dragon';
  }
  function reset(){
    interrupted=false;
    progress=elapsed=0;
    show(avatar);
  }
  function select(id){
    if(!models.has(id) && id!=='dragon')return;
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
    show(avatar);
    const model=models.get(avatar);
    if(model){
      // Keep the final laugh pose during release so the torso unfolds
      // from its current bend instead of snapping to frame zero.
      if(p===1)elapsed=audioTime ?? elapsed+dt;
      else if(!p)elapsed=0;
      model.walk(time,stride,motion,jump,amount,elapsed);
    }else{
      elapsed=0;
      dragon.pose(time,stride,motion,jump,held,held?amount:0);
    }
    shadow.position.y=.035-jump;
    shadow.material.opacity=.21/(1+jump);
    shadow.scale.setScalar((model ? .78 : dragon.root.scale.x)/(1+.35*jump));
    return p;
  }
  return {update,reset,select,add,isDragon,model:id=>models.get(id),get avatar(){return avatar},get progress(){return progress}};
}
