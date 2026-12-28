import { buildMascot } from './mascot.js';

const cream=0xfff5dc, mint=0x50c7ad, skin=0xffd3ad;

function dress({body,head,oval,stroke}) {
  // A mint romper, scalloped bib and a single curl above the forehead.
  oval(body,mint,0,0,0,.337,.35,.28);
  oval(body,cream,0,.106,.198,.212,.175,.092);
  oval(body,0xffac43,0,.104,.283,.059,.058,.018);
  stroke(head,0x633929,.031,[[0,.422,.028],[-.078,.52,.04],[.014,.583,.052],[.069,.521,.067],[.03,.5,.073]]);
  head.scale.setScalar(1.19);
  head.position.y=.635;
}

function side({head,oval},arm,s) {
  oval(head,skin,s*.471,-.033,.01,.084,.094,.074);
  oval(head,0xf99780,s*.482,-.031,.071,.046,.052,.02);
  oval(arm,mint,0,-.084,0,.115,.139,.127);
  oval(arm,cream,0,-.172,0,.113,.049,.118);
  oval(arm,skin,0,-.265,0,.111,.124,.112);
}

export function buildBaby() {
  return buildMascot({name:'奶娃 · 薄荷糖',skin,aqua:mint,belly:skin,dress,side,backpack:false,shoes:cream});
}
