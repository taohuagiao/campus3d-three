import clip from 'polygon-clipping';
import { polygonRings } from './geo.js';

// Work in the survey pixel frame. Snap round-trip Mercator noise before
// clipping, otherwise shared junction edges leave microscopic triangles.
export function preparePaving(geo,toPixel,toLonLat,strip){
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
    const wide=strip(width+6,axis); // 3 pixels, about 1.66 m on each side.
    shoulders.push([[...wide,wide[0]]]);
  }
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
