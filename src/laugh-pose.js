// revalue-o/zh1z-campus @ 41c26c7, MIT. See public/licenses/zh1z-campus.txt.
import * as T from 'three';
import { hipHeight } from './gait.js';
const {sin,max}=Math;
const bendKeys=[[0,.24],[.48,.02],[.98,.86],[1.48,.12],[2.08,1.13],[2.54,1.04],[3,.31],[3.52,-.36],[3.98,-.36],[4.49,1.06],[4.87,1.1],[5.5,.52],[6.47,.63],[7.3,.99],[7.6,.24],[7.75,.24]];
function bendAt(t){
 let i=1;
 while(i<bendKeys.length-1&&bendKeys[i][0]<t)i++;
 const [a,v]=bendKeys[i-1],[b,w]=bendKeys[i];
 return v+(w-v)*T.MathUtils.smoothstep(t,a,b)
}
const unitScale=new T.Vector3(1,1,1);
export function laughPose(body,limbs,t,intensity){
    const bend=bendAt(t);
    const pulse=(.64*sin(16*t)+.36*sin(12*t))*max(0,bend);
    const flex=.64*max(0,bend);
    const mix=(a,b)=>T.MathUtils.lerp(a,b,intensity);
    // The waist leads the motion while the knees absorb each forward bend.
    body.rotation.set(mix(body.rotation.x,.475*bend+.024*pulse),
      mix(body.rotation.y,.042*sin(t*2.2)),mix(body.rotation.z,.035*sin(t*2.8)+.017*pulse));
    body.position.y=mix(body.position.y,.315-.029*max(0,bend)+.004*pulse);
    body.scale.lerp(unitScale,intensity);
    for(const {s,hip:leg,knee,ankle} of limbs){
       const upper=-.5*flex,spread=s*(.018+.032*flex);
       leg.rotation.x=mix(leg.rotation.x,upper);
       leg.rotation.z=mix(leg.rotation.z,spread);
       knee.rotation.x=mix(knee.rotation.x,flex);
       ankle.rotation.x=mix(ankle.rotation.x,-upper-flex);
       leg.position.y=mix(leg.position.y,hipHeight(upper,flex,spread));
    }
}
