// revalue-o/zh1z-campus @ 41c26c7, MIT. See public/licenses/zh1z-campus.txt.
import * as T from 'three';
const {sin,max}=Math;
const bendKeys=[[0,.24],[.48,.02],[.98,.86],[1.48,.12],[2.08,1.13],[2.54,1.04],[3,.31],[3.52,-.36],[3.98,-.36],[4.49,1.06],[4.87,1.1],[5.5,.52],[6.47,.63],[7.3,.99],[7.6,.24],[7.75,.24]];
function bendAt(t){
 let i=1;
 while(i<bendKeys.length-1&&bendKeys[i][0]<t)i++;
 const [a,v]=bendKeys[i-1],[b,w]=bendKeys[i];
 return v+(w-v)*T.MathUtils.smoothstep(t,a,b)
}
// Same pose as zh1z-campus at full intensity, blended from the current gait.
export function laughPose(body,limbs,t,intensity){
  const shake=sin(34*t)*.49+sin(28*t)*.45;
  const breath=t>3.25&&t<4.05;
  const bend=bendAt(t),lean=bend+.083*shake,flex=.72*max(0,lean);
  const mix=(a,b)=>T.MathUtils.lerp(a,b,intensity);
  body.rotation.set(mix(body.rotation.x,lean*.55),
    mix(body.rotation.y,.14*sin(t*3.1)-max(0,lean)*.15),
    mix(body.rotation.z,.127*sin(t*3.4)+.027*shake+.29*max(0,lean)));
  body.position.y=mix(body.position.y,.315-.075*max(0,bend)+.015*shake);
  body.scale.set(mix(body.scale.x,1+.037*(1+shake)),mix(body.scale.y,1-.035*flex),mix(body.scale.z,1+.018*flex));
  for(const {s,hip,knee,ankle,shoulder,elbow} of limbs){
    hip.rotation.x-=intensity*flex*.55;
    hip.rotation.z+=intensity*s*.12*flex;
    knee.rotation.x+=intensity*flex;
    ankle.rotation.x-=intensity*.45*flex;
    hip.position.y-=intensity*flex*flex*.044;
    // Pink's separate elbow and wrist bones are driven in torso space.
    if(!elbow)shoulder.rotation.set(mix(shoulder.rotation.x,-.046*shake-(breath?.14:0)),0,
      mix(shoulder.rotation.z,s*.055*sin(3*t)));
  }
}
