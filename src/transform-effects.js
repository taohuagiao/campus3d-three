import * as T from 'three';

export function createEffects(root) {
  const fx=new T.Group();
  root.add(fx);
  // Soft radial falloff shared by the central halo and the two particle colours.
  const pixels=new Uint8Array(64*64*4);
  for(let i=0;i<4096;i++) {
    const r=Math.hypot(i%64-31.5,Math.floor(i/64)-31.5)/32;
    pixels.set([255,255,255,255*Math.max(0,1-r*r)**3],4*i);
  }
  const map=new T.DataTexture(pixels,64,64);
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  const options={transparent:true,depthWrite:false,blending:T.AdditiveBlending};
  const glow=new T.Sprite(new T.SpriteMaterial({...options,map,color:0xbaffdf}));
  const ring=new T.Mesh(new T.RingGeometry(.96,1,64),new T.MeshBasicMaterial({...options,color:0x88ffcf,side:T.DoubleSide}));
  ring.rotation.x=-Math.PI/2;
  fx.add(glow,ring);
  const stars=[0x71ffd4,0xffda80].map((color,k)=>{
    const g=new T.BufferGeometry();
    const pos=new T.BufferAttribute(new Float32Array(3*16),3);
    g.setAttribute('position',pos);
    const points=new T.Points(g,new T.PointsMaterial({...options,color,map,size:k?.105:.14}));
    points.frustumCulled=false;
    fx.add(points);
    return {points,pos};
  });
  return (p,time,jump,lift)=>{
    fx.visible=p>0;
    if(!fx.visible)return;
    const pulse=Math.sin(Math.PI*p)**2;
    ring.position.y=.046-jump;
    ring.scale.setScalar(.25+.86*p);
    ring.material.opacity=.76*pulse;
    glow.position.set(0,.85+lift,.38);
    glow.scale.set(2.3,2.85,1);
    glow.material.opacity=.94*pulse**3;
    stars.forEach(({points,pos},k)=>{
      points.material.opacity=.96*pulse+.36*p**8;
      for(let i=0;i<16;i++) {
        const u=(i/16+k*.033+p*.64+time*.095)%1;
        const a=i*2.4+k*Math.PI+u*5+p*3;
        const radius=.54+.14*Math.sin(i*8+u*6);
        pos.setXYZ(i,radius*Math.cos(a),.04+u*1.94,radius*Math.sin(a));
      }
      pos.needsUpdate=true;
      points.geometry.setDrawRange(0,4+Math.round(12*pulse));
    });
  };
}
