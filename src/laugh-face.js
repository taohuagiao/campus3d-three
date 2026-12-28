// Smile geometry adapted from revalue-o/zh1z-campus @ 41c26c7 (MIT).
// See public/licenses/zh1z-campus.txt. Each sculpt provides its own depth.
import * as T from 'three';

export function laughFace(torso,depth,neutral,eyes,pink=false){
  const grin=new T.Group();grin.name='Laugh';torso.add(grin);
  const dark=new T.MeshBasicMaterial({color:0x401928,side:T.DoubleSide});
  const lips=[],lids=[];
  for(let layer=0;layer<3;layer++){
    const n=64,rows=12,g=new T.PlaneGeometry(1,1,n,rows);
    const p=g.attributes.position,closed=p.clone();
    for(let j=0;j<=rows;j++)for(let i=0;i<=n;i++){
      const u=i/n*2-1,k=[1,.87,.72][layer],x=.068*u*k;
      const top=.883+.007*u*u,bottom=top-.076*Math.sqrt(Math.max(0,1-u*u*k*k))*(1-.18*u*u);
      const cap=(1-u*u)**.45;
      const a=layer===2?bottom+.021*cap:top,b=layer===1?top-.014*cap:bottom;
      const y=T.MathUtils.lerp(a,b,j/rows),idx=j*(n+1)+i;
      const bias=(pink?.004:.002)+layer*.001;
      p.setXYZ(idx,x,y,depth(x,y)+bias);
      const cx=x*.71,cy=.878+.003*(u*k)**2;
      closed.setXYZ(idx,cx,cy,depth(cx,cy)+bias);
    }
    g.morphAttributes.position=[closed];
    g.computeVertexNormals();
    for(let j=0;j<=rows;j++){
      const start=j*(n+1),normal=g.attributes.normal;
      normal.copyAt(start,normal,start+1);
      normal.copyAt(start+n,normal,start+n-1);
    }
    const mat=layer?new T.MeshBasicMaterial({color:layer===1?0xfff8dc:0xf37783,side:T.DoubleSide}):dark;
    const mesh=new T.Mesh(g,mat);mesh.name=['LaughMouth','Teeth','Tongue'][layer];
    grin.add(mesh);lips.push(mesh);
  }
  for(const s of [-1,1]){
    const lid=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([
      new T.Vector3(-.027,-.002,.011),new T.Vector3(0,.01,.016),new T.Vector3(.027,-.003,.011)
    ]),16,.0045,8),dark);
    lid.name=s<0?'LidR':'LidL';
    lid.position.set(s*.064,pink?.935:.926,pink?.137:.139);
    lid.rotation.y=s*.555;grin.add(lid);lids.push(lid);
  }
  return (open,blink)=>{
    grin.visible=open>.03;
    for(const mesh of neutral)mesh.visible=!grin.visible;
    for(const mesh of lips)mesh.morphTargetInfluences[0]=1-open;
    const closed=grin.visible && blink>.48;
    for(const lid of lids)lid.visible=closed;
    for(const eye of eyes){
      eye.visible=!closed;
      eye.scale.y=grin.visible?1:1-.93*blink;
      if(pink)eye.position.y=1.87*(1-eye.scale.y);
    }
  };
}
