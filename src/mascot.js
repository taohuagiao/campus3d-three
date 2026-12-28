import * as THREE from 'three';

// Shared mascot rig. The face points towards local +Z.
export function buildMascot(design) {
  const root = new THREE.Group();
  root.name = design.name;
  const {skin,aqua,belly}=design;
  const gold=0xffaf36;
  const ink=0x192441, navy=0x244d91;
  const sphere=new THREE.SphereGeometry(1,24,16);
  const materials=new Map();
  function group(parent,x=0,y=0,z=0) {
    const g=new THREE.Group();
    g.position.set(x,y,z);
    parent.add(g);
    return g;
  }
  function mesh(parent,color,geometry,x,y,z) {
    if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.7}));
    const part=new THREE.Mesh(geometry,materials.get(color));
    part.position.set(x,y,z);
    parent.add(part);
    return part;
  }
  function oval(parent,color,x,y,z,w,h,d,tilt=0) {
    const part=mesh(parent,color,sphere,x,y,z);
    part.scale.set(w,h,d);
    part.rotation.z=tilt;
    return part;
  }
  function stroke(parent,color,r,coords) {
    const curve=new THREE.CatmullRomCurve3(coords.map(c=>new THREE.Vector3(...c)));
    mesh(parent,color,new THREE.TubeGeometry(curve,14,r,8),0,0,0);
    for(const p of [coords[0],coords.at(-1)])oval(parent,color,...p,r,r,r);
  }

  const body=group(root,0,.51,0);
  const head=group(body,0,.58,.02);
  const calm=group(head), joy=group(head);
  const legs=[], arms=[];
  const parts={body,head,oval,stroke,group};
  const animate=design.dress(parts);

  if(design.backpack !== false) {
    // A small satchel with piping and a sunshine badge.
    oval(body,navy,0,-.018,-.245,.295,.293,.156);
    oval(body,0x4979de,0,-.073,-.327,.228,.164,.097);
    oval(body,navy,0,.088,-.335,.25,.107,.082);
    oval(body,gold,0,.024,-.421,.052,.052,.015);
  }
  oval(head,skin,0,.03,0,.493,.407,.409);
  oval(head,belly,0,-.082,.15,.442,.26,.302);
  for(const s of [-1,1]) {
    const leg=group(root,s*.155,.29,0);
    legs.push(leg);
    oval(leg,aqua,0,-.077,0,.114,.15,.124);
    oval(leg,design.shoes ?? belly,0,-.18,.039,.134,.111,.179);
    oval(leg,navy,0,-.224,.039,.139,.048,.181);
    const arm=group(body,s*.31,.134,0);
    arms.push(arm);
    design.side(parts,arm,s);
    oval(head,0xff967e,s*.305,-.097,.369,.076,.039,.023,-s*.25);
    oval(calm,ink,s*.204,.031,.39,.058,.082,.033);
    oval(calm,0xffffff,s*.19,.06,.422,.018,.022,.01);
    stroke(joy,ink,.018,[[s*.128,.016,.424],[s*.202,.069,.397],[s*.274,.015,.369]]);

  }
  stroke(calm,ink,.012,[[-.102,-.095,.448],[0,-.138,.451],[.102,-.095,.448]]);
  const mouth=group(joy,0,-.149,.447);
  oval(mouth,0x541d3a,0,0,0,.151,.119,.027);
  oval(mouth,0xff6e79,0,-.058,.018,.102,.05,.02);
  for(const s of [-1,1])oval(mouth,0xfffdf6,s*.083,.068,.015,.021,.034,.014);
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(.42,36),
    new THREE.MeshBasicMaterial({color:0x17324a,transparent:true,opacity:.21,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;
  root.add(shadow);
  function pose(time,stride=0,walk=0,jump=0,laugh=false) {
    const beat=Math.sin(time*Math.PI*12), breathe=Math.sin(time*3);
    const step=Math.sin(stride)*walk;
    const up=jump>.001;
    calm.visible=!laugh;
    joy.visible=laugh;
    mouth.scale.y=.81+.19*beat;
    shadow.position.y=.035-jump;
    shadow.material.opacity=.21/(1+jump);
    body.position.y=.51+(laugh?.041*beat:.009*breathe)+.048*Math.abs(step);
    body.rotation.z=laugh?.085*Math.sin(time*12):.055*step;
    body.rotation.x=walk*.12;
    head.rotation.x=laugh?-.17-.128*beat:.035*breathe;
    head.rotation.z=laugh?.1*Math.sin(time*12):.03*Math.sin(time*2);
    animate?.(time,step);
    for(let i=0;i<2;i++) {
      const s=i*2-1;
      arms[i].rotation.z=s*(laugh?1.99+.29*beat:up?1.6:.28+.042*breathe);
      arms[i].rotation.x=step*s*.91-(laugh?.36:0);
      legs[i].rotation.x=up?s*.75:step*s*.85;
      legs[i].position.y=.29+Math.max(0,Math.cos(stride)*s)*.109*walk;
    }
  }
  pose(0);
  return {root,pose,joy,calm,shadow};
}
