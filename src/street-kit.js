import * as T from 'three';
import {paint,round} from './indoor-kit.js';

export const lens=new T.MeshStandardMaterial({roughness:.48,emissive:0xffe5ac,emissiveIntensity:.22});
const metal=0x394f59,trim=0xb6bfbc;
const shaft=new T.CylinderGeometry(.35,.5,1,10);
const tyre=new T.TorusGeometry(.205,.045,6,20);

export function streetLamp(box,x,y,z,yaw){
  const part=(r,h,w,t,d,c,rz=0,shape,mat=paint)=>
    box(x+r*Math.cos(yaw),y+h,z-r*Math.sin(yaw),w,t,d,c,mat,rz,yaw,0,shape);
  part(0,.18,.34,.82,.34,metal,0,round);
  part(0,3.31,.157,5.62,.157,metal,0,shaft);
  for(const h of [.57,.69,5.88,6.09])part(0,h,.21,.065,.21,trim,0,round);
  part(.38,5.8,.07,.96,.07,metal,-.93,round);
  part(.69,6.1,1.46,.085,.08,metal,.08);
  part(1.39,6.15,.86,.115,.35,metal,.08);
  part(1.41,6.078,.67,.045,.28,0xfff1db,.08,undefined,lens);
}

export function shelter(box,x,y,z){
  box(x,y+3.29,z,4,.16,12,metal);
  for(const s of [-1,1])box(x+s*1.94,y+3.2,z,.12,.14,12,trim);
  for(const dz of [-5,0,5]){
    box(x-1,y+1.62,z+dz,.2,3.24,.2,trim,paint,0,0,0,round);
    box(x-1,y+.12,z+dz,.39,.32,.39,metal);
    box(x,y+3.12,z+dz,3.85,.2,.09,trim);
    box(x-.32,y+2.74,z+dz,1.59,.1,.09,metal,.49);
  }
  for(const dz of [-3,0,3]){
    for(const s of [-1,1])box(x,y+.23,z+dz+s*1.21,.51,.46,.095,metal);
    for(let i=0;i<5;i++)box(x-.22+i*.11,y+.48,z+dz,.097,.061,2.94,0xb27954);
  }
}

// Local front along +Z, parked nose out from the canteen.
export function scooter(box,x,y,z,color){
  const part=(a,b,c,...args)=>box(x+a,y+b,z+c,...args);
  for(const s of [-1,1]){
    part(0,.25,.56*s,1,1,1,0x29282a,paint,0,Math.PI/2,0,tyre);
    part(0,.25,.56*s,.25,.15,.25,trim,paint,0,0,Math.PI/2,round);
    part(.103*s,.54,.476,.04,.64,.04,trim,paint,0,0,-.29,round);
    part(.24*s,1.14,.29,.18,.06,.06,metal);
    part(.125*s,.15,-.2,.03,.33,.03,metal,s*.27);
  }
  part(0,.29,0,.35,.09,.94,metal);
  part(0,.51,-.36,.39,.32,.64,color);
  part(0,.71,-.38,.42,.1,.69,0x363133);
  part(0,.73,.35,.32,.79,.13,color,paint,0,0,-.23);
  part(0,1.14,.29,.52,.05,.05,trim);
  part(0,1.08,.37,.27,.17,.12,color);
  part(0,1.08,.44,.19,.1,.02,0xfef1cc,lens);
  part(0,.58,-.69,.24,.065,.03,0xb23d34);
}
