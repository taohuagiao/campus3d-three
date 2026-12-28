import * as T from 'three';

// Several GLB nodes share a unit sphere. Keep eye and finger colour ramps
// separate without changing the source mesh or the other instances.
function tint(mesh,shade){
  const geometry=mesh.geometry=mesh.geometry.clone();
  const p=geometry.attributes.position,colors=new Float32Array(3*p.count);
  for(let i=0;i<p.count;i++)shade(p.getX(i),p.getY(i),p.getZ(i)).toArray(colors,i*3);
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  mesh.material=mesh.material.clone();
  mesh.material.color.set(0xffffff);
  mesh.material.vertexColors=true;
}

export function refineFrog(scene){
  const part=name=>scene.getObjectByName(name);
  const skin=part('Silhouette');
  skin.material.roughness=.55;
  const {position:p,color:c}=skin.geometry.attributes;
  const color=new T.Color(),blush=new T.Color(0xff9465);
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i);
    const cheek=Math.exp(-(((x-.078)/.031)**2+((y-.872)/.017)**2));
    const front=T.MathUtils.smoothstep(z,.035,.105);
    color.fromBufferAttribute(c,i).lerp(blush,.38*cheek*front);
    // Warm contact shading where the folded hands meet the cream bib.
    const shadow=Math.exp(-(((x-.042)/.062)**2+((y-.448)/.054)**2));
    color.multiplyScalar(1-.19*shadow*front);
    c.setXYZ(i,color.r,color.g,color.b);
  }
  for(const side of ['L','R']){
    const eye=part('Eye'+side);
    const [rim,iris,pupil,shine,glint]=eye.children;
    rim.material.color.set(0x135333);
    tint(iris,(x,y)=>{
      const r=Math.hypot(x,y);
      const fleck=Math.cos(Math.atan2(y,x)*14)*.04;
      return new T.Color(0x127d52).lerp(new T.Color(0xacf065),.47-.4*y+fleck)
        .lerp(new T.Color(0x083828),T.MathUtils.smoothstep(r,.78,1));
    });
    iris.material.roughness=.28;
    pupil.material.roughness=.14;
    shine.scale.setScalar(.0032);
    glint.scale.setScalar(.00155);
    shine.material.emissive.set(0xfff9ec);
    shine.material.emissiveIntensity=.65;
    const [palm,...fingers]=part('Hand'+side).children;
    palm.material.roughness=.62;
    for(const [i,finger] of fingers.entries()){
      if(i<3){
        finger.position.x=(i-1)*.016;
        finger.position.y-=.004;
        finger.rotation.z=(i-1)*.16;
        finger.scale.x=.0088;
      }else finger.rotation.z=(side==='L'?-1:1)*.32;
      tint(finger,(_,y)=>new T.Color(0x493421).lerp(new T.Color(0x916c47),.51-.43*y));
    }
  }
}
