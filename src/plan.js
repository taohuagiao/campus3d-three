import { lonLatToPixel, pixelToLonLat } from './survey.js';
import { localToLonLat, polygonRings } from './geo.js';

const colors = {
  base:'#c0db98', apron:'#e6e5df', road:'#fffdf8', sidewalk:'#e6ddc8', path:'#fdf4d6', slope:'#fdf4d6', water:'#63b9db',
  courtBlue:'#388ed0', courtGreen:'#58aa7a', field:'#78b972', track:'#d97558',
  sports:'#ec927e', plaza:'#efe6cd', building:'#fbfaf5', green:'#93bf76',
};
const pixel = ({x,z})=>{
  const {lon,lat}=localToLonLat(x,z);
  return lonLatToPixel(lon,lat);
};

export function campusPlan(geo, campus, select) {
  const $ = selector=>document.querySelector(selector);
  const plan=$('#plan'), canvas=$('#drawing'), dialog=$('#survey'), marker=$('#marker');
  const ctx=canvas.getContext('2d');
  let photo=null;
  const places=campus.items.map(item=>({item,point:pixel(item.anchor)}));
  const shapes=[];
  for(const f of geo.features) {
    const {kind,groundType,id}=f.properties;
    if(!['ground','building','corridor','stairs'].includes(kind))continue;
    const path=new Path2D();
    for(const polygon of polygonRings(f.geometry)){
      for(const ring of polygon) {
        ring.forEach((c,i)=>{
          const [x,y]=lonLatToPixel(...c);
          if(i===0)path.moveTo(x,y);
          else path.lineTo(x,y);
        });
        path.closePath();
      }
    }
    shapes.push({kind:f.properties.paving || groundType || kind,path,id});
  }
  const order=['base','green','apron','plaza','plazaSteps','plazaStage','sidewalk','path','slope','road','sports',
    'track','field','courtGreen','courtBlue','water','stairs','corridor','building'];
  shapes.sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind));
  let network,lastDraw=0;
  function draw(mini=false){
    ctx.fillStyle='#e7efdf';
    ctx.fillRect(0,0,1994,1523);
    if(photo)ctx.drawImage(photo,0,0);
    ctx.globalAlpha=mini?1:Number($('#alpha').value)/100;
    for(const {path,kind} of shapes){
      const building=kind==='building';
      ctx.lineWidth=building?3.5:2;
      ctx.strokeStyle=photo?(building?'#ffea65':kind==='water'?'#26d6ff':'#69ffc3'):(building?'#67839a':'#788b8029');
      ctx.fillStyle=colors[kind] || '#dfccb8';
      if(!photo)ctx.fill(path,'evenodd');
      ctx.stroke(path);
    }
    ctx.textAlign='center';
    ctx.font='bold 23px sans-serif';
    for(const {item,point:[x,y]} of places) {
      if(item.type==='scene'){
        ctx.fillStyle='#1667dc';
        ctx.beginPath();ctx.arc(x,y,mini?10:7,0,Math.PI*2);ctx.fill();
      }
      if(mini)continue;
      const name=item.name.replace(/号(教学楼|实训楼|宿舍楼)/,'号').replace('运动场（东区球场）','东区球场');
      ctx.strokeStyle='white';
      ctx.lineWidth=5;
      const ty=y+(item.type==='scene'?-13:8);
      ctx.strokeText(name,x,ty);
      ctx.fillStyle= item.type==='scene'?'#175ec7':'#243c58';
      ctx.fillText(name,x,ty);
    }
    ctx.globalAlpha=1;
    if(!mini && network){
      for(const peer of network.roster()){
        if(peer.mode!=='walk')continue;
        const [x,y]=pixel(peer);
        ctx.fillStyle='#097769';ctx.strokeStyle='white';ctx.lineWidth=4;
        ctx.beginPath();ctx.arc(x,y,10,0,2*Math.PI);ctx.fill();ctx.stroke();
        ctx.strokeText(peer.name,x,y-17);ctx.fillText(peer.name,x,y-17);
      }
    }
  }
  draw(true);
  plan.getContext('2d').drawImage(canvas,164,52,1710,1267,0,0,540,400);
  $('#map').onclick=()=>{draw();dialog.showModal()};
  $('#survey-close').onclick=()=>dialog.close();
  $('#alpha').oninput=()=>draw();
  $('#imagery').onchange=async event=>{
    const file=event.target.files?.[0];
    if(!file)return;
    const note=$('#survey-note');
    try{
      const image=await createImageBitmap(file);
      if(image.width!==1994||image.height!==1523){
        image.close();
        throw Error('尺寸不符，请选择原始 1994 × 1523 配准底图。');
      }
      photo?.close();
      photo=image;
      draw();
      note.textContent='卫星图仅在本机显示。拖动滑块检查模型轮廓，坐标为参考值。';
    }catch(e){note.textContent=e.message}
    event.target.value='';
  };
  function pointer(event) {
    const rect=canvas.getBoundingClientRect();
    return [(event.clientX-rect.left)*1994/rect.width,(event.clientY-rect.top)*1523/rect.height];
  }
  canvas.onpointermove=event=>{
    const [lon,lat]=pixelToLonLat(...pointer(event));
    $('#coordinate').textContent=lon.toFixed(6)+'° E · '+lat.toFixed(6)+'° N';
  };
  canvas.onclick=event=>{
    const [x,y]=pointer(event);
    const shape=shapes.find(s=>s.kind==='building' && ctx.isPointInPath(s.path,x,y,'evenodd'));
    let pick=campus.itemMap.get(shape?.id);
    if(!pick){
      let closest=46;
      for(const {item,point:[px,py]} of places){
        const d=Math.hypot(px-x,py-y);
        if(d<closest){closest=d;pick=item}
      }
    }
    if(pick){dialog.close();select(pick)}
  };
  return (controls,net)=>{
    network=net;
    if(dialog.open && performance.now()-lastDraw>350){
      lastDraw=performance.now();
      draw();
    }
    const [x,y]=pixel(controls.mode==='overview'?controls.orbit.target:controls.camera.position);
    marker.style.left=(x-164)/17.1+'%';
    marker.style.top=(y-52)/12.67+'%';
    marker.style.transform='translate(-50%,-50%) rotate('+controls.getHeading()+'rad)';
  };
}
