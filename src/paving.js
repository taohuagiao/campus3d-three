import clip from 'polygon-clipping';
import { polygonRings } from './geo.js';

// Work in the survey pixel frame. Snap round-trip Mercator noise before
// clipping, otherwise shared junction edges leave microscopic triangles.
export function preparePaving(geo,toPixel,toLonLat,strip,summit){
  const pixel=point=>toPixel(...point).map(n=>Math.round(n*1e5)/1e5);
  const world=polygons=>polygons.map(poly=>poly.map(ring=>ring.map(p=>toLonLat(...p))));
  const occupied=[], shoulders=[], asphalt=[];
  let boundary;
  for(const f of geo.features){
    const {id,kind,groundType:type,paving,offCampus}=f.properties;
    if(!['building','ground','corridor','stairs'].includes(kind))continue;
    const polygons=polygonRings(f.geometry).map(poly=>poly.map(r=>r.map(pixel)));
    if(type==='base'){boundary=polygons;continue}
    occupied.push(...polygons);
    // Keep survey routes continuous for navigation but end their rendered
    // paving at the pavilion platform, not underneath the raised steps.
    if(summit&&['survey-hill-path','survey-summit','survey-summit-library'].includes(id))
      f.pavement=world(clip.difference(polygons,summit));
    // Union the dorm aprons with the street sidewalks before clipping.
    if(kind==='building'&&f.properties.category==='dorm'){
      for(const [ring] of polygons)for(let j=1;j<ring.length;j++){
        const [x,z]=ring[j-1],[u,v]=ring[j];
        const l=Math.min(x,u)-4,r=Math.max(x,u)+4;
        const a=Math.min(z,v)-4,b=Math.max(z,v)+4;
        shoulders.push([[[l,a],[r,a],[r,b],[l,b],[l,a]]]);
      }
    }
    if(type==='road'||paving==='road'){
      // Preserve paired road edges for the kerbs, plan and floor lookup.
      // Only the rendered pavement needs trimming at shared intersections.
      if(asphalt.length){
        const cut=clip.difference(polygons,...asphalt);
        f.pavement=world(cut);
      }
      asphalt.push(...polygons);
    }
    // The main gate has landscaped islands and its own paired walks.
    if(type!=='road'||offCampus||id==='ground-2')continue;
    const r=polygons[0][0], n=(r.length-1)/2;
    const axis=r.slice(0,n).map(([x,z],i)=>[(x+r[2*n-1-i][0])/2,(z+r[2*n-1-i][1])/2]);
    const width=2*Math.hypot(r[0][0]-axis[0][0],r[0][1]-axis[0][1]);
    // Reserve four survey pixels (~2.2 m) on main roads, three on local streets.
    const wide=strip(width+2*(width>=13?4:3),axis);
    shoulders.push([[...wide,wide[0]]]);
  }
  // Fill the entire frontage from the entrance return to the east road.
  shoulders.push([[[1271,436],[1288,436],[1288,456],[1411,456],
    [1411,473],[1271,478],[1271,436]]]);
  // Do not pave the retaining banks beside the power lane or the courts.
  occupied.push([[[1171,434],[1174,434],[1174,639],[1171,639],[1171,434]]],
    [[[1253,602],[1260,602],[1260,648],[1253,648],[1253,602]]]);
  const walks=clip.difference(clip.intersection(boundary,clip.union(...shoulders)),...occupied);
  const area=ring=>Math.abs(ring.slice(1).reduce((a,[x,y],i)=>a+x*ring[i][1]-y*ring[i][0],0))/2;
  geo.features.push({
    type:'Feature',properties:{kind:'ground',id:'survey-sidewalks',name:'校道路侧人行道',groundType:'sidewalk'},
    geometry:{type:'MultiPolygon',coordinates:world(walks.filter(p=>area(p[0])>5))}
  });
}

// Metre-based UVs keep aggregate and joints continuous across clipped junctions.
export function streetFinish(type){
  const concrete=type==='concrete',asphalt=type==='road';
  const size=asphalt?512:768;
  return [size,size,c=>{
    let seed=131;
    const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
    c.fillStyle=asphalt?'#747779':concrete?'#928d86':'#9a9182';
    c.fillRect(0,0,size,size);
    if(!asphalt){
      const cols=concrete?2:6,rows=concrete?2:12;
      const w=size/cols,h=size/rows;
      for(let j=0;j<rows;j++)for(let i=-1;i<cols;i++){
        const x=(i+(concrete?0:j%2*.5))*w,y=j*h;
        const value=Math.floor((concrete?182:197)+rand()*11);
        c.fillStyle='rgb('+value+','+(value-4)+','+(value-(concrete?11:18))+')';
        c.fillRect(x+1,y+1,w-2,h-2);
        c.fillStyle='#ffffff44';
        c.fillRect(x+2,y+1,w-3,1);
      }
    }
    const tile=document.createElement('canvas');
    tile.width=tile.height=256;
    const grain=tile.getContext('2d');
    const count=Math.round(85000*(tile.width/size)**2);
    for(let i=0;i<count;i++){
      grain.fillStyle=asphalt?['#11172246','#efe9d951','#423c393a'][i%3]:['#52423128','#ffffff48'][i%2];
      grain.fillRect(rand()*tile.width,rand()*tile.height,.65+rand()*2,.8+rand()*1.6);
    }
    c.fillStyle=c.createPattern(tile,'repeat');
    c.fillRect(0,0,size,size);
    if(concrete)for(let j=0;j<1100;j++){
      c.fillStyle='#79736e12';c.fillRect(rand()*size,rand()*size,rand()*44,.76);
    }
  }];
}
