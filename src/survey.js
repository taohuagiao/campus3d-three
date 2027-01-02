import { preparePaving } from './paving.js';
import { outline } from './dining-plan.js';
import { localToLonLat, lonLatToLocal } from './geo.js';

// Web Mercator pixel frame of the existing 1994 × 1523 satellite reference.
// The source crop starts at (785,303) within the stitched zoom-18 tiles.
const size = 256 * 2 ** 18;
const left = 54239488 + 785, top = 29454336 + 303;
export function pixelToLonLat(x, y) {
  return [360 * (left+x)/size - 180, Math.atan(Math.sinh(Math.PI*(1-2*(top+y)/size))) * 180/Math.PI];
}
export function lonLatToPixel(lon,lat) {
  return [(lon/360+0.5)*size-left,(0.5-Math.asinh(Math.tan(lat*Math.PI/180))/(2*Math.PI))*size-top];
}
export const local = (x,y) => lonLatToLocal(...pixelToLonLat(x,y));
// Ground control in the zoom-18 crop. The Geovis view is north up, but its
// fractional zoom and viewport centre differ from the local reference.
const landmarks = [
  [770,885],[1143,874],[686,344],[805,427],[992,914],[979,565],[1495,429],
  [1706,354],[1518,677],[1213,533],[1120,148],[1826,772],[1830,922],
];
const landmark=id=>local(...landmarks[id-1]);
export const statue=landmark(5), pavilion=landmark(6), track=landmark(8);
export const gate=landmark(11), eastGate=landmark(12), busStop=landmark(13);
// Pixel v increases towards the top of the supplied south-facing views.
export const courts={
  west:1174,east:1253,north:436,south:632,start:496,end:502,
  lower:9.75,upper:11.45,steps:10,
  gates:[[1253,445,1264],[1174,492,1166]],halfGate:3
};
// South-east bend: upper path outside the fence, lower road by the dorms.
export const courtBend={low:6, high:courts.upper};
// South-west approach, rising north towards the power-house lane.
export const powerSteps={
  west:1164, east:1166.5, half:3.6, foot:656, landing:646, turn:644, head:638,
  first:17, second:10, low:courtBend.low, high:10.6
};
// Two flights, turning north at the east end of the library courtyard.
export const rearSteps={
  west:1103,turn:1122,east:1128,south:742,wall:736,head:722,
  bottom:.2,top:6.3,first:22,second:16
};
export const garden = local(1117,373);
export const squareTop=5.2;
export const squareFlights=[-1,1].map(side=>({
  side, inner:local(1117+24*side,373).x,outer:local(1117+33*side,373).x,
  half:local(1117,379).z-garden.z,count:side<0?15:10,
}));

// Four circular quadrants clipped at the side stairs and the two ends.
function entryOutline(){
  const quarter=Array.from({length:17},(_,i)=>{
    const a=Math.atan2(6,24)+(Math.acos(9/Math.hypot(6,24))-Math.atan2(6,24))*i/16;
    return [Math.hypot(6,24)*Math.cos(a),Math.hypot(6,24)*Math.sin(a)];
  });
  const half=[...quarter,[8,44],[-8,44],...quarter.slice().reverse().map(([x,y])=>[-x,y])];
  return [...half,...half.map(([x,y])=>[-x,-y])].map(([x,y])=>[1117+x,373+y]);
}
export const lakePlaza = local(738,769);
const ascent = [[819,700],[866,661],landmarks[5]];
export const summitRadius=9.35;
export const climb = ascent.map(p=>local(...p));
const radiusPx=14;
export const hillLanding={
  ...climb[1], radius:local(ascent[1][0]+radiusPx,ascent[1][1]).x-climb[1].x,
  level:4.31, paving:.31
};

function ring(points) {
  return [...points,points[0]].map(([x,y])=>pixelToLonLat(x,y));
}
function oval(x,y,rx,ry=rx) {
  return Array.from({length:48},(_,i)=>{
    const a=i*Math.PI/24;
    return [x+Math.cos(a)*rx,y+Math.sin(a)*ry];
  });
}

// Intersect the two parallel offsets at bends. Keep paired vertices for
// the centre lines and curbs generated in landscape.js.
function strip(width, points) {
  const normals=points.slice(1).map(([x,y],i)=>{
    const dx=x-points[i][0], dy=y-points[i][1], len=Math.hypot(dx,dy);
    return [-dy/len,dx/len];
  });
  const side = sign => points.map(([x,y],i)=>{
    const a=normals[i-1] || normals[i], b=normals[i] || a;
    const k=sign*width/2/(1+a[0]*b[0]+a[1]*b[1]);
    return [x+(a[0]+b[0])*k,y+(a[1]+b[1])*k];
  });
  return [...side(1),...side(-1).reverse()];
}

// Only the visible stretches adjoining the two gates are included. They
// stay outside the campus boundary used to constrain the camera.
const approaches = [
  ['ocean-n','海洋大道北幅',21,[[210,33],[1120,33],[1720,33],[1899,32],[1994,32]]],
  ['ocean-s','海洋大道南幅',21,[[210,65],[1120,65],[1720,65],[1894,67],[1994,67]]],
  ['gate-access','正门接驳段',41,[[1120,33],[1120,98]]],
  ['east-w','东门外西幅',19,[[1898,0],[1884,72],[1864,166],[1853,259],[1850,391],[1849,772],[1848,982],[1841,1087],[1828,1184]]],
  ['east-e','东门外东幅',19,[[1924,0],[1910,72],[1890,166],[1879,259],[1876,391],[1875,772],[1874,982],[1867,1087],[1854,1184]]],
  ['east-access','东门接驳段',17,[[1830,772],[1877,772]]],
];
export const streetBeds=approaches.flatMap(([, ,width,points])=>{
  const line=points.map(p=>local(...p));
  return line.slice(1).map((b,i)=>({a:line[i],b,radius:width*.28+7}));
});

// [source west, north, east, south] -> ground footprint. Fit connected
// buildings together to keep shared walls, courtyard holes and decks joined.
const blocks = {
  'teach-1-4': [[571,474,795,699],[576,471,794,694]],
  'dorm-1-4': [[1174,332,1410,458],[1178,328,1409,456]],
  'dorm-5-6': [[1282,502,1413,582],[1281,499,1408,578]],
  'dorm-7-10': [[1176,623,1408,749],[1174,619,1408,746]],
  'dorm-11-12': [[434,891,760,1079],[437,890,764,1076]],
  'dorm-13-14': [[617,1117,758,1299],[619,1115,760,1297]],
  'building-5': [[1281,202,1371,283],[1282,200,1375,284]],
  'building-6': [[1154,192,1264,285],[1157,189,1262,282]],
  'building-7': [[931,202,1074,284],[930,199,1075,281]],
  'building-8': [[788,192,897,284],[789,191,898,282]],
  'building-9': [[637,192,751,285],[639,192,751,283]],
  'building-10': [[794,1010,919,1121],[798,1006,923,1119]],
  'building-25': [[846,741,1092,818],[844,739,1090,816]],
  'building-26': [[361,782,496,853],[358,779,494,851]],
  'building-27': [[957,349,1071,408],[954,346,1070,406]],
  'building-28': [[1682,571,1782,740],[1684,565,1790,736]],
  'building-30': [[1540,1091,1635,1130],[1550,1085,1641,1129]],
  'building-31': [[1091,534,1134,567],[1119,532,1159,564]],
};

function fitGeometry(geometry,[x,y,u,v],[a,b,c,d]) {
  const project = pair=>{
    const [px,py]=lonLatToPixel(...pair);
    return pixelToLonLat(a+(px-x)*(c-a)/(u-x), b+(py-y)*(d-b)/(v-y));
  };
  const polygon = rings=>rings.map(r=>r.map(project));
  geometry.coordinates=geometry.type==='MultiPolygon'
    ? geometry.coordinates.map(polygon) : polygon(geometry.coordinates);
}

// Front edges of the two raised entrances. Both the GIS steps and the
// walkable 3D stair meshes use the same upper and lower landings.
const library=[blocks['building-25'][1][2]-99,blocks['building-25'][1][3]];
const canteen=[blocks['building-27'][1][0],blocks['building-27'][1][3]-14];
export const libraryDoor=local(...library);
export const canteenDoor=local(...canteen);

function registerBuildings(features) {
  for(const {properties:p,geometry} of features.values()){
    const fit=blocks[p.group] || blocks[p.id];
    if(fit)fitGeometry(geometry,...fit);
  }
  // The gate structure is separate from the exchange centre south of the drive.
  features.get('building-29').geometry.coordinates=[ring([[1735,875],[1781,875],[1781,795],[1735,795]])];
  features.get('building-26').geometry.coordinates=[[...outline,outline[0]].map(([x,z])=>{
    const {lon,lat}=localToLonLat(x,z);
    return [lon,lat];
  })];
  const step=(i,points)=>{features.get('corridor-'+i).geometry.coordinates=[ring(points)]};
  const [x,y]=library, [a,b]=canteen;
  for(let i=0;i<5;i++){
    const z=y+6.8*i;
    step(i+3,[[x-20,z],[x-20,z+6.8],[x+20,z+6.8],[x+20,z]]);
  }
  for(let i=0;i<4;i++){
    const u=a-5.75*i;
    step(i+8,[[u,b-12],[u-5.75,b-12],[u-5.75,b+12],[u,b+12]]);
  }
}

export function registerCampus(source) {
  const geo = structuredClone(source);
  const features = new Map(geo.features.map(f=>[f.properties.id,f]));
  const ground = id=>features.get('ground-'+id);
  const shape = (id,points) => { ground(id).geometry.coordinates=[ring(points)]; };
  const route = (id,width,...points) => shape(id,strip(width,points));
  function add(id,name,groundType,points) {
    geo.features.push({
      type:'Feature', properties:{ kind:'ground', id:'survey-'+id, name, groundType },
      geometry:{ type:'Polygon', coordinates:[ring(points)] },
    });
  }
  const path = (id,name,w,...points)=>add(id,name,'path',strip(w,points));
  const road = (id,name,w,...points)=>add(id,name,'road',strip(w,points));
  const trail = (id,name,w,...points)=>add(id,name,'slope',strip(w,points));
  registerBuildings(features);
  landmarks.forEach((p,i)=>{features.get('scene-'+(i+1)).geometry.coordinates=pixelToLonLat(...p)});
  features.get('scene-11').properties.note='校园正门，面向海洋大道。绕过校名石和门岗，沿中央校道进入校园。';
  features.get('scene-6').properties.note='沿西湖东岸的斜向步道登山，亭子位于图书馆北侧。';
  features.get('scene-7').properties.note='东区球场以北、田径场西侧的林地。';

  // Include the southern service loops, exclude the village behind East Lake.
  shape(1,[[600,160],[1052,150],[1066,88],[1170,88],[1180,150],[1580,157],
    [1610,175],[1800,174],[1822,195],[1824,747],[1838,757],[1836,946],
    [1824,1023],[1733,1025],[1718,1062],[1666,1080],[1666,1170],[1516,1170],
    [1514,802],[1450,805],[1370,827],[1300,864],[1228,929],[1150,990],
    [1050,1000],[985,1000],[959,1018],[961,1165],[799,1165],[789,1332],
    [595,1332],[582,1290],[582,1116],[416,1095],[257,1084],[201,1010],
    [239,927],[313,855],[345,844],[350,802],[397,762],[472,738],
    [475,687],[461,590],[470,515],[497,410],[565,311],[590,260]]);

  for(const [id,name,width,points] of approaches){
    road(id,name,width,...points);
    geo.features.at(-1).properties.offCampus=true;
  }
  // Main gate aerial: traffic splits around the name stone outside the
  // checkpoint. Inside, the central carriageway is flanked by two gardens.
  shape(65,[[1071,89],[1169,89],[1161,102],[1161,166],[1155,176],[1144,186],
    [1133,192],[1106,192],[1084,180],[1079,166],[1079,102]]);
  ground(65).properties.groundType='apron';
  const island=[[1102,115],[1138,115],[1140,117],[1140,157],[1137,160],
    [1103,160],[1100,157],[1100,117]];
  ground(65).geometry.coordinates.push(ring(island.slice().reverse()));
  add('gate-lawn','正门校名石草坪','green',island);
  path('gate-cross','校名石前横道',9,[1099,139],[1141,139]);
  route(2,15,[1120,170],[1120,195],[1120,237],[1120,280],[1120,307]);
  road('labs-west','实训楼北路西段',11,[620,178],[773,175],[908,172],[1064,170],[1084,170]);
  road('labs-east','实训楼北路东段',11,[1156,171],[1275,173],[1419,172]);
  add('gate-turn','正门内丁字路口','apron',[[1091,307],[1100,302],[1107,295],[1113,279],
    [1127,279],[1133,295],[1140,302],[1149,307]]);
  path('gate-inner','七号实训楼正门步道',11,[1127,235],[1142,235]);
  geo.features.at(-1).properties.trailFinish='pavers';
  for(const s of [-1,1]){
    const side=s<0?'西':'东', x=1120+s*29;
    const offset=points=>points.map(([u,v])=>[1120+s*u,v]);
    path('gate-edge'+s,'正门'+side+'侧人行道',8,...offset([[41,98],[41,162],[36,174],[23,186],[22,202]]));
    const start=s<0?199:193,end=s<0?281:282,outer=s<0?45:37;
    add('gate-yard'+s,'北门'+side+'侧楼前石板广场','apron',
      offset([[22,start],[outer,start],[outer,end],[22,end]]));
    Object.assign(geo.features.at(-1).properties,{paving:'sidewalk',trailFinish:'gateStone'});
    path('gate-walk'+s,'正门'+side+'侧楼前通道',10,[x,end-1],[1120+s*32,307]);
    for(const [a,b] of s<0?[[195,291]]:[[193,229.5],[240.5,291]]){
      add('gate-bed'+s+'-'+a,'北门'+side+'侧树池人行道','sidewalk',
        offset([[7.5,a],[22,a],[22,b],[7.5,b]]));
    }
  }
  // The lane past Wisdom Spring meets the tangent of the lake ring.
  road('lab-west','九、十号实训楼间路',9,[773,175],[773,266],[775,287],[782,295],[850,295],[884,313]);
  path('lab-middle','八、九号实训楼间步道',7,[915,172],[915,286],[924,307]);
  path('lab-east','六、七号实训楼间步道',7,[1273,173],[1273,288],[1283,307]);
  road('lab-end','六号实训楼东路',10,[1419,172],[1417,226],[1416,307]);
  path('spring','智慧泉东步道',6,[775,287],[763,314],[758,351],[743,382]);
  route(3,16,[1573,308],[1416,307],[1150,307],[1087,307],[968,307],[922,307],
    [884,313],[849,323],[807,342],[743,382],[653,438]);
  road('spring-west','智慧泉西路',10,[620,178],[620,303],[625,365],[638,412],[653,438]);
  route(4,15,[657,436],[611,466],[571,498],[541,536],[521,579],[512,624],[511,662],
    [516,706],[527,752],[543,792],[565,831],[592,865],[626,895],[664,919],
    [707,939],[752,956],[795,968],[838,975],[902,977],[941,977]);
  route(5,18,[939,977],[1043,977],[1082,973],[1119,961],[1165,936],[1210,906],[1251,877],[1306,828]);
  route(6,16,[1835,772],[1716,772],[1642,772],[1504,772],[1470,775],[1420,785],[1357,803],[1303,830]);
  add('south-cross','尚善广场南侧路口','plaza',[[925,963],[1060,963],[1060,992],[925,992]]);
  add('entry','北门内广场','plaza',entryOutline());
  for(const side of [-1,1]){
    const x=1117+side*24,u=1117+side*33;
    add('entry-steps'+side,'广场'+(side<0?'西':'东')+'阶梯','plazaSteps',
      [[x,367],[u,367],[u,379],[x,379]]);
  }
  path('entry-walk','广场沿街人行道',13,[922,321],[1155,321]);
  path('lab-walk','实训楼沿街人行道',8,[916,295],[1096,295]);
  path('entry-east','广场东侧人行道',6,[1147,321],[1147,353],[1152,365]);
  add('entry-west','饭堂东侧铺地','apron',[[1070,321],[1084,321],[1084,408],[1070,408]]);
  add('canteen','二饭堂北广场','plaza',[[930,317],[1079,317],[1078,344],[930,344]]);
  path('canteen-west','二饭堂西侧步道',9,[998,307],[998,332],[933,332],[921,344],[921,395],[934,395]);
  add('canteen-parking','二饭堂南窗停车铺地','apron',[[1034,406],[1046,406],[1046,413],[1034,413]]);
  path('canteen-south','二饭堂南步道',7,[921,395],[921,409],[932,416],[1098,416],[1106,410],[1110,410]);

  // Stadium bend, court approaches and the two branches south of East Gate.
  route(7,14,[1570,308],[1576,369],[1581,417],[1591,460],[1609,503],
    [1625,541],[1641,589],[1646,618],[1646,646]);
  route(14,13,[1646,645],[1643,698],[1642,772]);
  road('arena','体育中心入口路',14,[1600,643],[1646,645],[1676,645],[1676,581],[1686,566],[1720,566]);
  path('stand','运动场看台步道',8,[1570,308],[1592,308],[1601,298],[1601,210],[1591,187],[1418,187]);
  path('track','校友林南步道',8,[1419,538],[1512,536],[1623,536]);
  path('courts','球场南步道',7,[1419,752],[1520,751],[1615,751],[1642,739]);
  path('courts-east','球场东步道',6,[1606,536],[1606,643],[1606,751]);
  route(8,10,[1536,772],[1536,810],[1534,885],[1534,1062]);
  route(9,10,[1534,1062],[1646,1062],[1692,1062]);
  route(10,10,[1534,1062],[1534,1152]);
  route(11,10,[1529,1152],[1651,1152]);
  route(12,9,[1647,1152],[1647,1062]);
  route(13,10,[1716,772],[1716,1028],[1714,1043],[1708,1054],[1698,1060],[1688,1062]);
  path('exchange','交流中心南步道',7,[1716,886],[1794,886],[1810,893],[1810,916],[1830,922]);
  path('gate-stop','东门至公交站',6,[1821,772],[1822,880],[1830,922]);

  // East residences. The short links between blocks are pedestrian scale.
  route(21,11,[1416,307],[1419,404],[1420,502],[1419,640],[1419,752],[1420,785]);
  route(22,10,[1155,307],[1155,384],[1160,409],[1166,419],[1166,469],
    [1166,604],[1166,636],[1166,638]);
  const st=powerSteps;
  add('power-steps','配电房侧红砖台阶','plazaSteps',[
    [st.west-st.half,st.foot+.2],[st.west-st.half,st.turn],[st.east-st.half,st.head-.2],
    [st.east+st.half,st.head-.2],[st.west+st.half,st.turn],[st.west+st.half,st.foot+.2]
  ]);
  road('library-link','图书馆至球场下层路',10,[1164,656],[1164,661],[1150,705],[1150,724],[1154,747],[1163,758],[1180,763],[1302,763],[1320,760],[1332,751]);
  route(23,9,[1166,419],[1242,419],[1255,423],[1263,433],[1264,455]);
  route(24,8,[1267,478],[1281,473],[1419,473]);
  road('dorm-access','球场侧宿舍门廊',7,[1264,440],[1286.9,440]);
  add('dorm-parking','宿舍楼间停车带','sidewalk',[[1282,477],[1311,477],[1311,487],[1282,487]]);
  for(const id of [24,25,73])ground(id).properties.trailFinish='concrete';
  geo.features.find(f=>f.properties.id==='survey-dorm-access').properties.trailFinish='concrete';
  route(25,9,[1265,593],[1306,590],[1402,590],[1419,599]);
  route(73,8,[1264,455],[1264,463],[1267,478],[1265,593],[1265,635],[1262,648],[1253,655],[1230,654]);
  route(74,9,[1164,661],[1169,661],[1178,654],[1232,654]);
  path('arena-south','体育中心南门步道',9,[1737,737],[1737,772]);
  path('dorm-ne','宿舍东北步道',7,[1329,307],[1329,348],[1336,360],[1419,360]);
  path('dorm-west','宿舍楼间连通步道',6,[1265,517],[1273,525],[1273,582],[1265,593]);
  path('dorm-se','宿舍东南步道',7,[1332,751],[1340,730],[1358,716],[1392,706],[1419,709]);
  path('east-garden','东湖花园步道',5,[1248,877],[1256,852],[1248,841],[1255,828],
    [1277,817],[1289,817],[1310,810],[1329,797],[1352,789],[1375,798]);

  // First canteen, west courts, residences and the southern laboratory.
  route(15,11,[230,1005],[289,934],[344,877],[364,865],[421,865],[552,865],[592,865]);
  route(16,11,[425,865],[425,1034]);
  route(17,10,[420,1034],[579,1034],[593,1037],[600,1046],[600,1086],[607,1093],[778,1093]);
  route(18,12,[778,963],[778,1000],[778,1148],[777,1302],[773,1312],[763,1316]);
  route(19,11,[941,977],[941,1128],[938,1140],[930,1148],[919,1149]);
  route(20,10,[778,1148],[920,1149]);
  route(26,10,[600,1086],[600,1297],[602,1309],[611,1316],[624,1316]);
  route(27,10,[623,1316],[765,1316]);
  add('dining-plaza','一饭堂东广场','plaza',[[495,780],[523,777],[557,852],[465.5,852],[465.5,826],[495,826]]);
  path('dining','一饭堂入口步道',8,[484,865],[484,843],[522,843],[549,824],[561,824]);
  path('west-dorm','十一号宿舍南步道',8,[425,986],[548,986],[595,981],[641,981],[663,968],[701,938]);
  path('dorm-link','宿舍楼间步道',7,[554,986],[554,1034]);
  path('west-court','西区球场通道',6,[425,897],[335,897],[299,937],[299,954]);

  path('south-lab','十一号实训楼北步道',7,[778,992],[859,992],[941,992]);
  path('south-dorm','南苑西侧步道',6,[600,1104],[690,1104],[778,1104]);

  // Trace the two inner banks separately. Leave room for the promenade
  // between the west lake and the fourth teaching block.
  // Round only the last few pixels at each bend. The water, collision and
  // Blender bank generator must all consume this same closed contour.
  function roundShore(points){
    return points.flatMap(([x,y],i)=>{
      const toward=([a,b])=>{
        const t=Math.min(.32,7/Math.hypot(a-x,b-y));
        return [x+(a-x)*t,y+(b-y)*t];
      };
      const [ax,ay]=toward(points.at(i-1)),[bx,by]=toward(points[(i+1)%points.length]);
      return [0,.25,.5,.75,1].map(t=>[
        x+(ax-x)*(1-t)**2+(bx-x)*t*t,y+(ay-y)*(1-t)**2+(by-y)*t*t
      ]);
    });
  }
  shape(28,roundShore([[553,684],[569,679],[594,682],[611,694],[622,716],[633,766],
    [641,792],[661,797],[674,814],[696,832],[718,842],[746,846],[773,842],
    [788,836],[810,840],[838,849],[868,853],[882,861],[883,928],[877,944],
    [863,951],[815,951],[770,946],[730,935],[691,919],[658,897],[626,870],
    [602,840],[580,803],[565,768],[553,731],[550,705]]));
  shape(29,[[1097,872],[1116,863],[1128,847],[1133,824],[1143,814],[1161,817],
    [1177,833],[1191,856],[1194,877],[1186,890],[1149,912],[1110,936],[1097,935]]);
  shape(30,[[646,354],[651,331],[660,320],[679,318],[709,321],[722,328],
    [729,346],[724,358],[698,367],[672,381],[657,378]]);
  path('spring-south','智慧泉南岸步道',6,[626,370],[650,389],[670,393],[707,373],[743,382]);

  // Concentric terraces open to the northwest, between the hill and the road.
  function fan(r){
    return Array.from({length:25},(_,i)=>{
      const a=(201+i*2.8)*Math.PI/180;
      return [892+r*Math.cos(a),546+r*Math.sin(a)];
    });
  }
  shape(60,[[674,447],[760,383],[821,351],[885,335],[885,416],
    [850,423],[813,447],[778,501],[761,502],[721,474],[714,451],[699,446]]);
  for(let i=0;i<3;i++)shape(61+i,[...fan(142+i*14),...fan(136+i*14).reverse()]);
  shape(64,[...fan(127),...fan(110).reverse()]);
  path('square','智慧广场入口',11,[653,438],[681,443],[715,444]);
  path('square-labs','智慧广场北口',10,[854,321],[864,353]);
  path('class-west','教学楼西侧步道',7,[578,492],[566,521],[564,565],[561,626],[566,662]);
  path('class-one','一教南步道',7,[566,526],[594,526],[606,537],[641,537],[660,527],[660,515]);
  path('class-two','二教南步道',7,[563,588],[633,588],[659,588],[666,610.5],[696,610.5],[712,610.5]);
  path('class-three','三教南步道',7,[630,645],[630,677]);
  road('teach-forest','教学楼林侧车道',10,[653,438],[681,450],[700,469],[705,494],
    [708,527],[711,565],[712,609],[712,647]);
  road('teach-cross','三四教连廊下穿车道',9,[511,659],[588,657],[617,647],[712,647],[723,645]);
  path('class-link','教学楼东侧小径',6,[660,527],[669,534.5],[691,534.5],[699,527],[707,510],[718,474],[733,457]);
  const teachJunction=[723,645];
  road('teach','四教东侧车道',10,teachJunction,[750,645],[797,645],[808,652],[814,662],[816,688],[819,700],[827,755],[827,805]);
  route(70,10,[588,657],[613,666],[656,692],[674,701],[698,707],
    [787,708],[803,706],[819,700],[866,700],[881,703],[906,715],[919,717],[1104,717],[1125,717],[1150,722]);
  ground(70).properties.groundType='road';
  ground(70).properties.name='四教南侧至图书馆后山车道';
  const {west,turn,east,south,wall,head}=rearSteps;
  add('rear-yard','图书馆东北铺砖庭院','apron',[[894,wall],[east,wall],[east,779],
    [1090,779],[1090,752],[894,752]]);
  add('rear-stair','图书馆东北转角楼梯','plazaSteps',[[west,wall],[turn,wall],
    [turn,head],[east,head],[east,south],[west,south]]);
  path('rear-top','馆后楼梯上平台',east-turn,[(turn+east)/2,head],[(turn+east)/2,717]);
  path('lake-walk','西湖观景步道',15,[697,803],[738,769],[819,700]);
  add('lake-circle','湖畔圆形广场','plaza',oval(738,769,27));
  path('lake-bank','西湖亲水步道',7,[668,789],[679,791],[697,803],[710,819],[729,828],
    [756,830],[779,824],[801,814],[826,814]);
  path('lake-link','湖畔花园小径',5,[738,769],[763,789],[782,818],[801,832],[821,838]);
  trail('hill-path','好心亭登山道',9,...ascent);
  add('hill-circle','登山道平台','slope',oval(...ascent[1],radiusPx));
  // Hand-marked oblique aerial, tied to the existing paths at both ends.
  // The red ridge trail and the lower path behind the wall are separate.
  const meadow=[886,508],fork=[943,519],power=[1108,521],lowerFork=[1137,439];
  trail('ridge','四教东侧至山腰红砖路',4,teachJunction,[735,617],[760,586],[793,562],
    [832,546],[858,537],[875,524],meadow,[902,494],[939,494],[967,495],
    [1013,506],[1065,518],power);
  trail('power-ridge','配电房北侧山径',4,power,[1119,525],[1150,526],[1166,526]);
  trail('power-stone','配电房林间石板岔路',3,power,[1108,507],[1116,498],[1132,490],[1140,474],[1166,467]);
  trail('summit','山腰至好心亭小径',4,[939,494],fork,[953,541],[969,554],landmarks[5]);
  trail('summit-fork','好心亭三角岔路',3,[967,495],[956,501],fork);
  trail('summit-library','好心亭至图书馆后山步道',3,landmarks[5],[969,595],[960,614],
    [966,642],[962,667],[962,694],[974,708],[975,717]);
  trail('meadow','草地石板支路',3,meadow,[869,515],[850,523],[847,530],[858,537]);
  add('meadow-pad','草地小平台','slope',oval(848,527,5,7));
  trail('lower','山脚花园步道',4,[1166,445],lowerFork,[1110,437],[1095,429],[1071,429],
    [1038,435],[1012,433],[937,433],[911,438],[895,451],[880,456],[853,460],
    [831,472],[817,491],[800,519],[762,543],[730,544],[699,527]);
  trail('lower-fork','山脚球场侧岔口',3,lowerFork,[1150,429],[1166,430]);
  trail('lower-link','山脚花园西侧岔路',3,[895,451],[901,436],[906,422],[917,400]);

  shape(66,[[817,779],[844,779],[844,803],[887,803],[887,816],[1090,816],
    [1090,779],[1116,779],[1116,851],[1091,866],[890,866],[872,857],[817,845]]);
  shape(67,[[888,867],[1091,867],[1091,964],[888,964]]);
  route(68,7,[991,850],[991,977]);
  route(69,6,[889,906],[1090,906]);
  for(const x of [941,1043])path('garden'+x,'中轴花园侧道',12,[x,860],[x,977]);
  path('library-west','图书馆西侧步道',7,[827,755],[840,766],[840,779]);
  path('library','图书馆南入口步道',8,[881,834],[933,825],[965,825],[965,858]);
  path('library-wing','图书馆东翼步道',8,[1018,858],[1018,825],[1054,825],[1096,836]);
  // Keep the shoreline promenade, with just one asphalt link east of it.
  route(71,7,[1093,955],[1158,917],[1199,891],[1207,878],[1216,878]);
  route(72,7,[1100,743],[1100,749],[1103,779],[1103,805]);
  road('east-lake-road','东湖东侧校道',11,[1168,759],[1178,783],[1190,815],
    [1205,849],[1215,878],[1221,898]);
  add('east-circle','东湖观景台','plaza',oval(1256,852,10));
  shape(75,[[1428,332],[1518,327],[1567,377],[1587,467],[1590,520],[1430,520]]);

  path('east-bank','东湖西岸步道',6,[1091,860],[1091,914],[1092,970]);
  path('west-bank','西湖东岸步道',5,[890,861],[890,914],[890,977]);
  for(const x of [971,1015])path('rear-'+x,'图书馆后门步道',6,[x,740],[x,750]);
  // Register each group of courts with its common painted perimeter.
  const fit=(first,last,from,to)=>{
    for(let i=first;i<=last;i++)fitGeometry(ground(i).geometry,from,to);
  };
  fit(31,32,[1610,189,1798,523],[1622,191,1790,517]);
  fit(33,39,[1158,438,1260,650],[1174,436,1253,632]);
  // Keep the lower pair aligned and leave the drain-side walk clear.
  // Move their painted footprints, hoops and collision bases together.
  fit(34,35,[1174,436,1253,496],[1174,434.5,1253,494.5]);
  const {west:w,east:e,north:n,south:s,start,end,gates,halfGate}=courts;
  shape(33,[[w,n],[e,n],[e,start],[w,start]]);
  add('court-upper','3号运动场高台','sports',[[w,end],[e,end],[e,s],[w,s]]);
  add('court-stairs','篮球场平台台阶','plazaSteps',[[w,start],[e,start],[e,end],[w,end]]);
  path('court-rim','球场南侧上层小路',5,[1166,636],[1238,636]);
  gates.forEach(([x,y,to],i)=>path('court-gate'+i,'篮球场出入口'+(i+1),2*halfGate,[x,y],[to,y]));
  fit(40,40,[1436,545,1605,600],[1448,545,1599,614]);
  fit(41,49,[1436,608,1605,748],[1448,616,1599,738]);
  fit(50,59,[264,900,414,1070],[270,905,413,1073]);
  // Paths keep their pedestrian widths. Pave the links off the power lane
  // with the same surface as the lane, including its downhill branch.
  const paved=new Set(['ground-73','ground-74','survey-court-rim','survey-power-ridge','survey-court-gate1']);
  const brick=new Set(['survey-ridge','survey-lower','survey-summit','survey-summit-fork','survey-summit-library']);
  const slabs=new Set(['survey-power-stone','survey-meadow','survey-lower-fork','survey-lower-link']);
  for(const {properties:p} of geo.features){
    if(paved.has(p.id))p.paving='road';
    if(brick.has(p.id))p.trailFinish='trailBrick';
    if(slabs.has(p.id))p.trailFinish='steppingStone';
    if(p.id==='survey-meadow-pad'||p.id==='survey-hill-circle')p.trailFinish='concrete';
  }
  const rim=oval(...landmarks[5],(summitRadius-.04)/(local(1,0).x-local(0,0).x));
  preparePaving(geo,lonLatToPixel,pixelToLonLat,strip,[[...rim,rim[0]]]);
  return geo;
}
