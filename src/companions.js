import { loadPink } from './baby.js';

export const characterModels={
  frog:'./models/frog.glb',
  pink:'./models/pink.glb',
};

export const companions={pink:{name:'奶粉',height:1.34}};

export async function loadCompanion(id,bytes){
  if(id!=='pink')throw new Error('未知角色');
  return loadPink(bytes);
}
