import { libraryExterior } from './library-entry.js';
import { libraryDoor } from './survey.js';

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
