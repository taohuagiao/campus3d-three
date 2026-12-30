// Textures belong to the cached GLB template; instances own geometry/materials.
export function releaseModel(root) {
  if (!root) return;
  root.removeFromParent();
  const owned = new Set();
  root.traverse(node => {
    if (node.geometry) owned.add(node.geometry);
    if (node.skeleton) owned.add(node.skeleton);
    if (node.material) {
      for (const mat of [node.material].flat()) owned.add(mat);
    }
  });
  for (const resource of owned) resource.dispose();
}

// Never share a playing element between two nearby players. Retain at most
// two idle elements per effect; a burst in a large room must not grow the pool.
export function createEffectPool() {
  const idle = new Map();
  function unload(audio) {
    audio.removeAttribute('src');
    audio.load();
  }
  return {
    acquire(src) {
      const audio = idle.get(src)?.pop() ?? new Audio(src);
      audio.loop = true;
      audio.volume = 0;
      return audio;
    },
    release(src, audio) {
      audio.pause();
      audio.currentTime = 0;
      if (!idle.has(src)) idle.set(src, []);
      const list = idle.get(src);
      if (list.length < 2) list.push(audio);
      else unload(audio);
    },
    dispose() {
      for (const list of idle.values()) list.forEach(unload);
      idle.clear();
    },
  };
}
