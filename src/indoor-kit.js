import * as T from 'three';

const cube=new T.BoxGeometry(), round=new T.CylinderGeometry(.5,.5,1,20);
const paint=new T.MeshLambertMaterial(),lit=new T.MeshBasicMaterial();
const cache=new Map();
function texture(key,w,h,draw){
  if(cache.has(key))return cache.get(key);
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  cache.set(key,map);
  return map;
}
function sign(text){
  if(!cache.has('sign'+text)){
    const map=texture(text,512,128,ctx=>{
      ctx.fillStyle='#14605c';ctx.fillRect(0,0,512,128);
      ctx.strokeStyle='#a6d6c2';ctx.lineWidth=4;ctx.strokeRect(7,7,498,114);
      ctx.fillStyle='white';ctx.font='bold 74px sans-serif';ctx.textAlign='center';
      ctx.fillText(text,256,89,470);
    });
    cache.set('sign'+text,new T.MeshBasicMaterial({map}));
  }
  return cache.get('sign'+text);
}
function timber(){
  if(!cache.has('timber')){
    const map=texture('grain',256,512,(ctx,w,h)=>{
      ctx.fillStyle='#ffe7bb';ctx.fillRect(0,0,w,h);
      let seed=17;
      const rand=()=>((seed=seed*16807%2147483647)/2147483647);
      for(let i=0;i<900;i++){
        const x=rand()*w,y=rand()*h;
        ctx.strokeStyle=rand()>.4?'#7a41251b':'#ffffff38';
        ctx.lineWidth=rand()*2;
        ctx.beginPath();ctx.moveTo(x,y-180);ctx.quadraticCurveTo(x+rand()*5,y,x,y+180);ctx.stroke();
      }
    });
    cache.set('timber',new T.MeshLambertMaterial({map}));
  }
  return cache.get('timber');
}

// Batch repeated joinery, railings and seat slats by material.
function builder(){
  const group=new T.Group(), batches=new Map(),dummy=new T.Object3D();
  function box(x,y,z,w,h,d,color,mat=paint,rz=0,ry=0,rx=0,geometry=cube){
    if(!batches.has(mat))batches.set(mat,new Map());
    const byShape=batches.get(mat);
    if(!byShape.has(geometry))byShape.set(geometry,[]);
    dummy.position.set(x,y,z);
    dummy.rotation.set(rx,ry,rz,'YXZ');
    dummy.scale.set(w,h,d);dummy.updateMatrix();
    byShape.get(geometry).push([dummy.matrix.clone(),color]);
  }
  function finish(){
    for(const [mat,sets] of batches)for(const [geometry,parts] of sets){
      const mesh=new T.InstancedMesh(geometry,mat,parts.length);
      parts.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c))});
      group.add(mesh);
    }
    return group;
  }
  return {box,finish};
}

function shade(){
  if(!cache.has('shadow')){
    const map=texture('falloff',128,128,ctx=>{
      const g=ctx.createRadialGradient(64,64,0,64,64,64);
      g.addColorStop(0,'#211809bc');g.addColorStop(.6,'#21180960');g.addColorStop(1,'#21180900');
      ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    });
    cache.set('shadow',new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  }
  return cache.get('shadow');
}

export { builder, texture, timber, shade, sign, paint, lit, round, cache };
