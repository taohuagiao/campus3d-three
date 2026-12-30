import { stoneMaterial } from './library-rear.js';
import * as THREE from 'three';
import { garden, local, squareFlights, squareTop } from './survey.js';
import { terraceHeight } from './terraces.js';
import { pointInPolygon } from './geo.js';

const stone='#e2ded2';
const flights=squareFlights.map(f=>({
  ...f,run:Math.abs(f.outer-f.inner),foot:terraceHeight(f.outer,garden.z)+(f.side<0?.2:.30)
}));

export function squareFloor(x,z,rings){
  if(Math.abs(x-garden.x)>20 || Math.abs(z-garden.z)>25)return null;
  if(pointInPolygon(x,z,rings))return squareTop;
  for(const f of flights){
    const d=(f.outer-x)*f.side;
    if(d>=0 && d<=f.run && Math.abs(z-garden.z)<=f.half)
      return f.foot+(squareTop-f.foot)*(f.foot>squareTop?Math.floor:Math.ceil)(d*f.count/f.run)/f.count;
  }
  return null;
}

export function buildSquare(r,batch,group,obstacles){
  const {box,crown}=batch;
  const {x,z}=garden;
  // The only gap at the south end faces the canteen, west of the display.
  const fieldstone=stoneMaterial();
  function wall(a,b,top,face=false){
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    const cx=(a[0]+b[0])/2,cz=(a[1]+b[1])/2,yaw=Math.atan2(-dz,dx);
    if(face){
      const height=top-1.6-.36;
      const geo=new THREE.BoxGeometry(len+.05,height,.31);
      const uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++)
        uv.setXY(i,uv.getX(i)*(i<8?.31:len)/6+Math.hypot(a[0]-x,a[1]-z)/6,uv.getY(i)*height/3);
      const mesh=new THREE.Mesh(geo,fieldstone);
      mesh.name='二食堂侧广场毛石挡墙';
      mesh.position.set(cx,1.6+height/2,cz);
      mesh.rotation.y=yaw;
      mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
      box(cx,top-.31,cz,len+.05,.1,.35,'#686562',yaw);
      box(cx,top-.13,cz,len+.05,.26,.33,'#d2cdc2',yaw);
    }else box(cx,(top+1.6)/2,cz,len+.05,top-1.6,.31,'#aa9680',yaw);
    box(cx,top+.07,cz,len+.06,.18,.37,stone,yaw);
    const u=-dz/len*.18,v=dx/len*.18;
    const path=[[a[0]+u,a[1]+v],[b[0]+u,b[1]+v],[b[0]-u,b[1]-v],[a[0]-u,a[1]-v]];
    obstacles.push([[...path,path[0]]]);
  }
  for(let i=1;i<r.length;i++){
    const a=r[i-1],b=r[i];
    if(Math.abs((a[1]+b[1])/2-z)<.01)continue;
    if(a[0]<x && b[0]<x && Math.min(a[1],b[1])>z+12 && Math.max(a[1],b[1])>z+24){
      const at=v=>{
        const h=local(1117,v).z;
        return [a[0]+(b[0]-a[0])*(h-a[1])/(b[1]-a[1]),h];
      };
      const [near,far]=a[1]<b[1]?[a,b]:[b,a];
      wall(near,at(406.5),squareTop,true);
      wall(at(413.5),far,squareTop,true);
      continue;
    }
    wall(a,b,squareTop,(a[0]+b[0])/2<x);
  }
  for(const f of flights){
    const step=f.run/f.count;
    for(let i=0;i<f.count;i++){
      const y=f.foot+(squareTop-f.foot)*(i+(f.foot>squareTop?0:1))/f.count;
      const a=f.outer-f.side*i*step,b=a-f.side*step;
      box((a+b)/2,(y+2)/2,z,step+.003,y-2,2*f.half,'#c5c7c6');
      box(a-f.side*.035,y+.006,z,.07,.014,2*f.half,stone);
      for(const edge of [z-f.half,z+f.half])wall([a,edge],[b,edge],y);
    }
  }
  const granite=fieldstone.map;
  for(const [i,radius] of [4.3,3.78,3.23,2.95,2.6,2.18].entries()){
    const disc=new THREE.Mesh(new THREE.CircleGeometry(radius,64),
      new THREE.MeshStandardMaterial({map:granite,bumpMap:granite,bumpScale:.012,roughness:.76,color:['#ad5547','#9d7669','#98988b','#b56c55','#b45341','#979889'][i]}));
    const uv=disc.geometry.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*radius,uv.getY(j)*radius);
    disc.rotation.x=-Math.PI/2;
    disc.position.set(x,squareTop+.012+i*.006,z);
    disc.name='广场同心圆拼花';
    group.add(disc);
  }
  buildSquareEnd(batch,group,obstacles);
  // Low hedge against the street-facing wall, clear of the footway.
  for(let u=1086;u<1144;u+=1.25){
    const p=local(u,328);
    crown(p.x,terraceHeight(p.x,p.z)+.56,p.z,1.14,1.12,.91,'#94443a');
  }
  for(const s of [-1,1])for(let j=0;j<14;j++){
    const p=local(1117+s*(13+j%3*4),j<7?334+j*1.9:(s<0?393:402)+(j-7)*1.8);
    crown(p.x,terraceHeight(p.x,p.z)+.57,p.z,1.8,1.42,1.73,j%3?'#89a344':'#bfc750');
  }
}

// The front faces north. Positive horizontal offsets point towards the canteen.
function buildSquareEnd({box,crown,post},group,obstacles){
  const {x}=garden, end=local(1117,415.5).z;
  const screen=new THREE.Group();
  screen.name='广场社会主义核心价值观宣传牌';
  screen.position.set(x,squareTop,end);
  screen.rotation.y=Math.PI;
  group.add(screen);
  const red='#b51e29',dark='#881624',gold='#f2c872';
  const part=(u,y,d,w,h,t,color)=>box(x-u,squareTop+y,end-d,w,h,t,color);
  function block(u,d,w,t){
    const x0=x-u-w/2,z0=end-d-t/2;
    obstacles.push([[[x0,z0],[x0+w,z0],[x0+w,z0+t],[x0,z0+t],[x0,z0]]]);
  }
  // Raised red base, uprights and six round plaques.
  block(0,0,8.2,.66);
  part(0,.14,0,8,.28,.49,'#645d55');
  part(0,.39,0,8.18,.25,.58,red);
  part(0,.535,0,8.04,.04,.56,dark);
  part(-3.46,1.42,0,1.03,1.86,.32,red);
  const canvas=document.createElement('canvas');
  canvas.width=2400;
  canvas.height=720;
  const ctx=canvas.getContext('2d');
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  function label(str,u,y,size,tone){
    ctx.fillStyle=tone;
    ctx.font='bold '+size+'px "Noto Sans CJK SC","Microsoft YaHei",sans-serif';
    ctx.fillText(str,1200+u*300,720-y*300);
  }
  for(const [i,col] of ['社会主义','核心价值观'].entries())
    [...col].forEach((ch,j)=>label(ch,-3.68+.44*i,2.11-.29*j-.17*i,74,'#fff2cf'));
  const face=new THREE.CylinderGeometry(.605,.605,.19,48);
  const border=new THREE.TorusGeometry(.561,.014,6,48);
  const lacquer=new THREE.MeshStandardMaterial({color:red,roughness:.47});
  const brass=new THREE.MeshStandardMaterial({color:gold,metalness:.42,roughness:.35});
  for(const [i,words] of ['富强民主','文明和谐','自由平等','公正法治','爱国敬业','诚信友善'].entries()){
    const u=-2.4+i*1.14, y=[1.60,1.68,1.37,1.18,1.56,1.47][i];
    part(u,(y+.42)/2,-.08,.16,y-.42,.18,dark);
    const disc=new THREE.Mesh(face,lacquer);
    disc.rotation.x=Math.PI/2;
    disc.position.set(u,y,i%2?.02:-.01);
    disc.castShadow=true;
    const ring=new THREE.Mesh(border,brass);
    ring.position.set(u,y,disc.position.z+.102);
    screen.add(disc,ring);
    label(words.slice(0,2),u,y+.165,86,gold);
    label(words.slice(2),u,y-.165,86,gold);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const letters=new THREE.Mesh(new THREE.PlaneGeometry(8,2.4),
    new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  letters.position.set(0,1.2,.171);
  screen.add(letters);

  // Keep the side entrance clear between the short and long planting beds.
  for(const side of [-1,1]){
    const u=side*4.12, start=side<0?1.1:5.1, length=10.3-start;
    block(u,start+length/2,1.05,length);
    part(u,.22,start+length/2,1.02,.44,length,'#d1c3a6');
    part(u,.45,start+length/2,1.09,.085,length+.06,stone);
    for(let d=start+.35;d<10.3;d+=.48)
      crown(x-u,squareTop+.7,end-d,1.02,.82,.89,d%1>.5?'#527231':'#63843a');
  }
  for(const u of [-4.7,-2.8,2.3,4.9]){
    const z=end+3.2+Math.abs(u)*.45;
    const h=terraceHeight(x-u,z);
    post(x-u,h+2.2,z,.26,5.1,.26,'#74543b');
    crown(x-u,h+5.15,z,5.2,4.6,4.8,u>0?'#527c3c':'#446b39');
  }
}
