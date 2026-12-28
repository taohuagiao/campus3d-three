// Private QA overlay. Do not include the satellite background in the public build.
import fs from 'node:fs';
import {lonLatToPixel, registerCampus} from '../src/survey.js';
import {polygonRings} from '../src/geo.js';
const {createCanvas,loadImage}=await import(process.env.CANVAS_MODULE || '@napi-rs/canvas');
const geo=registerCampus(JSON.parse(fs.readFileSync('public/data/campus.geojson')));
const image=await loadImage(process.argv[2] || '../campus3d-cesium/reference_clean.png');
if(image.width!==1994||image.height!==1523)throw Error('需要原始 1994 × 1523 卫星图');
const canvas=createCanvas(1994,1523);
const ctx=canvas.getContext('2d');
ctx.drawImage(image,0,0);
ctx.fillStyle='#011b3050';
ctx.fillRect(0,0,1994,1523);
ctx.lineJoin='round';
const colors={building:'#fffffa',road:'#9aff81',water:'#50d7ff',base:'#ffba69',other:'#8ff3e6',scene:'#ffcf4b'};
for(const {properties:p,geometry} of geo.features){
  if(p.kind!=='ground' && p.kind!=='building')continue;
  const type=p.groundType||p.kind;
  ctx.lineWidth=colors[type]?2.3:1.3;
  ctx.strokeStyle=colors[type]||colors.other;
  for(const poly of polygonRings(geometry))for(const ring of poly) {
    ctx.beginPath();
    ring.forEach(c=>ctx.lineTo(...lonLatToPixel(...c)));
    ctx.stroke();
  }
}
for(const {properties:p,geometry} of geo.features){
  if(p.kind!=='scene')continue;
  const [x,y]=lonLatToPixel(...geometry.coordinates);
  ctx.fillStyle=colors.scene;
  ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fill();
  ctx.font='bold 21px "Noto Sans CJK SC", sans-serif';
  const label=p.name.replace('运动场（东区球场）','东区球场');
  const width=ctx.measureText(label).width;
  ctx.fillStyle='#122b40ec';
  ctx.fillRect(x-width/2-9,y-46,width+18,32);
  ctx.fillStyle='#fff';
  ctx.fillText(label,x-width/2,y-23);
}
ctx.fillStyle='#102538ef';
ctx.fillRect(0,1374,1994,149);
ctx.font='bold 35px "Noto Sans CJK SC", sans-serif';
ctx.fillStyle='#fff';
ctx.fillText('茂名职业技术学院  /  南校区卫星图叠合检查',58,1434);
ctx.font='23px "Noto Sans CJK SC", sans-serif';
ctx.fillStyle='#afc5da';
ctx.fillText('原项目参考影像  ·  北向上  ·  相对位置核对  ·  非测绘成果',60,1481);
let x=1010;
for(const [key,label] of Object.entries({building:'建筑',road:'车道',other:'步道与场地',water:'水面',scene:'地标',base:'校界示意'})){
  ctx.fillStyle=colors[key];ctx.fillRect(x,1441,26,6);
  ctx.fillStyle='#fff';ctx.fillText(label,x+35,1452);
  x+=ctx.measureText(label).width+78;
}
fs.mkdirSync('exports',{recursive:true});
fs.writeFileSync('exports/MMPT-Alignment.jpg',canvas.toBuffer('image/jpeg',93));
