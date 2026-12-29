// The survey point is the centre of the south wall. Positive v faces the plaza.
// Both landings and the door are inferred from the supplied side elevation.
import { libraryDoor as origin } from './survey.js';

const toe=18.7, lowEnd=13.25, highStart=10.45, top=5, halfWidth=11.15;
const rise=2.25, count=14, tread=(toe-lowEnd)/count, riser=rise/count;
const start=.2, mid=start+rise, finish=mid+rise, pavement=.29;
const piers=[-10.27,-5.42,5.42,10.27];
const ivory='#f4eedf', stone='#d3c9b7', grout='#c9bfae', dark='#334048', steel='#8c9b9e';

function profile(v) {
  if(v<=top)return finish;
  if(v<highStart)return mid+(highStart-v)*rise/(highStart-top);
  if(v<=lowEnd)return mid;
  return start+(toe-v)*rise/(toe-lowEnd);
}

function below(u,v,feet){
  return Math.abs(u)<=halfWidth && v>=0 && v<=highStart && feet<1.1;
}

// Without a previous height, sampling returns the upper walking surface.
// An approach from the side stays on the ground floor under the upper flight.
export function libraryFloor(x,z,feet=Infinity){
  const u=x-origin.x,v=z-origin.z;
  if(Math.abs(u)>halfWidth || v<0 || v>toe)return 0;
  if(below(u,v,feet))return pavement;
  if(v<=top)return finish;
  if(v<highStart)return mid+Math.ceil((highStart-v)/tread)*riser;
  if(v<=lowEnd)return mid;
  return start+Math.ceil((toe-v)/tread)*riser;
}

export function libraryCeiling(x,z,feet){
  const u=x-origin.x,v=z-origin.z;
  if(!below(u,v,feet))return Infinity;
  return profile(v)-(Math.abs(v-4.68)<.33 ? .62 : .39);
}

export function libraryBlocked(x,z,feet,radius=.39){
  const u=Math.abs(x-origin.x),v=z-origin.z;
  if(u>14.7+radius || v<0 || v>toe+.1)return false;
  if(u>11.94-radius && v<4.99+radius)return true;
  if(u>halfWidth+radius)return false;
  if(feet<1.1 && v<=highStart+.55){
    if(v<1.22+radius || v>9.22-radius)return true;
    if(piers.some(px=>Math.hypot(u-px,v-4.68)<.41+radius))return true;
    return false;
  }
  if(v<1.71+radius)return u>2.55-radius;
  return u>7.92-radius;
}

export function buildLibraryEntry(kit){
  const part=name=>{
    const batch=kit.layer(name);
    return (x,y,v,...args)=>batch.box(origin.x+x,y,origin.z+v,...args);
  };
  const stairs=part('入口楼梯'), wall=part('楼梯侧墙与扶手');
  const ground=part('架空门廊'), door=part('首层双开玻璃门');
  const supports=kit.layer('门廊圆柱');
  const round=(u,y,v,d,h,color)=>supports.column(origin.x+u,y,origin.z+v,d,h,d,color);
  // Raked slabs have vertical end cuts, keeping the horizontal landing joints flush.
  const strip=(batch,x,v0,v1,offset,w,h,color,outset=0)=>{
    const a=profile(v0),b=profile(v1);
    const slope=(b-a)/(v1-v0);
    batch(x,(a+b)/2+offset,(v0+v1)/2,w,h,v1-v0+outset,color,0,0,0,slope);
  };
  const spans=[[.12,top],[top,highStart],[highStart,lowEnd],[lowEnd,toe]];
  for(const [v0,v1] of spans){
    if(v0<lowEnd)strip(stairs,0,v0,v1,-.176,22.12,.354,stone);
    for(const side of [-1,1]){
      const edge=side*11.02;
      strip(wall,edge,v0,v1,.253,.26,1.23,ivory);
      strip(wall,edge,v0,v1,.892,.31,.058,stone);
      strip(wall,edge,v0,v1,1.116,.065,.072,dark,.04);
      const posts=Math.ceil((v1-v0)/1.05);
      for(let j=0;j<=posts;j++){
        const v=v0+(v1-v0)*j/posts;
        wall(edge,profile(v)+1.018,v,.045,.214,.044,dark);
      }
      // Fine vertical joints in the light tile on both parapets.
      for(let v=v0+.15;v<v1;v+=.19){
        wall(side*11.152,profile(v)+.253,v,.009,1.226,.012,grout);
      }
      if(v0>=top){
        strip(wall,side*7.96,v0,v1,1.103,.069,.068,steel,.036);
        strip(wall,side*7.96,v0,v1,.253,.069,.052,steel,.036);
        strip(wall,side*8.068,v0,v1,.165,.175,.4,ivory);
        const k=Math.ceil((v1-v0)/.19);
        for(let j=0;j<=k;j++){
          const v=v0+j*(v1-v0)/k;
          wall(side*7.96,profile(v)+.658,v,.039,.897,.038,steel);
        }
      }
    }
  }
  // Independent flights and pink granite nosings, with a level rest in between.
  for(const [edge,datum] of [[toe,start],[highStart,mid]]){
    for(let j=0;j<count;j++){
      const v=edge-(j+.5)*tread;
      const y=datum+(j+1)*riser;
      const height=edge===toe?y:.205;
      stairs(0,y-height/2,v,21.83,height,tread+.003,'#b99b90');
      stairs(0,y-.021,v+tread/2,15.8,.042,.065,'#eddcd0');
      for(const side of [-1,1]){
        stairs(side*7.65,y+.003,v,.42,.018,tread-.01,'#55585c');
        stairs(side*9.52,y+.118,v,2.62,.286,tread+.004,stone);
        stairs(side*9.52,y+.31,v,2.46,.18,tread+.003,j%3?'#59854c':'#608945');
        for(let k=0;k<3;k++){
          stairs(side*(8.77+.72*k),y+.406,v,.34,.108,.16,(j+k)%3?'#8aab50':'#b76147');
        }
      }
    }
  }
  // The lower end sits on a plinth. The rest of the stair is clear underneath.
  stairs(0,mid/2,12.91,22.29,mid,.68,ivory);
  for(const side of [-1,1]){
    for(let j=0;j<count;j++){
      const v=toe-(j+.5)*tread,height=start+j*riser;
      wall(side*11.016,height/2,v,.263,height,tread+.002,ivory);
    }
    for(let v=12.65;v<toe;v+=.19){
      const h=profile(v)-.35;
      if(h>0)wall(side*11.151,h/2,v,.013,h,.012,grout);
    }
    for(let j=0;j<4;j++)wall(side*9.51,mid+.04,highStart+.35+j*.68,2.52,.08,.63,stone);
  }
  for(const [v0,v1] of [[.12,top],[highStart,lowEnd]]){
    const y=profile(v0);
    const n=Math.ceil((v1-v0)/.72);
    for(let j=0;j<n;j++)stairs(0,y+.005,v0+(j+.5)*(v1-v0)/n,21.82,.022,(v1-v0)/n-.013,'#c9b1a3');
  }
  ground(0,pavement/2,4.98,29.3,pavement,9.86,'#b7b2a8');
  for(const s of [-1,1])for(let i=0;i<2;i++){
    ground(s*(14.83+i*.33),.05*(2-i),6.94,.35,.1*(2-i),5.89,stone);
  }
  for(let n=-12;n<=12;n++)ground(n*1.17,pavement+.002,5.07,.012,.008,9.5,baseJoint);
  ground(0,4.23,4.68,22.03,.34,.61,ivory);
  for(const x of piers){
    round(x,2.18,4.68,.784,4.12,ivory);
    round(x,.415,4.68,.86,.26,stone);
    round(x,4.012,4.68,.84,.16,stone);
    for(let k=0;k<11;k++)round(x,.68+k*.297,4.68,.789,.012,grout);
  }
  // Warm ceiling fittings recessed under the top landing.
  for(const x of [-8,-3.15,0,3.15,8]){
    ground(x,4.32,2.75,.87,.07,.32,dark);
    ground(x,4.278,2.75,.78,.04,.253,'#fff1bc');
  }

  // Fixed sidelights and a continuous transom frame the two hinged leaves.
  door(0,2.18,.68,10.68,4.08,.46,ivory);
  door(0,2.11,.93,9.43,3.64,.085,dark);
  for(const s of [-1,1]){
    door(s*5.075,2.14,1.01,.54,3.92,.32,ivory);
    for(const [cx,w] of [[.621,1.204],[2.084,1.589],[3.81,1.72]]){
      const x=s*cx;
      door(x,1.612,1.01,w,2.591,.076,frameColor);
      door(x,1.619,1.061,w-.099,2.45,.054,cx<1?'#496372':'#3a5563');
      door(x,3.39,1.028,w,.864,.079,'#63818b');
      door(x,1.33,1.097,w-.1,.083,.014,'#bfd3ce');
      door(x,.408,1.099,w-.028,.13,.021,steel);
      door(x+s*(w/2-.034),1.616,1.107,.038,2.585,.034,'#afbdbe');
    }
    for(const x of [1.262,2.93,4.69])door(s*x,2.1,1.072,.078,3.58,.119,frameColor);
    door(s*.035,1.623,1.101,.048,2.58,.044,steel);
    for(const h of [.56,2.61])door(s*1.165,h,1.134,.116,.19,.056,steel);
    for(const h of [1.05,1.91])door(s*.185,h,1.174,.04,.046,.174,steel);
    door(s*.185,1.48,1.259,.053,.943,.052,'#e2e6dd');
  }
  door(0,2.919,1.09,9.42,.093,.118,frameColor);
  door(0,3.85,1.079,9.43,.095,.123,frameColor);
  door(0,3.39,1.085,.074,.88,.088,frameColor);
  door(0,.313,1.212,2.52,.045,.41,steel);
}
const baseJoint='#a39d91',frameColor='#354347';

// Additional surfaces belonging only to the Blender exterior.
export const libraryExterior = {
  floor(x,z) {
    const offset=Math.abs(Math.abs(x-origin.x)-12.5), v=z-origin.z;
    if(offset<=1.9 && v>=-42.358 && v<=-35.358)
      return finish*Math.ceil((v+42.358)*4)/28;
    return null;
  },
  blocked(x,z,r,feet) {
    const u=Math.abs(x-origin.x), v=z-origin.z;
    if(v>5 && v<toe && !below(u,v,feet) && u>6-r && u<8.45+r)return true;
    if(Math.abs(v-2.65)<.58+r && feet<finish){
      for(let i=0;i<=6;i++)if(Math.abs(u-15-i*35.6/6)<.5+r)return true;
    }
    if(v>=-42.358 && v<=-35.358){
      const offset=Math.abs(u-12.5);
      if(offset>1.9-r && offset<2.25+r)return true;
    }
    return v>-35.36 && v<0 && Math.abs(x-origin.x-56.32)<r+.12;
  },
  ceiling:()=>Infinity,
  update:()=>'',
};
