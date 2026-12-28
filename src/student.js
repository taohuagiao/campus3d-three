import { buildMascot } from './mascot.js';

const skin=0xffd4ae, hair=0x392838, blue=0x2764bc, white=0xfffdf5;

function dress({body,head,oval,stroke}) {
  // White sports jacket with a blue yoke, zipper and sunrise patch.
  oval(body,white,0,0,0,.318,.36,.263);
  oval(body,blue,0,.156,0,.34,.174,.276);
  oval(body,white,0,.24,0,.237,.118,.264);
  stroke(body,blue,.009,[[0,.165,.278],[0,-.02,.266],[0,-.21,.216]]);
  oval(body,0xffb32e,.125,.043,.247,.038,.038,.015);
  oval(head,hair,0,.092,-.088,.516,.43,.412);
  oval(head,hair,0,.303,.02,.456,.223,.36);
  for(let i=-2;i<=2;i++) {
    oval(head,hair,i*.143,.268+.015*i,.341-.029*i*i,.116,.159,.085,.49);
  }
  // A little sprout pin on the crown, visible from the follow camera.
  const sprout=oval(head,0x62bf74,.068,.56,-.04,.062,.134,.052,-.92);
  oval(head,0x93d665,-.065,.546,-.04,.054,.103,.043,.98);
  return (time,step)=>{sprout.rotation.z=-.92+.07*Math.sin(time*3)+.21*step};
}

function side({body,head,oval},arm,s) {
  oval(head,skin,s*.475,-.042,.015,.079,.104,.069);
  oval(head,hair,s*.425,.144,.141,.068,.18,.091,s*.3);
  oval(arm,blue,0,-.094,0,.109,.156,.117);
  oval(arm,white,0,-.174,0,.11,.091,.117);
  oval(arm,skin,0,-.267,.011,.092,.101,.099);
  oval(body,0x143b75,s*.235,.099,.16,.042,.156,.05,-s*.34);
}

export function buildStudent() {
  return buildMascot({name:'小芽 · 校服同学',skin,aqua:blue,belly:skin,shoes:white,dress,side});
}
