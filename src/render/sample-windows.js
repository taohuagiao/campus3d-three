import * as T from 'three';
import {builder,texture} from '../indoor-kit.js';

// Cube faces captured from the campus south approach, in WebGL render-target order.
function glass(){
  const map=new T.CubeTextureLoader().load(Array.from({length:6},(_,i)=>
    import.meta.env.BASE_URL+'glass/academic-'+i+'.webp'));
  map.colorSpace=T.SRGBColorSpace;
  const mat=new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,depthWrite:false,
    uniforms:{campusMap:{value:map}},
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 world,face;
      varying vec2 st;
      void main(){
        mat4 placement=modelMatrix*instanceMatrix;
        world=(placement*vec4(position,1.)).xyz;
        face=normalize(mat3(placement)*normal);
        st=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader:`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform samplerCube campusMap;
      varying vec3 world,face;
      varying vec2 st;
      void main(){
        #include <logdepthbuf_fragment>
        vec3 eye=normalize(cameraPosition-world);
        vec3 n=normalize(face);
        float f=pow(1.-abs(dot(eye,n)),4.);
        // Slight bowing between the gaskets, with a restrained blue-green tint.
        vec3 ray=reflect(-eye,normalize(n+vec3(n.z,0.,-n.x)*sin(st.x*6.28)*.006));
        vec3 projected=ray+(world-vec3(376.,6.,74.7))*.031;
        vec3 light=textureCube(campusMap,projected).rgb;
        float rim=smoothstep(0.,.045,min(min(st.x,1.-st.x),min(st.y,1.-st.y)));
        vec3 reflection=light*vec3(.73,.88,.95)*(.74+.26*rim);
        float opacity=gl_FrontFacing?.68+.30*f:.12+.38*f;
        gl_FragColor=vec4(reflection+vec3(.014,.031,.036),opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  mat.forceSinglePass=true;
  mat.addEventListener('dispose',()=>map.dispose());
  return mat;
}

export function sampleWindows(b,levels,H,p){
  const {box,finish}=builder(),pane=new T.PlaneGeometry(),glazing=glass();
  const folds=texture('academic-linen',256,8,(ctx,w,h)=>{
    for(let i=0;i<w;i++){
      const v=175+34*Math.sin(i*Math.PI/8)+12*Math.cos(i*Math.PI/4);
      ctx.fillStyle='rgb('+v+','+(v+6)+','+(v+7)+')';
      ctx.fillRect(i,0,1,h);
    }
  });
  const linen=new T.MeshLambertMaterial({map:folds,side:T.DoubleSide});
  const {cx,cz,minX,maxX,minZ,maxZ}=b;
  const brick=0xd59279,trim=0xf1e8d9,metal=0x404a4e;
  const faces=[[cx,maxZ,0,maxX-minX],[maxX,cz,Math.PI/2,maxZ-minZ],
    [cx,minZ,Math.PI,maxX-minX],[minX,cz,-Math.PI/2,maxZ-minZ]];
  for(const [k,[x,z,yaw,len]] of faces.entries()){
    const count=Math.round(len/4.4),pitch=len/count;
    const nx=Math.sin(yaw),nz=Math.cos(yaw);
    for(let l=0;l<levels;l++){
      function part(u,y,v,w,h,d,tone,mat,shape){
        box(x+u*nz+v*nx,l*H+y,z-u*nx+v*nz,w,h,d,tone,mat,0,yaw,0,shape);
      }
      for(let i=0;i<count;i++){
        const u=pitch*(i+.5)-len/2;
        const door=!l&&(k===3&&i<p.doors.length||k===0&&Math.abs(u)<pitch);
        if(door){
          const gap=k===0?1.68:p.doors[i].gap;
          const span=k===0?pitch: pitch/2;
          const mid=k===0?0:u;
          if(k===0&&u<0)continue;
          for(const s of [-1,1])part(mid+s*(span+gap)/2,1.46,-.10,span-gap,2.92,.22,brick);
          part(mid,(H+2.92)/2,-.10,span*2,H-2.92,.22,brick);
          continue;
        }
        const w=pitch*.79,sill=.9,top=3.33,h=top-sill,m=(sill+top)/2;
        part(u,sill/2,-.11,pitch,sill,.24,brick);
        part(u,(top+H)/2,-.11,pitch,H-top,.24,brick);
        for(const s of [-1,1]){
          part(u+s*(pitch+w)/4,m,-.11,(pitch-w)/2,h,.24,brick);
          part(u+s*w/2,m,.02,.085,h,.13,trim);
        }
        part(u,sill,-.02,w+.26,.09,.52,trim);
        part(u,top,.02,w+.09,.07,.14,trim);
        for(let j=0;j<=4;j++)
          part(u+(j/4-.5)*w,m,-.115,j%2?.046:.073,h,.104,metal);
        for(const y of [sill+.055,top-.62,top-.04])
          part(u,y,-.115,w,.063,.104,metal);
        for(let j=0;j<4;j++)
          part(u+(j-1.5)*w/4,m,-.118,w/4,h,1,0xffffff,glazing,pane);
        if(l===1||l===2){
          const gathered=.15+.27*((i*17+l*11+k)%7)/6;
          for(const s of [-1,1])part(u+s*w*(1-gathered)/2,m,-.34,w*gathered,h,1,0xffffff,linen,pane);
        }
      }
    }
  }
  const windows=finish();
  windows.name='学术交流中心 · 玻璃样板';
  return windows;
}
