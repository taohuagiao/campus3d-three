// All distances in metres from the corridor edge towards the half landing.
export function stairRails(box,{x,z,dir,half,run,end,H,y,hand=1,first,last}){
  const metal=0x69787e;
  function rail(a,b,u,v,low,high=low){
    const span=Math.hypot(u-a,v-b),rise=high-low;
    const n=Math.ceil(span/.52);
    for(let i=0;i<=n;i++){
      const t=i/n;
      box(x+a+(u-a)*t,y+low+rise*t+.5,z+dir*(b+(v-b)*t),.036,1,.036,metal);
    }
    for(const h of [.53,1]){
      const size=h===1?.058:.03;
      box(x+(a+u)/2,y+(low+high)/2+h,z+dir*(b+v)/2,size,size,
        Math.hypot(span,rise),metal,undefined,0,Math.atan2(u-a,dir*(v-b)),-Math.atan2(rise,span));
    }
  }
  for(const s of [-1,1]){
    const edge=s*half;
    if(!last){
      for(const u of [s*.07,edge-s*.06])
        rail(u,0,u,run,s*hand<0?0:H,H/2);
      rail(edge-s*.06,run,edge-s*.06,end-.06,H/2);
    }
    // Guard the edge of the upper slab independently of the inclined rail.
    if(!first)rail(edge+s*.04,.08,edge+s*.04,end,0);
  }
  if(!last)rail(-half+.06,end-.06,half-.06,end-.06,H/2);
  if(!first)rail(-half,end,half,end,0);
  if(first||last)rail(0,0,hand*(first?half:-half),0,0);
}
