import { MathUtils } from 'three';

// Positive travel is forward. During the support half of the cycle the
// sole sweeps back nearly linearly, then clears the floor on the return.
export function gait(stride,pace,jump){
  const air=MathUtils.smoothstep(jump,0,.52);
  const ground=pace*(1-air);
  const wave=Math.sin(stride),pass=Math.cos(stride);
  const travel=ground*wave*(.83+.17*wave*wave);
  const transfer=ground*pass;
  const rise=transfer*pass;
  return {air,ground,travel,transfer,rise};
}

// Project the two leg segments, including the offset of the GLB knee.
export function hipHeight(upper,flex,spread){
  // XYZ hip rotation rolls the lateral offsets (22 + 20 mm at unit
  // scale) into the vertical axis before the thigh pitches forward.
  const down=.127+.121*Math.cos(flex)-.013*Math.sin(flex);
  const forward=.020-.121*Math.sin(flex)-.013*Math.cos(flex);
  const projected=down*Math.cos(spread)-.042*Math.sin(Math.abs(spread));
  return .044+projected*Math.cos(upper)+forward*Math.sin(upper);
}
