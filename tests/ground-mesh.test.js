import test from 'node:test';
import assert from 'node:assert/strict';
import {Shape,ShapeGeometry} from 'three';
import {TessellateModifier} from 'three/addons/modifiers/TessellateModifier.js';
import {drapeGround} from '../src/ground-mesh.js';
import {terraceHeight} from '../src/terraces.js';

test('道路细分保留原三角形、纹理坐标和台地高度',()=>{
  const shape=new Shape();
  shape.moveTo(-12,82);
  shape.lineTo(4.2,85);
  shape.lineTo(12,95);
  shape.lineTo(-12,95);
  const source=new ShapeGeometry(shape).rotateX(-Math.PI/2);
  const expected=new TessellateModifier(1.45,18).modify(source);
  const p=expected.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,terraceHeight(p.getX(i),p.getZ(i)));
  expected.computeVertexNormals();
  const actual=drapeGround(source);
  for(const name of ['position','normal','uv']){
    assert.deepEqual(actual.attributes[name].array,expected.attributes[name].array);
  }
});
