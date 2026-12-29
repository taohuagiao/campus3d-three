import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {createFpvFilm} from '../src/fpv-tour.js';
for(const z of [-350,350])test(`FPV continuous camera from overview z=${z}`,()=>{
  const home={position:new Vector3(10,950,z),target:new Vector3()};
  const path=createFpvFilm({from:home,home});
  let prev=path.sample(0);
  assert.ok(prev.position.equals(home.position));
  for(let t=.05;t<path.duration;t+=.05){
    const pose=path.sample(t);
    assert.ok(prev.quaternion.angleTo(pose.quaternion)<.1,`abrupt turn at ${t}`);
    assert.ok(prev.position.distanceTo(pose.position)<12);
    prev=pose;
  }
  assert.ok(path.sample(path.duration).position.distanceTo(home.position)<1e-5);
});
