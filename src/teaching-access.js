// The last bay carries the cross street between buildings 3 and 4.
export const bayCount=span=>span<8?1:Math.max(2,Math.floor(span/5.2));
export function bridgeAccess(plans,left,right){
  const posts=[],gates=[];
  for(let i=1;i<plans.length;i++){
    const a=plans[i-1].s,b=plans[i].n,n=bayCount(b-a),pitch=(b-a)/n;
    const z=b-pitch/2,half=i===3?2.97:1.68;
    gates.push({z,half});
    for(let k=0;k<=n;k++)for(const x of [left+.26,right-.26])posts.push([x,a+k*pitch]);
  }
  function blocked(x,z,r){
    if(x<left-1||x>right+1||z<plans[0].s-.6||z>plans[3].n+.6)return false;
    return posts.some(([u,v])=>Math.abs(x-u)<r+.275&&Math.abs(z-v)<r+.275);
  }
  return {blocked,gates};
}
