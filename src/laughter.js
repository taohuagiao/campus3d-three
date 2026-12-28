// Start playback inside the key/pointer gesture, including on mobile browsers.
export function laughAudio(create = url => new Audio(url)) {
  let clip;
  function start() {
    try {
      clip ??= create('./audio/laugh.mp3');
      if (!clip.paused) return;
      clip.loop = true;
      clip.currentTime = 0;
      clip.play().catch(() => {}); // A blocked player must not disable the pose.
    } catch { /* No media support. */ }
  }
  function stop() {
    clip?.pause();
  }
  return { start, stop };
}
