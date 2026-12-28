import * as T from 'three';

const smooth=T.MathUtils.smoothstep;
const oval=(x,y,z,w,h,d)=>(Math.sqrt((x/w)**2+(y/h)**2+(z/d)**2)-1)*Math.min(w,h,d);
function join(a,b,r){
  const h=Math.max(0,r-Math.abs(a-b));
  return Math.min(a,b)-h*h/(4*r);
}

// Orthographic measurements from the supplied 1126 × 585 turnaround.
// Rows are image y, front half-width, left and right edges in the side view.
// Interpolating squared radii keeps the poles rounded.
const px=337,center=184;
function profile(keys){
  const samples=keys.map(([v,w,l,r])=>[(570-v)/px,(w/px)**2,((r-l)/(2*px))**2,(center-(l+r)/2)/px]).reverse();
  return y=>{
    let i=1;
    while(i<samples.length-1 && y>samples[i][0])i++;
    const a=samples[i-1],b=samples[i],prev=samples[i-2]||a,next=samples[i+1]||b;
    const span=b[0]-a[0],t=T.MathUtils.clamp((y-a[0])/span,0,1);
    function at(k){
      const m=span*(b[k]-prev[k])/(b[0]-prev[0]);
      const n=span*(next[k]-a[k])/(next[0]-a[0]);
      return a[k]+t*(m+t*(3*(b[k]-a[k])-2*m-n+t*(m+n+2*(a[k]-b[k]))));
    }
    return {w2:Math.max(0,at(1)),d2:Math.max(0,at(2)),z:at(3),
      outside:Math.max(0,samples[0][0]-y,y-samples[samples.length-1][0])};
  };
}
const headSection=profile([
  [38,0,164,164],[42,39,128,200],[50,62,106,221],[70,90,68,252],
  [90,104,50,268],[110,113,40,279],[140,122,36,288],[165,127,31,292],
  [198,129,21,293],[220,125,24,292],[240,114,30,285],[257,96,41,259],
  [270,71,56,209],[276,43,73,166],[279,0,104,104]
]);
const bodySection=profile([
  [154,0,213,213],[190,85,139,277],[219,107,121,290],[247,112,115,292],
  [263,110,117,291],[280,111,114,290],[310,112,100,290],[344,122,82,290],
  [379,134,68,291],[421,140,61,296],[449,139,67,300],[475,132,81,297],
  [498,114,103,283],[518,78,132,252],[532,0,190,190]
]);
function sectionField(x,z,section){
  const {w2,d2,z:offset}=section;
  const ratio=d2>.00001?w2/d2:1;
  return (x*x+ratio*(z-offset)**2-w2)/(Math.sqrt(w2)+.32)+2*section.outside;
}

export function faceFront(x,y){
  const {w2,d2,z}=headSection(y);
  return z+Math.sqrt(Math.max(0,d2*(1-x*x/w2)));
}

function armField(x,y,z){
  const t=T.MathUtils.clamp((.85-y)/.353,0,1);
  const center=.304+.199*(1-(1-t)**1.73)-.9*Math.max(0,y-.85);
  const r=.085-.033*t;
  const dy=Math.max(0,y-.85,.497-y);
  return oval(x-center,dy,z+.089-.004*t,r,.099,.14-.019*t);
}

// All cells in a horizontal slice share the same profile.
function slice(y){
  return {body:bodySection(y),head:headSection(y)};
}
function field(x,y,z,{body,head}=slice(y)){
  x=Math.abs(x);
  let f=sectionField(x,z,body);
  if(y>.8){
    let h=sectionField(x,z,head);
    if(z>.23 && y>1.02 && y<1.47){
      // Shallow recessed sockets, a soft lower lid, and smile dimples.
      const r2=((x-.178)/.089)**2+((y-1.278)/.078)**2;
      h+=(.027*Math.exp(-r2*1.25)-.005*Math.exp(-((r2-1.04)**2)*2.6)
        +.005*Math.exp(-(((x-.139)/.018)**2+((y-1.112)/.018)**2)))*smooth(z,.23,.33);
    }
    f=join(f,h,.038);
  }
  if(y>.31 && y<1.05){
    f=join(f,armField(x,y,z),.005+.121*smooth(y,.536,.85));
  }
  if(y<.57){
    const w=.134+.029*smooth(y,.08,.39);
    const leg=oval(x-.243,Math.max(0,y-.214),z+.001,w,.202,.189);
    f=join(f,leg,.062);
    f=Math.max(f,-y);
  }
  if(z<-.06){
    const t=T.MathUtils.clamp((-z-.222)/.335,0,1);
    const tail=Math.hypot(x,y-.22+.089*t-.097*t*t*t,z+.222+.335*t)-(.16-.098*t-.034*t*t);
    f=join(f,tail,.068);
  }
  return f;
}

// Surface nets: one shared vertex per crossing cell, a quad for every
// sign-changing lattice edge. Only built once, not during animation.
let cached;
export function dragonSkin(){
  if(cached)return cached;
  const nx=132,ny=182,nz=130,step=.009;
  const strides=[1,nx,nx*ny],offsets=[0,1,nx,nx+1,nx*ny,nx*ny+1,nx*ny+nx,nx*ny+nx+1];
  const values=new Float32Array(nx*ny*nz),ids=new Uint32Array(values.length);
  const xyz=[],faces=[],weights=[],bones=[],colors=[];
  const color=new T.Color(),highlight=new T.Color(0xfff39f),peach=new T.Color(0xff952b),gold=new T.Color(0xf4a008),lemon=new T.Color(0xffd329),cream=new T.Color(0xffde78);
  const slices=Array.from({length:ny},(_,j)=>slice((j-3.5)*step));
  for(let k=0,i=0;k<nz;k++)for(let j=0;j<ny;j++)for(let h=0;h<nx;h++){
    values[i++]=field((h-65.5)*step,(j-3.5)*step,(k-68.5)*step,slices[j]);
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
    x=(h-65.5+x/n)*step;y=(j-3.5+y/n)*step;z=(k-68.5+z/n)*step;
    const id=ids[i]=xyz.length/3;
    xyz.push(x,y,z);
    for(let axis=0;axis<3;axis++){
      if((values[i]<0)===(values[i+strides[axis]]<0))continue;
      const u=strides[(axis+1)%3],v=strides[(axis+2)%3];
      const a=ids[i-u],b=ids[i-v],c=ids[i-u-v];
      if(values[i]<0)faces.push(id,a,c,id,c,b);
      else faces.push(id,b,c,id,c,a);
    }
    const patch=z>.136?1-smooth(Math.hypot(x/.283,(y-.48)/.281),.935,1.054):0;
    const cheek=Math.exp(-(((Math.abs(x)-.236)/.083)**2+((y-1.115)/.068)**2))*smooth(z,.2,.34);
    const chin=Math.exp(-(((y-.837)/.064)**2+(x/.247)**2))*smooth(z,.01,.108);
    const lip=Math.exp(-(((y-1.096-.017*(x/.141)**2)/.014)**2))*(1-smooth(Math.abs(x),.134,.157))*smooth(z,.39,.442);
    const backGlow=Math.exp(-((x/.23)**2+((y-.456)/.264)**2))*(1-smooth(z,-.33,-.22));
    const socket=Math.exp(-(((Math.abs(x)-.175)/.089)**2+((y-1.278)/.088)**2))*smooth(z,.2,.3);
    const underarm=smooth(Math.abs(x),.283,.405)*(1-smooth(Math.abs(x),.414,.51))
      *smooth(y,.34,.46)*(1-smooth(y,.61,.824))*(1-smooth(Math.abs(z+.056),.08,.235));
    const sole=1-smooth(y,.004,.137);
    const crown=smooth(y,1.433,1.604);
    color.copy(gold).lerp(lemon,smooth(y,.29,1.53)).lerp(peach,.36*cheek).lerp(highlight,.66*crown).lerp(lemon,.82*backGlow).lerp(cream,patch)
      .multiplyScalar(1-.36*chin-.54*socket-.25*underarm-.17*sole-.21*lip).toArray(colors,colors.length);
    const side=x>0?1:0;
    const arm=(1-smooth(armField(Math.abs(x),y,z),.002,.046))*(1-smooth(y,.64,.88));
    const leg=(1-smooth(y,.11,.36))*smooth(Math.abs(x),.04,.13)*(1-smooth(Math.abs(z),.195,.3));
    const tail=(1-smooth(z,-.364,-.219))*(1-smooth(y,.28,.427)),head=smooth(y,.829,1.043);
    const limb=arm>leg?arm:leg,spine=Math.max(tail,head)*(1-limb);
    bones.push(0,arm>leg?3+side:5+side,tail>head?2:1,0);
    weights.push(1-limb-spine,limb,spine,0);
  }
  const geometry=new T.BufferGeometry();geometry.setIndex(faces);
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(bones,4));
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  // Sample the implicit surface gradient instead of shading the cell diagonals.
  const normals=new Float32Array(xyz.length),normal=new T.Vector3(),d=step*.71;
  for(let i=0;i<xyz.length;i+=3){
    const x=xyz[i],y=xyz[i+1],z=xyz[i+2];
    const section=slice(y);
    normal.set(field(x+d,y,z,section)-field(x-d,y,z,section),field(x,y+d,z)-field(x,y-d,z),
      field(x,y,z+d,section)-field(x,y,z-d,section)).normalize().toArray(normals,i);
    // Bake warm occlusion into creases where limbs approach the torso.
    const probe=.057;
    const clearance=field(x+normal.x*probe,y+normal.y*probe,z+normal.z*probe);
    const occlusion=1-smooth(clearance,0,probe*.74);
    colors[i]*=1-.18*occlusion;
    colors[i+1]*=1-.35*occlusion;
    colors[i+2]*=1-.48*occlusion;
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('normal',new T.BufferAttribute(normals,3));
  cached=geometry;return geometry;
}
