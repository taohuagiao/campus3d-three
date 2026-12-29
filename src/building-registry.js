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
