import * as T from 'three';

const smooth=T.MathUtils.smoothstep;
const oval=(x,y,z,w,h,d)=>(Math.sqrt((x/w)**2+(y/h)**2+(z/d)**2)-1)*Math.min(w,h,d);
function join(a,b,r){
  const h=Math.max(0,r-Math.abs(a-b));
  return Math.min(a,b)-h*h/(4*r);
}

// Bind pose with the arms slightly spread. Only blend the upper arm into
// the shoulder; the moving hands need clearance from the belly.
function field(x,y,z){
  x=Math.abs(x);
  let f=oval(x,y-.48,z-.035,.378,.38,.401);
  f=join(f,oval(x,y-.83,z+.04,.325,.428,.288),.145);
  f=join(f,oval(x,y-1.225,z-.097,.377,.352,.4),.105);
  f=join(f,oval(x,y-1.065,z-.299,.351,.205,.302),.079);
  if(y<.97){
    const u=x-.41,v=y-.625;
    const arm=oval(.918*u+.396*v,.918*v-.396*u,z,.096,.274,.115);
    f=join(f,arm,.016+.095*smooth(y,.57,.8));
  }
  if(y<.64){
    const leg=oval(x-.216,y-.184,z,.137,.21,.164);
    const foot=oval(x-.216,y-.073,z-.04,.14,.083,.18);
    f=join(f,join(leg,foot,.045),.088);
    f=Math.max(f,-y);
  }
  if(z<0){
    const t=Math.min(1,Math.max(0,(-z-.20)/.5));
    const tail=Math.sqrt(x*x+(y-.318-.118*t*t)**2+(z+.20+.5*t)**2)-(.185-.131*t);
    f=join(f,tail,.099);
  }
  return f;
}

// Surface nets: one shared vertex per crossing cell, a quad for every
// sign-changing lattice edge. Only built once, not during animation.
let cached;
export function dragonSkin(){
  if(cached)return cached;
  const nx=64,ny=84,nz=74,step=.021;
  const strides=[1,nx,nx*ny],offsets=[0,1,nx,nx+1,nx*ny,nx*ny+1,nx*ny+nx,nx*ny+nx+1];
  const values=new Float32Array(nx*ny*nz),ids=new Uint32Array(values.length);
  const xyz=[],faces=[],weights=[],bones=[],colors=[];
  const color=new T.Color(),gold=new T.Color(0xffb72e),lemon=new T.Color(0xffce44),cream=new T.Color(0xfff9ef);
  for(let k=0,i=0;k<nz;k++)for(let j=0;j<ny;j++)for(let h=0;h<nx;h++){
    values[i++]=field((h-31.5)*step,(j-3.5)*step,(k-39.5)*step);
  }
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let h=0;h<nx-1;h++){
    const i=h+j*nx+k*nx*ny;
    let mask=0;
    for(let v=0;v<8;v++)if(values[i+offsets[v]]<0)mask|=1<<v;
    if(!mask || mask===255)continue;
    let x=0,y=0,z=0,n=0;
    for(let v=0;v<8;v++)for(let axis=0;axis<3;axis++){
      const bit=1<<axis;
      if(v&bit)continue;
      const a=values[i+offsets[v]],b=values[i+offsets[v+bit]];
      if((a<0)===(b<0))continue;
      const t=a/(a-b);
      x+=(v&1)+(axis===0?t:0);
      y+=((v>>1)&1)+(axis===1?t:0);
      z+=(v>>2)+(axis===2?t:0);n++;
    }
    x=(h-31.5+x/n)*step;y=(j-3.5+y/n)*step;z=(k-39.5+z/n)*step;
    const id=ids[i]=xyz.length/3;
    xyz.push(x,y,z);
    for(let axis=0;axis<3;axis++){
      if((values[i]<0)===(values[i+strides[axis]]<0))continue;
      const u=strides[(axis+1)%3],v=strides[(axis+2)%3];
      const a=ids[i-u],b=ids[i-v],c=ids[i-u-v];
      if(values[i]<0)faces.push(id,a,c,id,c,b);
      else faces.push(id,b,c,id,c,a);
    }
    const patch=z>.2?1-smooth(Math.hypot(x/.236,(y-.46)/.297),.9,1.1):0;
    color.copy(gold).lerp(lemon,smooth(y,.2,1.54)).lerp(cream,patch).toArray(colors,colors.length);
    const side=x>0?1:0;
    const arm=smooth(Math.abs(x),.349,.425)*(1-smooth(y,.645,.88))*smooth(y,.32,.386)*(1-smooth(Math.abs(z),.114,.19));
    const leg=(1-smooth(y,.111,.359))*smooth(Math.abs(x),.02,.12)*(1-smooth(Math.abs(z),.19,.305));
    const tail=1-smooth(z,-.52,-.274),head=smooth(y,.86,1.104);
    const limb=arm>leg?arm:leg,spine=Math.max(tail,head)*(1-limb);
    bones.push(0,arm>leg?3+side:5+side,tail>head?2:1,0);
    weights.push(1-limb-spine,limb,spine,0);
  }
  const geometry=new T.BufferGeometry();geometry.setIndex(faces);
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(bones,4));
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  geometry.computeVertexNormals();
  cached=geometry;return geometry;
}
