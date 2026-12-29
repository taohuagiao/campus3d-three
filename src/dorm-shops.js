import {MeshBasicMaterial} from 'three';
import {builder,texture,lit} from './indoor-kit.js';
import {local} from './survey.js';
import {terraceHeight} from './terraces.js';

// The front of the arcade sits just beyond the existing balcony line.
export function dormShops(parent,bounds,obstacles,base){
  const {box,finish}=builder();
  const {minX:l,maxX:r,maxZ:z}=bounds;
  const face=z+2.29;
  const sample=local(1290,464);
  const y=terraceHeight(sample.x,sample.z)+.30-base;
  const shops=[
    ['便利店',0x166458],['烘焙坊',0xac5c36],['文印店',0x38597d],
    ['茶饮',0x947044],['水果店',0x477244],['生活超市',0x9d3632],
    ['文具店',0x345679],['洗衣店',0x267a91],['小吃店',0xab482f],
    ['理发店',0x363b40],['快递服务',0x396698]
  ];
  const w=(r-l)/shops.length,trim=0x30393b,cream=0xf4e8ce;
  obstacles.push([[[l,z],[r,z],[r,face],[l,face],[l,z]]]);
  box((l+r)/2,y-.18,z+1.1,r-l,.36,2.3,0xb1a695);
  box((l+r)/2,y+3.58,z+1.52,r-l+.15,.19,3.16,cream);
  for(let i=0;i<=shops.length;i++)box(l+i*w,y+1.74,z+1.13,.24,3.5,2.33,cream);
  shops.forEach(([name,color],i)=>{
    const x=l+(i+.5)*w;
    const map=texture('shop-'+name,640,96,ctx=>{
      ctx.fillStyle='#'+color.toString(16).padStart(6,'0');ctx.fillRect(0,0,640,96);
      ctx.fillStyle='#fff8df';ctx.textAlign='center';ctx.font='bold 66px sans-serif';
      ctx.fillText(name,320,71);
      for(const a of [28,500])ctx.fillRect(a,47,112,2);
    });
    box(x,y+3.09,face,w-.24,.78,.18,0xffffff,new MeshBasicMaterial({map}));
    box(x,y+2.66,face+.27,w-.18,.09,.75,color);
    box(x,y+2.59,face+.39,w-.65,.032,.07,0xffeac5,lit);
    box(x,y+1.31,face-.35,w-.21,2.62,.14,0x283638);
    const pane=(w-.28)/6;
    for(let j=0;j<6;j++){
      const u=x+(j-2.5)*pane,door=j===2||j===3;
      box(u,y+1.31,face-.05,pane-.04,2.57,.07,door?0x344954:0x55717a);
      box(u,y+2.18,face,.995*pane,.06,.07,trim);
      box(u,y+1.01,face,pane,.115,.055,color);
      box(u,y+.09,face,pane,.18,.06,trim);
      if(door)box(x+(j===2?-.09:.09),y+1.08,face+.053,.036,.72,.046,cream);
      else{
        box(u,y+.52,face,pane-.07,.57,.05,0xd2c7aa);
        for(let k=0;k<4;k++)box(u+(k-1.5)*.16,y+.64,face+.04,.125,.19,.05,
          [0xddad51,color,0x90554c,0x74935b][(i+k)%4]);
      }
    }
  });
  const row=finish();
  row.name='四号宿舍 · 沿街商铺';
  row.userData.layer='商铺门面';
  parent.add(row);
}
