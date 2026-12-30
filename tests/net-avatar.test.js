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
