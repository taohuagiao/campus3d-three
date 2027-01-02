import { TorusGeometry } from 'three';
import { builder, lit, shade } from './indoor-kit.js';

// Match the existing window repeat. End bays on the north side open to the stairs.
export function talentPlan({minX,maxX,minZ,maxZ,cz}){
  const count=Math.round((maxX-minX)/4.4),pitch=(maxX-minX)/count;
  const rooms=[],flights=[],aisle=2.8;
  for(let i=0;i<count;i++){
    const x=minX+(i+.5)*pitch;
    for(const dir of [-1,1]){
      if(dir<0&&(i===0||i===count-1)){
        flights.push({x,z:minZ+5.7,dir,half:pitch/2-.12});
        continue;
      }
      // Return partitions end at the inner face of the gable.
      const inset=i===0?.09:i===count-1?-.09:0;
      rooms.push({x:x+inset/2,z:cz+dir*aisle/2,w:pitch-Math.abs(inset),dir,d:(maxZ-minZ-aisle)/2-.09});
    }
  }
  return {rooms,stair:flights[0],flights,roomsAt:l=>l?rooms:[],pitch,count};
}

// Local bicycle frame in the YZ plane. All wheels and tubes share instance batches.
function bicycle(box,tyre,x,z,color){
  const black=0x283034,alloy=0x9aa6a8;
  function tube(y1,z1,y2,z2,t,c,dx=0){
    box(x+dx,(y1+y2)/2,z+(z1+z2)/2,t,t,Math.hypot(y2-y1,z2-z1),c,
      undefined,0,0,-Math.atan2(y2-y1,z2-z1));
  }
  for(const hub of [-.52,.52]){
    box(x,.33,z+hub,1,1,1,black,undefined,0,Math.PI/2,0,tyre);
    for(let i=0;i<6;i++){
      const a=i*Math.PI/6;
      box(x,.33,z+hub,.008,.008,.61,alloy,undefined,0,0,a);
    }
    box(x,.33,z+hub,.14,.06,.06,black);
  }
  for(const dx of [-.05,.05]){
    tube(.33,-.52,.34,-.05,.025,color,dx);
    tube(.33,-.52,.75,-.19,.023,color,dx);
    tube(.33,.52,.73,.38,.029,alloy,dx);
  }
  tube(.34,-.05,.87,-.23,.041,color);
  tube(.34,-.05,.68,.4,.054,color);
  tube(.63,-.15,.76,.36,.035,color);
  tube(.68,.4,1.02,.31,.033,alloy);
  tube(.34,-.05,.15,-.02,.022,black,.08);
  box(x+.08,.15,z-.02,.14,.028,.072,black);
  box(x,.89,z-.23,.17,.064,.25,black);
  box(x,1.02,z+.31,.57,.034,.035,alloy);
  for(const s of [-1,1])box(x+s*.23,1.02,z+.31,.13,.044,.049,black);
  tube(.33,-.12,.01,-.27,.018,black,-.075);
  box(x,.006,z,.48,.005,1.93,0xffffff,shade());
}

export function cycleDeck(root,bounds,plan,H,blocks){
  const {minX,maxX,minZ,maxZ,cx,cz}=bounds;
  const {pitch,count}=plan,{box,finish}=builder();
  const tyre=new TorusGeometry(.307,.023,6,28);
  const height=H-.16;
  const width=maxX-minX;
  box(cx,-.08,cz,width,.15,maxZ-minZ,0x94948d);
  // Keep both centre lines clear, including the route from the street to the stairs.
  for(const z of [minZ+.26,cz-2.25,cz+2.25,maxZ-.26]){
    box(cx,height-.15,z,width,.3,.48,0xede9df);
    for(let i=0;i<=count;i++){
      if(Math.min(i,count-i)%2 && Math.abs(i-count/2)>1)continue;
      const x=minX+.26+(width-.52)*i/count;
      if(z<minZ+1&&(i===0||i===count))continue;
      box(x,height/2,z,.48,height,.48,0xf2efe5);
      box(x,.18,z,.5,.36,.5,0x858889);
      blocks.push([x,z,.25,.25]);
    }
  }
  for(const dz of [-6,0,6])for(let u=-2;u<=2;u++)
    box(cx+u*pitch*2,height-.05,cz+dz,1.2,.08,.16,0xf4fcff,lit);
  const colors=[0x396e87,0xc65942,0x283b41,0xd8b548,0x71a593];
  for(const [side,dz,n] of [[-1,6,5],[1,6,3],[-1,-7,3],[1,-7,4]]){
    const mid=cx+side*pitch*2,z=cz+dz;
    for(const s of [-1,1])box(mid,.005,z+s,4.6,.008,.055,0xe6c47a);
    for(let i=0;i<n;i++){
      const x=mid+(i-(n-1)/2)*.84,v=z+.08*Math.sin(i*4+dz);
      bicycle(box,tyre,x,v,colors[(i+(side+1)+(dz<0?1:0))%colors.length]);
      blocks.push([x,v,.285,.86]);
    }
  }
  const deck=finish();
  deck.name='一层架空 · 单车停放区';
  root.add(deck);
}
