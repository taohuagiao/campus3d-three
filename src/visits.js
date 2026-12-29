import { gate, eastGate, statue, track, libraryDoor, canteenDoor, busStop } from './survey.js';
import { collides } from './campus.js';

export const tour = ['scene-11','building-25','scene-1','scene-6','scene-8','building-15'];
export const views = {
  'scene-11': [[gate.x,3.25,gate.z-19],[gate.x,1.72,gate.z+2]],
  'building-25': [[-18,18,114],[libraryDoor.x,13,libraryDoor.z-6]],
  'scene-1': [[-265,45,113],[-158,6,36]],
  'scene-6': [[-43,34,-79],[-56,25,-97]],
  'scene-8': [[450,110,-95],[track.x,0,track.z]],
  'building-15': [[245,90,-6],[140,10,-105]],
  'scene-2': [[106,40,104],[26,4,66]],
  'scene-4': [[-184,40,-201],[-152,0,-169]],
  'scene-5': [[statue.x+5,5,statue.z+15],[statue.x,4,statue.z]],
  'scene-12': [[456,9,eastGate.z],[402,2,eastGate.z]],
  'scene-13': [[busStop.x+25,7,busStop.z+7],[busStop.x,2,busStop.z]],
};

const panoramaIds = {
  'scene-11':54419179,'building-2':15527761,'building-3':25472776,
  'building-25':73836364,'building-26':25472786,'building-27':25472775,
  'building-28':73836370,'scene-1':25472788,'scene-3':73836357,
  'scene-4':25472777,'scene-6':96879616,'scene-7':73836372,
  'scene-8':15527778,'scene-9':25472778,'scene-10':25472779,
};
export function panorama(item) {
  const scene = panoramaIds[item?.id] || (item?.category === 'dorm' ? 15527775 : null);
  return {
    url: 'https://www.720yun.com/t/690jedektn3?scene_id=' + (scene || 54419178),
    name: !scene ? '南校区航拍' : item.category==='dorm' ? '宿舍区实景' : '查看实景',
  };
}

// Search outwards from the selected facade, avoiding lakes and building footprints.
export function arrival(item, obstacles) {
  if(item.entrance)return item.entrance;
  const { x,z } = item.anchor;
  const positions = {
    'scene-11':[gate.x,gate.z-22], 'building-25':[libraryDoor.x,libraryDoor.z+32], 'building-27':[canteenDoor.x-18,canteenDoor.z],
    'scene-4':[-190,-150], 'scene-6':[-65,-90], 'scene-8':[track.x,track.z+28], 'scene-1':[-168,129],
    'scene-2':[71,90], 'scene-5':[statue.x,statue.z+12], 'scene-12':[440,eastGate.z],
  };
  if (positions[item.id] && !collides(obstacles,...positions[item.id],1)) return positions[item.id];
  for(let offset=8; offset<=160; offset+=3) {
    for(const [px,pz] of [[x,item.box.max.z+offset],[x,item.box.min.z-offset],[item.box.min.x-offset,z],[item.box.max.x+offset,z]]) {
      if (!collides(obstacles,px,pz,1.5)) return [px,pz];
    }
  }
  return [gate.x,gate.z-22];
}
