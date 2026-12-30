import * as T from 'three';
import bank from '../assets/landscape/west-lake/bank.json' with {type:'json'};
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
function shoreMask(){
  const size=512,data=new Uint8Array(size*size*4);
  function dab(x,z,r,channel){
    const a=(x+320)*2,b=(z+80)*2;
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

function lakeMaterial(mask,time){
  return new T.ShaderMaterial({fog:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),mask:{value:mask},time},
    vertexShader:`
      #include <fog_pars_vertex>
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        vec4 mvPosition=viewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      #include <fog_pars_fragment>
      uniform sampler2D mask;
      uniform float time;
      varying vec3 world;
      void main(){
        vec2 p=world.xz;
        vec3 eye=normalize(cameraPosition-world);
        float fade=1.-smoothstep(35.,175.,distance(cameraPosition,world));
        vec2 slope=vec2(sin(dot(p,vec2(3.7,6.1))+time),cos(dot(p,vec2(-1.4,9.3))-time*1.23));
        slope+=fade*vec2(cos(12.*p.x+17.*p.y+time*1.7),sin(31.*p.y+6.*p.x+time*2.+slope.x));
        vec3 n=normalize(vec3(.031*slope.x,1.,.046*slope.y));
        vec3 ray=reflect(-eye,n);
        vec2 uv=(p+vec2(320.,80.))/256.;
        float bank=texture2D(mask,uv).r;
        float canopy=texture2D(mask,uv+(ray.xz*5.+slope*.66)/256.).g;
        vec3 sky=mix(vec3(.56,.73,.84),vec3(.12,.36,.68),smoothstep(0.,.78,ray.y));
        sky=mix(sky,vec3(.065,.135,.066),canopy*.9);
        vec3 lake=mix(vec3(.028,.119,.155),vec3(.19,.215,.092),bank*bank);
        float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),3.);
        vec3 color=mix(lake,sky,.18+.59*fresnel);
        color*=1.+.065*slope.y-.22*canopy;
        color+=vec3(1.,.91,.7)*pow(max(dot(ray,normalize(vec3(-.48,.51,.69))),0.),420.);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`});
}

export function dressWestLake(group,water,plants,obstacles){
  const grade=gradeIndex(),mask=shoreMask(),rnd=seeded(2839);
  const positions=[[],[]],colors=[],trees=[];
  for(let i=0;i<count;i++){
    const [x,,z]=at(i,0);mask.dab(x,z,17,0);
    for(let k=0;k<5;k++){
      const a=at(i,k),b=at(i+1,k),c=at(i+1,k+1),d=at(i,k+1);
      const lawn=k===4;
      positions[lawn?1:0].push(...a,...b,...c,...a,...c,...d);
      if(k>=3){grade.add(a,b,c);grade.add(a,c,d)}
      if(!lawn){
        const tint=new T.Color([0x715439,0xaa7950,0xc79761,0xd2a570][k]).multiplyScalar(.91+.13*rnd());
        for(let j=0;j<6;j++)colors.push(tint.r,tint.g,tint.b);
      }
    }
  }
  for(const [i,vertices] of positions.entries()){
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.computeVertexNormals();
    if(!i)geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    const mesh=new T.Mesh(geo,i?turf(geo):new T.MeshStandardMaterial({vertexColors:true,roughness:.92}));
    mesh.name=i?'西湖 · 临水草坡':'西湖 · 混凝土压顶与水线';mesh.receiveShadow=true;group.add(mesh);
  }
  for(let i=0;i<count;i++){
    const [x,,z]=at(i,4),[u,,v]=at(i,5),width=Math.hypot(u-x,v-z);
    if(width<.85)continue;
    for(let j=0;j<width*1.5;j++){
      const t=.08+.84*rnd(),a=x+(u-x)*t,b=z+(v-z)*t,h=grade.height(a,b);
      if(h<.08)continue;
      plants.grass(a,h,b);
      if(rnd()<.45)plants.bush(a,h+.11,b,.55+rnd()*.48,.21+.18*rnd(),.6,0x689645,rnd()*Math.PI);
    }
    if(width<2.7||rnd()>.22)continue;
    const a=x+(u-x)*.58,b=z+(v-z)*.58;
    if(trees.some(([tx,tz])=>Math.hypot(tx-a,tz-b)<8))continue;
    trees.push([a,b]);mask.dab(a,b,19,1);
    plants.tree(a,grade.height(a,b)-.05,b,1.02+rnd()*.35,false,1.16+rnd()*.33);
    obstacles.push([[[a-.16,b-.16],[a+.16,b-.16],[a+.16,b+.16],[a-.16,b+.16]]]);
  }
  const time={value:0};
  water.material=lakeMaterial(mask.map,time);water.receiveShadow=false;
  const view=new T.Frustum(),matrix=new T.Matrix4();
  water.geometry.computeBoundingBox();
  const bounds=water.geometry.boundingBox.clone().translate(water.position);
  let elapsed=0;
  return {height:grade.height,animate(dt,camera){
    elapsed+=dt;
    if(elapsed<1/24||bounds.distanceToPoint(camera.position)>190)return false;
    view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    if(!view.intersectsBox(bounds))return false;
    time.value+=Math.min(.1,elapsed);elapsed=0;return true;
  }};
}
