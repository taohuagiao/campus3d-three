import * as T from 'three';
import bank from '../assets/landscape/west-lake/bank.json' with {type:'json'};
import {texture} from './indoor-kit.js';
import {seeded,turf} from './vegetation.js';

export const westLakeId='ground-28';
const count=bank.length/6;
const at=(i,k)=>bank[(i%count)*6+k];

// The two bank triangles in each cell also serve as the walking surface.
function gradeIndex(){
  const cells=new Map();
  const key=(x,z)=>Math.floor(x/4)*4096+Math.floor(z/4);
  function add([x,y,z],[u,h,v],[a,b,c]){
    const dx=u-x,dz=v-z,ax=a-x,az=c-z,det=dx*az-dz*ax;
    if(Math.abs(det)<1e-7)return;
    const height=(X,Z)=>{
      const s=((X-x)*az-(Z-z)*ax)/det,t=(dx*(Z-z)-dz*(X-x))/det;
      return s>=0&&t>=0&&s+t<=1?y+s*(h-y)+t*(b-y):0;
    };
    for(let i=Math.floor(Math.min(x,u,a)/4);i<=Math.floor(Math.max(x,u,a)/4);i++)
      for(let j=Math.floor(Math.min(z,v,c)/4);j<=Math.floor(Math.max(z,v,c)/4);j++){
        const id=i*4096+j;
        if(!cells.has(id))cells.set(id,[]);
        cells.get(id).push(height);
      }
  }
  return {add,height(x,z){
    const list=cells.get(key(x,z));let y=0;
    if(list)for(const fn of list)y=Math.max(y,fn(x,z));
    return y;
  }};
}

// R: proximity to the surveyed shoreline. G: canopy coverage for reflected foliage.
function shoreMask(originX=-320,originZ=-80){
  const size=512,data=new Uint8Array(size*size*4);
  function dab(x,z,r,channel){
    const a=(x-originX)*2,b=(z-originZ)*2;
    for(let j=Math.max(0,Math.floor(b-r));j<=Math.min(size-1,b+r);j++)
      for(let i=Math.max(0,Math.floor(a-r));i<=Math.min(size-1,a+r);i++){
        const k=4*(j*size+i)+channel;
        data[k]=Math.max(data[k],255*(1-((a-i)**2+(b-j)**2)/(r*r)));
      }
  }
  const map=new T.DataTexture(data,size,size);
  map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
  return {map,dab};
}

// Filter the fine ripples at grazing angles instead of aliasing them into stripes.
let sharedNoise;
function noiseMap(){
  const n=256,bytes=new Uint8Array(n*n*4),rnd=seeded(728);
  for(let i=0;i<bytes.length;i++)bytes[i]=rnd()*256;
  const map=new T.DataTexture(bytes,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
}

function concrete(){
  const map=texture('west-lake-cap',1024,256,ctx=>{
    const rnd=seeded(9281);
    ctx.fillStyle='#f2eadb';ctx.fillRect(0,0,1024,256);
    for(let i=0;i<32000;i++){
      ctx.fillStyle=i%3?'#513a2226':'#ffffff85';
      ctx.fillRect(rnd()*1024,rnd()*256,1+2*rnd(),1+2*rnd());
    }
    for(let i=0;i<95;i++){
      ctx.fillStyle='#5940280f';ctx.fillRect(rnd()*1024,0,1+24*rnd(),40+rnd()*143);
    }
    ctx.fillStyle='#41332680';ctx.fillRect(0,0,3,256);
  });
  map.wrapS=T.RepeatWrapping;
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.013,vertexColors:true,roughness:.95});
}

function lakeMaterial(mask,time,offset){
  return new T.ShaderMaterial({fog:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),mask:{value:mask},origin:{value:offset},noiseTex:{value:sharedNoise??=noiseMap()},time},
    vertexShader:`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      #include <fog_pars_vertex>
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        vec4 mvPosition=viewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <logdepthbuf_pars_fragment>
      #include <fog_pars_fragment>
      uniform sampler2D noiseTex;
      uniform sampler2D mask;
      uniform vec2 origin;
      uniform float time;
      varying vec3 world;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p=world.xz;
        vec3 eye=normalize(cameraPosition-world);
        vec2 wind=vec2(.0018,-.0007)*time;
        vec2 swell=texture2D(noiseTex,p*.0016+wind*.3).rg-.5;
        vec2 ripple=texture2D(noiseTex,p*vec2(.012,.035)+wind+swell*.003).ba-.5;
        vec2 crossWave=texture2D(noiseTex,mat2(.78,.63,-.63,.78)*p*vec2(.027,.064)-wind*2.).rg-.5;
        vec2 slope=.86*swell+1.8*ripple+1.1*crossWave;
        vec3 n=normalize(vec3(.049*slope.x,1.,.068*slope.y));
        vec3 ray=reflect(-eye,n);
        vec2 uv=(p-origin)/256.;
        float bank=texture2D(mask,uv).r;
        float canopy=texture2D(mask,uv+(ray.xz*5.+slope*1.5)/256.).g;
        float grazing=1.-clamp(dot(n,eye),0.,1.);
        vec3 sky=mix(vec3(.38,.54,.68),vec3(.12,.29,.53),smoothstep(.0,.6,ray.y));
        sky=mix(sky,vec3(.057,.112,.041),canopy*.86);
        vec3 lake=mix(vec3(.049,.145,.143),vec3(.16,.19,.108),bank*bank);
        vec3 color=mix(lake,sky,.15+.53*pow(grazing,3.));
        color*=1.+.17*slope.y-.19*canopy+.07*swell.x;
        color+=vec3(1.,.91,.7)*pow(max(dot(ray,normalize(vec3(-.48,.51,.69))),0.),320.);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`});
}

export function dressWestLake(group,water,plants,obstacles){
  const grade=gradeIndex(),mask=shoreMask(),rnd=seeded(2839);
  const positions=[[],[]],colors=[],uv=[],trees=[];
  let length=0;
  for(let i=0;i<count;i++){
    const [x,,z]=at(i,0);mask.dab(x,z,14,0);
    const [nx,,nz]=at(i+1,0),end=length+Math.hypot(nx-x,nz-z);
    for(let k=0;k<5;k++){
      const a=at(i,k),b=at(i+1,k),c=at(i+1,k+1),d=at(i,k+1);
      const lawn=k===4;
      positions[lawn?1:0].push(...a,...b,...c,...a,...c,...d);
      if(k>=3){grade.add(a,b,c);grade.add(a,c,d)}
      if(!lawn){
        const profile=[0,.37,.46,.55,1],lo=profile[k],hi=profile[k+1];
        const u=length/3.6,v=end/3.6;
        uv.push(u,lo,v,lo,v,hi,u,lo,v,hi,u,hi);
        const tint=new T.Color([0x715439,0xaa7950,0xc79761,0xd2a570][k]).multiplyScalar(.91+.13*rnd());
        for(let j=0;j<6;j++)colors.push(tint.r,tint.g,tint.b);
      }
    }
    length=end;
  }
  for(const [i,vertices] of positions.entries()){
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.computeVertexNormals();
    if(!i){
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    }
    const mesh=new T.Mesh(geo,i?turf(geo):concrete());
    mesh.name=i?'西湖 · 临水草坡':'西湖 · 混凝土压顶与水线';mesh.receiveShadow=true;group.add(mesh);
  }
  for(let i=0;i<count;i++){
    const [x,,z]=at(i,4),[u,,v]=at(i,5),width=Math.hypot(u-x,v-z);
    if(width<.85)continue;
    // Low continuous border, punctuated by clear views from the paths.
    const [nx,,nz]=at(i+1,4);
    for(let j=0;j<2;j++){
      const t=(.28+.19*rnd())/width;
      const a=x+(u-x)*t+(nx-x)*j*.45,b=z+(v-z)*t+(nz-z)*j*.45;
      const h=grade.height(a,b);
      if(h>.09)plants.bush(a,h+.12,b,.88+rnd()*.33,.28+rnd()*.18,.94,0x759b43,rnd()*Math.PI);
    }
    for(let j=0;j<width*1.5;j++){
      const t=.08+.84*rnd(),a=x+(u-x)*t,b=z+(v-z)*t,h=grade.height(a,b);
      if(h<.08)continue;
      plants.grass(a,h,b);
      if(rnd()<.67)plants.bush(a,h+.11,b,.55+rnd()*.48,.21+.18*rnd(),.6,0x689645,rnd()*Math.PI);
    }
    if(width<2.7||rnd()>.22)continue;
    const a=x+(u-x)*.58,b=z+(v-z)*.58;
    if(trees.some(([tx,tz])=>Math.hypot(tx-a,tz-b)<8))continue;
    trees.push([a,b]);mask.dab(a,b,19,1);
    plants.tree(a,grade.height(a,b)-.05,b,1.02+rnd()*.35,false,1.16+rnd()*.33);
    obstacles.push([[[a-.16,b-.16],[a+.16,b-.16],[a+.16,b+.16],[a-.16,b+.16]]]);
  }
  return {height:grade.height,animate:surfaceMotion(water,mask)};
}

export function dressPond(water,ring){
  const x=ring[0][0]-128,z=ring[0][1]-128,mask=shoreMask(x,z);
  for(let i=1;i<ring.length;i++){
    const [u,v]=ring[i-1],dx=ring[i][0]-u,dz=ring[i][1]-v;
    const steps=Math.ceil(Math.hypot(dx,dz));
    for(let j=0;j<steps;j++){
      mask.dab(u+dx*j/steps,v+dz*j/steps,9,0);
      mask.dab(u+dx*j/steps,v+dz*j/steps,14,1);
    }
  }
  return surfaceMotion(water,mask,new T.Vector2(x,z));
}

function surfaceMotion(water,mask,offset=new T.Vector2(-320,-80)){
  const time={value:0};
  water.material=lakeMaterial(mask.map,time,offset);water.receiveShadow=false;
  const view=new T.Frustum(),matrix=new T.Matrix4();
  water.geometry.computeBoundingBox();
  const bounds=water.geometry.boundingBox.clone().translate(water.position);
  let elapsed=0;
  return function animate(dt,camera){
    elapsed+=dt;
    if(elapsed<1/24||bounds.distanceToPoint(camera.position)>190)return false;
    view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    if(!view.intersectsBox(bounds))return false;
    time.value+=Math.min(.1,elapsed);elapsed=0;return true;
  };
}
