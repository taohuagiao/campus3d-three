import { plazaGrade } from './wisdom-plaza.js';
import { hillLanding, climb, local, courts, courtBend, powerSteps, rearSteps } from './survey.js';
import { smoothstep } from './terrain-field.js';

// Approximate relative heights, metres above the entrance. FABDEM samples
// constrain the rise, aerial photos constrain the breaks between platforms.
// Horizontal controls are in the same north-up pixel frame as survey.js.
const gateV=courts.gates.find(([x])=>x===courts.west)[1];
const origin=local(0,0), end=local(1994,1523);
const sx=1994/(end.x-origin.x), sz=1523/(end.z-origin.z);
const mix=(a,b,t)=>a+(b-a)*t;
const ramp=(a,b,v)=>Math.max(0,Math.min(1,(v-a)/(b-a)));
const band=(a,b,c,d,v)=>smoothstep(a,b,v)*(1-smoothstep(c,d,v));

// A narrow trail cut into a hillside needs a level bed across its
// width. Blend adjacent projections at bends to avoid a crease.
function benchProfile(points,half,fade){
  const segments=points.slice(1).map(([b,d,k],i)=>{
    const [a,c,h]=points[i],dx=b-a,dz=d-c;
    return {a,c,h,dx,dz,dh:k-h,length2:dx*dx+dz*dz};
  });
  return (u,v,base)=>{
    let sum=0,weight=0,cover=0;
    for(const {a,c,h,dx,dz,dh,length2} of segments){
      const x=u-a,z=v-c;
      const t=Math.max(0,Math.min(1,(x*dx+z*dz)/length2));
      const distance=Math.hypot(x-dx*t,z-dz*t);
      const f=1-smoothstep(half,fade,distance);
      const w=f/(1+distance*distance);
      cover=Math.max(cover,f);
      sum+=(h+dh*t)*w;
      weight+=w;
    }
    return weight?mix(base,sum/weight,cover):base;
  };
}
const gardenTrail=benchProfile([
  [699,527,0],[730,544,.4],[762,543,2.2],[800,519,4.2],[817,491,5.1],
  [831,472,4.7],[853,460,4.8],[880,456,5.2],[895,451,4.9],[911,438,3.6],[937,433,3]
],2.5,9);

const runX=climb[2].x-hillLanding.x,runZ=climb[2].z-hillLanding.z;
const length=Math.hypot(runX,runZ),upX=runX/length,upZ=runZ/length;

export function terraceHeight(x,z) {
  const u=(x-origin.x)*sx, v=(z-origin.z)*sz;
  if(u<700 || u>1540 || v<135 || v>850)return 0;

  // North labs flank a gently rising central drive. The two lab pads
  // stay level along their entire facades.
  const gateRise=2.1*ramp(195,302,v);
  const labRise=2.1*smoothstep(135,158,v);
  const north=mix(labRise,gateRise,band(1076,1083,1155,1157,u));
  const dining=north+.9*ramp(309,341,v);
  const northDeck=dining*ramp(850,914,u);
  const eastDeck=north+3.9*ramp(317,388,v);
  // Leave the junction level for a few metres, climb to the landing
  // above the square, then rise again towards the basketball courts.
  const approach=north+4.4*ramp(316,365,v)+1.65*ramp(380,419,v)
    +2.45*ramp(419,502,v);
  const lane=mix(approach,6,smoothstep(615,709,v));
  let east=mix(lane,eastDeck,smoothstep(1169,1174,u));
  // South-facing reference: the bottom road rises to the left corner.
  // Beyond that exit the dorm-side lane descends towards the far end.
  const {lower,upper,start,end}=courts;
  const cross=8.15+(lower-8.15)*ramp(1166,1255,u);
  const dormLane=mix(lower,6,ramp(455,602,v));
  const bend=mix(cross,dormLane,smoothstep(419,433,v));
  east=mix(east,bend,band(1166,1171,1271,1280,u)*band(405,414,620,662,v));
  const court=mix(lower,upper,ramp(start,end,v));
  east=mix(east,court,band(1169,1174,1254,1260,u)*band(424,435,633,667,v));
  // Keep the power-house lane below the upper courts. Meet the lower
  // landing before the stairs and climb gradually alongside the red wall.
  const laneGrade=8.15+(lower-8.15)*ramp(419,gateV-5,v)
    +(10.6-lower)*ramp(start,536,v);
  const verge=mix(laneGrade,court,smoothstep(1172.6,1174,u));

  east=mix(east,lower,band(1250,1253,1269,1275,u)*band(433,441,450,455,v));
  east*=1-smoothstep(1426,1447,u);
  east*=1-smoothstep(748,805,v);
  const west=northDeck*(1-smoothstep(570,712,v));
  const landing=band(345,366,380,402,v);
  const blend=mix(smoothstep(1126,1155,u),ramp(1141,1150,u),landing);
  let h=mix(west,east,blend);
  // Lower the canteen landing only, leaving the square and street unchanged.
  h=mix(h,2.45,band(1070,1080,1087,1093,u)*band(331,363,383,408,v));

  // The pavilion, red contour walk and lower garden sit on successive
  // benches. Extend the middle bench east to meet the transformer apron.
  const radial=Math.hypot((u-979)/1.13,v-565);
  const edge=mix(700,798,smoothstep(570,647,v));
  const hill=5.8*band(edge,900,1103,1165,u)*band(416,457,635,710,v)
    +5.2*band(edge+22,875,1090,1160,u)*band(462,492,610,690,v)
    +6.5*(1-smoothstep(23,70,radial));
  h=Math.max(h,hill);
  // Keep the canteen-side entrance flush with the raised plaza.
  h=mix(h,4.94,band(1091,1105,1127,1144,u)*band(389,406,419,459,v));
  const plant=band(1030,1113,1160,1166,u)*band(437,515,585,662,v);
  h=mix(h,11.6,plant);
  // Apply the entire paved cross section after hill and building pads.
  // Both kerbs (u=1161 and 1171) follow the same longitudinal profile.
  const laneMask=band(1159,1160.5,1174,1175,u)*band(419,435,609,628,v);
  h=mix(h,verge,laneMask);
  // Dorm road wraps around the foot of the stone bank. The upper path
  // meets the power-house lane without cutting through the court fence.
  if(u>1150 && u<1276 && v>485 && v<668){
    const {low,high}=courtBend;
    const rim=mix(10.6,high,smoothstep(1172,1174,u));
    // The three planes meet along the chamfer at the dorm-side turn.
    const drop=Math.max(ramp(639,649,v),ramp(1253,1260,u),ramp(1892,1899,u+v));
    const south=mix(rim,low,drop);
    const eastBank=mix(verge,mix(dormLane,court,ramp(1260,1253,u)),smoothstep(1173,1174,u));
    const bank=mix(eastBank,south,smoothstep(610,632,v));
    const zone=band(1150,1156,1268,1276,u)*band(485,505,659,668,v);
    h=mix(h,bank,zone*Math.max(smoothstep(1173,1174,u),smoothstep(605,634,v)));
  }
  // Lower road turns east at the foot of the stairs. The grass on
  // both sides rises with the flights, leaving the landing horizontal.
  if(v>600 && v<720 && u>1126 && u<1210){
    const st=powerSteps;
    const mid=mix(st.low,st.high,st.first/(st.first+st.second));
    const bed=mix(st.low,mid,ramp(st.foot,st.landing,v))
      +(st.high-mid)*ramp(st.turn,st.head,v);
    const center=st.west-14*ramp(661,705,v);
    const side=st.west+(st.east-st.west)*ramp(st.turn,st.head,v);
    const cover=band(center-23,center-5,Math.max(1171.5,side+4),1173.9,u)*band(600,609,705,720,v);
    h=mix(h,bed,cover);
    const edge=656-7*ramp(1167,1176,u);
    h=mix(h,st.low,band(1165,1167,1208,1210,u)*band(edge-1,edge,665,668,v));
    // Level the path junction, easing into the higher court rim beyond it.
    const link=mix(st.high,courts.upper,ramp(1171,1181,u));
    h=mix(h,link,band(1169,1171,1181,1183,u)*band(632,633.4,638.6,640,v));
  }
  // Match the dorm cross streets to the west junction before descending
  // along the street, not across its first few metres.
  if(u>1260 && u<1428 && v>452 && v<616){
    const fall=ramp(1280,1340,u);
    const west=mix(dormLane,6,fall);
    h=mix(h,west,band(1260,1262,1418,1428,u)*band(455,471,602,616,v));
  }
  // The laboratory and dormitory pads sit behind the pavement edges.
  // Confine the road grades to those corridors, not the entire block.
  h=mix(h,0,band(700,760,899,911,u)*band(162,185,284,300,v));
  h=mix(h,2.1,band(914,928,1075,1083,u)*band(178,198,282,295,v));
  h=mix(h,6,band(1171,1177,1318,1325,u)*band(318,327,404,413,v));
  h=mix(h,6,band(1277,1281,1409,1413,u)*band(487,498,579,586,v));
  h=mix(h,6,band(1278,1287,1409,1413,u)*band(365,377,457,465,v));
  // The entrance is on the high side of the dorm. Keep the building
  // foundation below the landing and the parking bays level across the road.
  if(u>1268&&u<1419&&v>420&&v<498){
    const porch=band(1268,1271,1287,1287.55,u)*band(420,434,446,457,v);
    h=mix(h,lower,porch);
    const laneTop=mix(lower,6,ramp(455,602,478));
    const lane=mix(laneTop,6,ramp(1311,1419,u));
    h=mix(h,lane,band(1269,1281,1417,1419,u)*band(457,468,487,498,v));
  }
  // Carry the fourth dorm shop level through to the eastern junction.
  // The elevation change belongs on the approach roads, outside the arcade.
  if(u>1269&&u<1435&&v>406&&v<555){
    const top=mix(lower,6,ramp(455,602,478));
    const apron=band(1269,1281,1425,1435,u)*band(456,458,487,495,v);
    const junction=band(1410,1413,1427,1435,u);
    h=mix(h,top,apron);
    h=mix(h,mix(6,top,band(406,466,480,555,v)),junction);
    if(u<1288){
      const turn=mix(lower,top,smoothstep(444,467,v));
      h=mix(h,turn,band(1269,1276,1287,1287.55,u)*band(432,437,467,472,v));
    }
  }
  // Gate approaches descend along the lane before meeting the flat apron.
  const street=2.1*(ramp(850,914,u)*(1-ramp(1000,1072,u))+ramp(1168,1232,u));
  h=mix(h,street,band(810,840,1426,1440,u)*band(152,162,178,189,v));
  h=mix(h,0,band(1066,1072,1167,1173,u)*(1-smoothstep(172,185,v)));
  h=mix(h,gateRise,band(1075,1078,1155,1157,u)*band(157,162,279,302,v));
  // Keep both lab forecourts level. Absorb the driveway grade in the tree strips.
  h=mix(h,labRise,(1-band(1098,1112,1128,1142,u))*band(1074,1075,1157,1158,u)*band(181,193,282,302,v));
  // A level landing spans the dorm turn, with the rise confined to
  // the cross street rather than spilling over the shoulders.
  h=mix(h,cross,band(1165,1171,1246,1254,u)*band(409,414,424,432,v));
  // Keep the north shore and library terrace clear of the descending road.
  const lakeside=1-smoothstep(1090,1144,u);
  h*=1-lakeside*smoothstep(650,730,v);
  // The back walk meets the upper road at grade. Recess the bank
  // beneath the second flight and keep the courtyard flat right to its toe.
  if(u>820 && u<1180 && v>630 && v<804){
    const st=rearSteps;
    const bench=(st.top-.291)*smoothstep(820,932,u);
    const mid=st.bottom+(st.top-st.bottom)*st.first/(st.first+st.second);
    const bed=mix(bench,mid-.30,ramp(st.head,st.wall,v));
    const bank=mix(bench,bed,band(st.turn-1,st.turn,st.east,st.east+1,u));
    const face=bank*(1-ramp(734.5,st.wall,v));
    const apron=band(820,894,1129,1142,u)*band(660,706,779,804,v);
    h=mix(h,face,apron);
    h=mix(h,6,band(1129,1142,1170,1180,u)*band(668,694,740,748,v));
    h=mix(h,6,band(1128,1130,1158,1168,u)*band(698,710,730,734,v));
  }
  // Share one level at the north/east junctions and ease the descent
  // before reaching the lake and the East Gate avenue.
  if(u>1370 && u<1538){
    h=mix(h,2.1*(1-ramp(1430,1484,u)),band(1370,1400,1490,1538,u)*band(276,296,318,341,v));
    const fall=6*(1-ramp(1427,1510,u));
    h=mix(h,fall,band(1426,1435,1512,1538,u)*band(494,524,545,578,v));
  }
  if(u>1130 && u<1538 && v>660){
    const south=6*(1-ramp(660,748,v));
    // Project onto the diagonal lake road so both shoulders descend
    // together, beginning below the dormitory junction.
    const station=((u-1172)*33+(v-768)*81)/(33*33+81*81);
    const lake=6*(1-ramp(0,1,mix((v-768)/81,station,smoothstep(768,791,v))));
    const grade=mix(lake,south,ramp(1338,1410,u));
    h=mix(h,grade,band(1130,1141,1428,1447,u)*smoothstep(660,676,v));
    h=mix(h,6,band(1280,1288,1409,1413,u)*(1-smoothstep(695,704,v)));
    h=mix(h,south,band(1409,1413,1428,1447,u)*smoothstep(660,661,v));
    h*=1-smoothstep(738,747,v)*smoothstep(1410,1428,u);
    // The lake stays level. Only the east-side lane descends past it.
    const bank=1172+(v-768)*33/81;
    h*=1-smoothstep(771,808,v)*(1-smoothstep(bank-19,bank-10,u));
    h*=1-smoothstep(768,788,v)*smoothstep(1224,1282,u);
  }
  // Continue the two approach walks through the changes of level.
  h=mix(h,eastDeck,band(1320,1325,1334,1342,u)*band(307,316,350,360,v));
  h=mix(h,eastDeck,band(1320,1331,1412,1417,u)*band(348,356,364,377,v));
  h=plazaGrade(x,z,h);
  // Ease the two trail exits into the power lane without changing its crown.
  if(u>1120 && u<1160.5 && v>420 && v<532){
    const approach=band(1120,1137,1159,1160.5,u);
    const fork=band(420,429,470,492,v);
    const rampToLane=mix(5.3+3.9*ramp(439,479,v),laneGrade,ramp(1137,1159,u));
    h=mix(h,rampToLane,approach*fork);
    const northExit=band(1140,1150,1159,1160.5,u)*band(515,523,528,532,v);
    h=mix(h,mix(11.6,laneGrade,ramp(1150,1159,u)),northExit);
  }
  // Keep the wall-side footpath on the hill, outside the sunken plaza.
  if(u>880 && u<920 && v>402 && v<465){
    const mask=band(889,901,909,920,u)*band(402,413,446,465,v);
    h=mix(h,2.1+2.5*ramp(415,452,v),mask);
  }
  if(u>700 && u<948 && v>423 && v<555)h=gardenTrail(u,v,h);
  // Bench both sides of the teaching drive and ease into the library terrace.
  if(u>700&&u<843){
    const forest=band(700,702,718,733,u)*band(450,480,645,663,v);
    const bend=band(700,720,818,837,u)*band(628,639,653,672,v);
    const south=band(794,809,833,843,u)*band(635,651,806,825,v);
    h*=1-Math.max(forest,bend,south);
  }
  if(u>800&&u<946&&v>675&&v<740){
    const grade=(rearSteps.top-.291)*smoothstep(820,932,u);
    h=mix(h,grade,band(800,814,932,946,u)*band(675,693,725,735,v));
  }
  // Retain the level cross-section along the upper stair flight.
  if(u>855 && u<975 && v>565 && v<675){
    const ax=113/sx,az=-96/sz,len=Math.hypot(ax,az);
    const dx=ax/len,dz=az/len,px=(u-866)/sx,pz=(v-661)/sz;
    const d=px*dx+pz*dz,side=px*dz-pz*dx;
    const weight=band(40,43,65,68,d)*(1-smoothstep(2.6,6,Math.abs(side)));
    if(weight>0 && Math.abs(side)>.00001){
      h=mix(h,terraceHeight(x-side*dz,z+side*dx),weight);
    }
  }
  // Keep the whole disc level. Ease the approach and the first flight
  // into its opposite edges, blending sideways into the natural bank.
  const px=x-hillLanding.x,pz=z-hillLanding.z;
  if(Math.abs(px)<32 && Math.abs(pz)<32){
    const d=px*upX+pz*upZ,side=Math.abs(px*upZ-pz*upX);
    const r=hillLanding.radius+.1;
    const rise=d<0 ? .19*Math.min(0,d+r) : .35*Math.max(0,d-r);
    const disc=1-smoothstep(r,r+6,Math.hypot(px,pz));
    const trail=band(-30,-16,19,27,d)*(1-smoothstep(2.65,7,side));
    h=mix(h,hillLanding.level+rise,Math.max(disc,trail));
  }
  // Blend the west landing behind the 8-pixel lane and its kerb.
  if(x>105.3&&x<113)h=mix(h,6,band(105.3,107.8,111,113,x)*band(-140,-130,-126,-116,z));
  return h;
}
