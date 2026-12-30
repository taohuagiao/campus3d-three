import * as T from 'three';
import {paint,shade} from './indoor-kit.js';
const dark=0x292329,aluminium=0xbcb3a6,cream=0xf9efe4;
const tire=new T.CylinderGeometry(.5,.5,1,24);

export function parkedCar(draw,x,z,ground,body){
  const box=(x,y,z,...args)=>draw(x,y+ground,z,...args);
  const pane=0x536775;


  box(x,.004,z,5.45,.002,2.89,0xffffff,shade());
  box(x,.755,z,4.5,.58,1.83,body);
  box(x-.21,1.259,z,2.62,.53,1.69,pane);
  box(x-.21,1.57,z,2.56,.12,1.71,body);
  for(let i=0;i<4;i++)box(x+2.255,.59+i*.05,z,.022,.034,.91,dark);
  for(const s of [-1,1]){
    box(x-.21+s*1.49,1.29,z,.06,.766,1.68,pane,paint,s*.65);
    box(x+.1,1.27,z+s*.856,.117,.54,.047,body);
    box(x+.91,1.16,z+s*.93,.25,.11,.28,body);
    box(x,.983,z+s*.925,3.88,.038,.029,aluminium);
    for(const k of [-1,1]){
      box(x+1.41*k,.344,z+s*.888,.685,.2,.685,dark,paint,0,0,Math.PI/2,tire);
      box(x+1.41*k,.344,z+s*.996,.406,.031,.406,aluminium,paint,0,0,Math.PI/2,tire);
      box(x-.43+.62*k,.926,z+s*.931,.17,.036,.031,aluminium);
      box(x+1.41*k,.344,z+s*1.017,.336,.012,.336,dark,paint,0,0,Math.PI/2,tire);
      for(let i=0;i<3;i++)box(x+1.41*k,.344,z+s*1.028,.352,.043,.015,aluminium,paint,i*Math.PI/3);
      box(x+k*2.245,.816,z+s*.64,.04,.16,.39,k<0?0xd82f27:cream);
    }
  }
}
