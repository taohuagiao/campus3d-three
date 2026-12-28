import { libraryDoor } from './survey.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildStudies } from './campus.js';

const $=s=>document.querySelector(s);
const pick=$('#pick'),main=$('main'),canvas=$('canvas');
function start(){
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const camera=new THREE.PerspectiveCamera(36,1,.06,4000);
  const scene=new THREE.Scene();
  scene.background=new THREE.Color('#e6eceb');
  const models=buildStudies(window.assemblies);
  scene.add(models,new THREE.HemisphereLight(0xfffdfa,0xcdd9e4,1.91));
  const sun=new THREE.DirectionalLight(0xfff1dc,2.36);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.bias=-.00025;
  sun.shadow.normalBias=.055;
  scene.add(sun,sun.target);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(3500,3500),new THREE.ShadowMaterial({opacity:.19}));
  floor.rotation.x=-Math.PI/2;
  floor.position.y=-.035;
  floor.receiveShadow=true;
  scene.add(floor);
  const controls=new OrbitControls(camera,canvas);
  controls.maxPolarAngle=Math.PI*.498;
  controls.minDistance=1.2;
  const groups=new Map([
    ['图书馆',o=>o.name==='图书馆'],
    ['教学楼组团',o=>o.name.includes('教学楼')],
    ['东区宿舍组团',o=>/^([1-9]|10)号宿舍楼$/.test(o.name)],
    ['西区宿舍组团',o=>/^1[1-4]号宿舍楼/.test(o.name)]
  ]);
  for(const b of models.children)if(!groups.has(b.name))groups.set(b.name,o=>o===b);
  for(const [name,match] of groups)if(models.children.some(match))pick.add(new Option(name,name));
  const single=pick.options.length===1;
  pick.hidden=single;
  const size=new THREE.Vector3(),center=new THREE.Vector3();
  const bounds=new THREE.Box3();
  let view='angle',wire=false;
  function render(){renderer.render(scene,camera)}
  function update(){
    renderer.shadowMap.needsUpdate=true;
    render();
  }
  controls.addEventListener('change',render);
  const modes=['angle','front','top','stairs','doors'];
  function fit(type){
    view=type;
    for(const key of modes)$('#'+key).setAttribute('aria-pressed',String(view===key));
    if(type==='stairs'||type==='doors'){
      const stairs=type==='stairs';
      const origin=new THREE.Vector3(libraryDoor.x,0,libraryDoor.z);
      const eye=new THREE.Vector3(...(stairs?[32,2.18,15.2]:[2.44,1.72,7.48]));
      const aim=new THREE.Vector3(...(stairs?[10,4.05,9.03]:[0,2.03,1.34]));
      const hfov=THREE.MathUtils.degToRad(stairs?56:86);
      camera.fov=THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(hfov/2)/camera.aspect)),34,103);
      camera.updateProjectionMatrix();
      controls.target.copy(origin).add(aim);
      camera.position.copy(origin).add(eye);
      controls.update();
      update();
      return;
    }
    camera.fov=36;
    camera.updateProjectionMatrix();
    const dir=new THREE.Vector3(...({front:[0,.015,1],angle:[-.44,.29,1],top:[0,1,.0001]})[type]).normalize();
    const right=new THREE.Vector3().crossVectors(camera.up,dir).normalize();
    const up=new THREE.Vector3().crossVectors(dir,right);
    const tan=Math.tan(camera.fov*Math.PI/360);
    let dist=1;
    for(const dx of [-.5,.5])for(const dy of [-.5,.5])for(const dz of [-.5,.5]){
      const p=new THREE.Vector3(dx,dy,dz).multiply(size);
      dist=Math.max(dist,p.dot(dir)+1.14*Math.max(Math.abs(p.dot(up)),Math.abs(p.dot(right))/camera.aspect)/tan);
    }
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(dir,dist);
    controls.update();
    update();
  }
  function show(){
    const layers=new Map();
    bounds.makeEmpty();
    for(const obj of models.children){
      obj.visible=groups.get(pick.value)(obj);
      if(!obj.visible)continue;
      bounds.expandByObject(obj);
      for(const part of obj.children){
        const key=part.userData.layer||(part.name.endsWith('主体')?'主体':'标牌');
        part.visible=true;
        if(!layers.has(key))layers.set(key,[]);
        layers.get(key).push(part);
      }
    }
    $('#badge').textContent=pick.value;
    $('#library-views').hidden=pick.value!=='图书馆';
    $('#layers').replaceChildren();
    for(const [name,parts] of layers){
      const label=document.createElement('label');
      const check=document.createElement('input');
      check.type='checkbox';
      check.checked=true;
      check.onchange=()=>{for(const part of parts)part.visible=check.checked;update()};
      label.append(check,name);
      $('#layers').append(label);
    }
    bounds.getSize(size);bounds.getCenter(center);
    const r=size.length()*.58;
    sun.target.position.copy(center);
    sun.position.set(-1,.94,.5).multiplyScalar(r*2).add(center);
    Object.assign(sun.shadow.camera,{left:-r,right:r,bottom:-r,top:r,near:.2,far:6*r});
    sun.shadow.camera.updateProjectionMatrix();
    fit(single?'stairs':'angle');
  }
  function setWire(on){
    wire=on;
    $('#wire').setAttribute('aria-pressed',String(wire));
    models.traverse(obj=>{
      if(obj.isMesh)for(const mat of [obj.material].flat())mat.wireframe=wire;
    });
    update();
  }
  for(const key of modes)$('#'+key).onclick=()=>fit(key);
  $('#reset').onclick=()=>{setWire(false);show()};
  $('#all').onclick=()=>{for(const c of document.querySelectorAll('#layers input'))if(!c.checked)c.click()};
  $('#wire').onclick=()=>setWire(!wire);
  pick.onchange=show;
  function resize(){
    const w=main.clientWidth,h=main.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  }
  resize();
  show();
  new ResizeObserver(()=>{resize();fit(view)}).observe(main);
  $('#error').hidden=true;
}
try{start()}catch(err){
  $('#error').textContent='无法显示三维模型，请在启用 WebGL 2 的浏览器中打开。'+err.message;
  console.error(err);
}
