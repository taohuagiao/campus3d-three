import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadFrog, loadPink } from '../src/baby.js';

test('concurrent remote characters keep independent arm geometry and palettes', async t => {
  const bytes = await readFile(new URL('../public/models/frog.glb', import.meta.url));
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(bytes));
  const [frog, pink] = await Promise.all([loadFrog(), loadPink()]);
  assert.equal(fetch.mock.callCount(), 1);
  const arm = actor => actor.root.getObjectByName('ArmL');
  assert.notEqual(arm(frog).material, arm(pink).material);
  const vertices = actor => arm(actor).geometry.attributes.position.array;
  assert.notEqual(vertices(frog), vertices(pink));
  const rest = vertices(frog).slice();
  pink.pose(1);
  assert.deepEqual(vertices(frog), rest);
});

import { createEffectPool, releaseModel } from '../src/remote-resources.js';
import { Group, Mesh, BoxGeometry, MeshBasicMaterial } from 'three';

test('release shared mesh resources once per instance and recycle idle audio only', t => {
  const root = new Group(), mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  root.add(mesh, mesh.clone());
  const dispose = t.mock.method(mesh.geometry, 'dispose');
  releaseModel(root);
  assert.equal(dispose.mock.callCount(), 1);
  globalThis.Audio = class { pause(){} removeAttribute(){} load(){ this.unloaded = true; } };
  const pool = createEffectPool();
  const elements = Array.from({length:3}, () => pool.acquire('a'));
  assert.equal(new Set(elements).size, 3);
  elements.forEach(audio => pool.release('a', audio));
  assert.equal(elements[2].unloaded, true);
  assert.equal(pool.acquire('a'), elements[1]);
  pool.dispose();
  assert.equal(elements[0].unloaded, true);
});
