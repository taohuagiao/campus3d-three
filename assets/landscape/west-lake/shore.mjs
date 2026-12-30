// From repository root: node assets/landscape/west-lake/shore.mjs
import fs from 'node:fs';
import {registerCampus} from '../../../src/survey.js';
import {polygonRings,ringToLocal,ringBounds,pointInPolygon,distanceToRing} from '../../../src/geo.js';
const {features}=registerCampus(JSON.parse(fs.readFileSync('public/data/campus.geojson')));
const lake=features.find(f=>f.properties.id==='ground-28');
const r=ringToLocal(lake.geometry.coordinates[0]).slice(0,-1);
const avoid=features.filter(({properties:p})=>['building','corridor','stairs'].includes(p.kind)||
  p.kind==='ground'&&!['base','green','water'].includes(p.groundType)).flatMap(f=>polygonRings(f.geometry).map(poly=>{
    const rings=poly.map(ringToLocal);return {rings,...ringBounds(rings[0])};
  }));
function free(x,z){
  return !avoid.some(b=>x>b.minX-.75&&x<b.maxX+.75&&z>b.minZ-.75&&z<b.maxZ+.75&&
    (pointInPolygon(x,z,b.rings)||distanceToRing(x,z,b.rings[0])<.75));
}
// Outward miter at each corner of the clockwise (XZ) survey ring.
const normals=r.map(([x,z],i)=>{
  const [a,b]=r[(i+1)%r.length],len=Math.hypot(a-x,b-z);
  return [(b-z)/len,(x-a)/len];
});
const corners=normals.map(([x,z],i)=>{
  const [u,v]=normals[(i+r.length-1)%r.length],k=1+x*u+z*v;
  return [(x+u)/k,(z+v)/k];
});
const sections=[];
r.forEach(([x,z],i)=>{
  const j=(i+1)%r.length,[a,b]=r[j],n=Math.ceil(Math.hypot(a-x,b-z)/.9);
  for(let m=0;m<n;m++){
    const mix=(u,v)=>u+(v-u)*m/n;
    const px=mix(x,a),pz=mix(z,b),dx=mix(corners[i][0],corners[j][0]),dz=mix(corners[i][1],corners[j][1]);
    let w=.18;
    while(w<4.9&&free(px+dx*(w+.2),pz+dz*(w+.2)))w+=.2;
    sections.push([px,pz,dx,dz,w]);
  }
});
// Smooth the taper toward hard surfaces without expanding any section.
for(let k=0;k<7;k++)for(const [i,s] of sections.entries()){
  const n=sections.length;s[4]=Math.min(s[4],sections[(i+n-1)%n][4]+.55,sections[(i+1)%n][4]+.55);
}
fs.writeFileSync(new URL('sections.json',import.meta.url),JSON.stringify(sections,(_,v)=>typeof v==='number'?+v.toFixed(4):v));
