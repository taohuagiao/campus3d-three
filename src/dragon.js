import { buildMascot } from './mascot.js';

const skin=0x21c7b4, aqua=0x097e88, belly=0xfff3cf, gold=0xffaf36;
const scarf=0xf25238, navy=0x244d91;

function dress({body,head,oval,stroke,group}) {
  oval(body,skin,0,0,0,.34,.38,.28);
  oval(body,belly,0,-.02,.115,.275,.31,.2);
  oval(body,scarf,0,.222,0,.365,.105,.316);
  oval(body,scarf,0,.205,.31,.076,.066,.055);
  for(const s of [-1,1])oval(body,scarf,s*.07,.135,.3,.045,.12,.037,s*.63);

  const tail=group(body,0,-.246,-.15);
  stroke(tail,skin,.079,[[0,0,0],[0,-.05,-.2],[.095,-.033,-.4],[.13,.034,-.54]]);
  oval(tail,aqua,.15,.106,-.59,.064,.157,.061,-.48);
  oval(tail,skin,.068,.069,-.6,.062,.114,.055,.68);

  oval(head,aqua,0,.245,-.325,.092,.208,.13).rotation.x=-.46;
  oval(head,aqua,0,.076,-.393,.076,.12,.098);
  return (time,step)=>{tail.rotation.y=.43*Math.sin(time*4)+.28*step};
}

function side({body,head,oval,stroke},arm,s) {
    oval(arm,skin,0,-.139,0,.099,.203,.112);
    oval(arm,belly,0,-.261,.008,.095,.101,.11);
    oval(body,navy,s*.248,.107,.156,.049,.14,.05,-s*.39);
    // Forked amber horns and fin-shaped ears.
    stroke(head,gold,.052,[[s*.235,.296,-.085],[s*.286,.46,-.13],[s*.25,.555,-.154]]);
    stroke(head,gold,.041,[[s*.28,.44,-.13],[s*.36,.484,-.136]]);
    oval(head,aqua,s*.471,.107,-.084,.092,.205,.097,-s*.98);
    oval(head,0x81edc8,s*.492,.135,-.014,.049,.145,.046,-s*.98);
    oval(head,aqua,s*.043,-.03,.45,.012,.009,.008);
}

export function buildDragon() {
  return buildMascot({name:'小青龙 · 阿浪',skin,aqua,belly,dress,side});
}
