import { libraryExterior } from './library-entry.js';
import { gate, libraryDoor } from './survey.js';

// All placements are in campus metres. Elevation is relative to the surveyed terrace.
export const buildings = [{
  id: 'building-25',
  name: '图书馆',
  url: './models/buildings/library.glb',
  x: libraryDoor.x - 12,
  z: libraryDoor.z - 21.279,
  elevation: 0,
  yaw: 0,
  scale: 1,
  entrance: [libraryDoor.x, libraryDoor.z + 32],
  entranceYaw: 0,
  retain: ['图书馆 · 挑空门厅', '楼层与房间'],
  fallback: { trim: '程序化外窗' },
  // The existing hall, stairs and storey controllers stay active on both paths.
  collision: libraryExterior,
}];

// The walk system owns the storey transforms and furniture LODs. GLBs are
// already oriented to geographic north, including the reflected wings.
export function teachingAssets(campus) {
  if (!campus.teaching) return [];
  const { plans } = campus.teaching;
  const entries = plans.map(p => ({
    item: p.item, legacy: p.legacy,
    x: (p.west+p.east)/2, z: (p.n+p.s)/2,
    file: 'teaching-'+p.item.id.split('-')[1].padStart(2,'0'),
  }));
  const bridge = campus.teachingBridge;
  if (bridge) entries.push({
    item: bridge, legacy: [bridge.group], file: 'teaching-corridors',
    x: (plans[0].left+plans[0].right)/2,
    z: (plans[0].s+plans.at(-1).n)/2, pickable: false,
  });
  return entries.map(entry => ({
    ...entry, id: entry.item.id, name: entry.item.name,
    url: './models/buildings/'+entry.file+'.glb',
    elevation: 0, yaw: 0, scale: 1,
  }));
}

import residences from '../assets/buildings/dorms/dorm-registry.json' with {type:'json'};

export function dormAssets(campus) {
  return residences.flatMap(plan => {
    const item=campus.itemMap.get(plan.id);
    if (!item?.layout || item.category!=='dorm') return [];
    return [{
      ...plan,item,dorm:true,scale:1,elevation:0,
      url:'./models/buildings/'+plan.file+'.glb',
      retain:['楼层与房间','宿舍刷脸闸机',...item.group.children.filter(o=>o.userData.layer==='入口层').map(o=>o.name)],
    }];
  });
}

import firstHall from '../assets/buildings/dining-01/config.json' with {type:'json'};
import secondHall from '../assets/buildings/dining-02/config.json' with {type:'json'};

// Match the two 12-tread flights and the 1.5 m intermediate landing.
function westSteps(plan) {
  const [,base]=plan.origin, [west,north]=plan.bounds;
  const height=u=>base+plan.floor+plan.rise*(24-
    Math.max(0,Math.min(12,Math.floor((u-2.5)*4)))-
    Math.max(0,Math.min(12,Math.floor((u-7)*4))))/24;
  return {
    floor(x,z){
      const u=west-x,v=plan.westDeck-z;
      if(u>=0&&u<=12&&Math.abs(v)<=1.8)return height(u);
      if(u>=0&&u<2&&z>=north+15.8&&z<north+18.2)return base+.052+(plan.floor-.052)*(north+18.2-z)/2.4;
      if(u>=0&&u<2&&Math.abs(z-north-13)<=2.8)return base+plan.floor;
      if(u>=0&&u<15&&z>=north&&z<north+27.6)return base+.052;
      if(Math.abs(x-plan.entrance)<5.3&&z<plan.bounds[1]&&z>=plan.bounds[1]-2)return base+plan.floor;
    },
    blocked(x,z,r){
      const u=west-x,v=plan.westDeck-z;
      if(u<0||u>12+r)return false;
      if(z>=north+15.8&&z<=north+18.2&&Math.abs(Math.abs(u-1)-.86)<r)return true;
      if(u<.9+r&&Math.abs(z-north-20.41)<1.02+r)return true;
      if(u<10&&Math.abs(Math.abs(v)-1.65)<r+.1)return true;
      return u<11.4&&Math.abs(v+1.9)<r+.1;
    },
    ceiling:()=>Infinity,update:()=>''
  };
}

export function diningAssets(campus){
  return [firstHall,secondHall].flatMap((plan,index)=>{
    const item=campus.itemMap.get(plan.id);
    if(!item?.diningLegacy)return [];
    const [x,elevation,z]=plan.origin;
    return [{item,id:item.id,name:item.name,x,z,elevation,yaw:0,scale:1,dining:true,
      legacy:item.diningLegacy,url:'./models/buildings/dining-0'+(index+1)+'.glb',
      collision:index?westSteps(plan):undefined}];
  });
}

export function gateAssets(campus){
  const fallback=campus.group.getObjectByName('正门 · 回退');
  if(!fallback)return [];
  const item={id:'main-gate',name:'校园正门'};
  return [{item,id:item.id,name:item.name,legacy:[fallback],pickable:false,
    url:'./models/buildings/main-gate.glb',x:gate.x,z:gate.z,elevation:0,yaw:0,scale:1}];
}
