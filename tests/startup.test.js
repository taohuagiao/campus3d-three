import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PerspectiveCamera} from 'three';
import {createWalker} from '../src/walker.js';

test('总览无需模型；慢网下复用下载，不覆盖主动选择',async t=>{
  let release;
  const request=t.mock.method(globalThis,'fetch',()=>new Promise(resolve=>{release=resolve}));
  const walker=createWalker({mode:'overview',camera:new PerspectiveCamera()});
  walker.update(.016);
  assert.equal(request.mock.callCount(),0);
  const pending=walker.selectAvatar('frog');
  const warm=walker.preload();
  await walker.selectAvatar('dragon');
  release(new Response(readFileSync('public/models/frog.glb')));
  await Promise.all([pending,warm]);
  assert.equal(walker.avatar,'dragon');
  await walker.selectAvatar('frog');
  assert.equal(walker.avatar,'frog');
  assert.equal(request.mock.callCount(),1);
});
