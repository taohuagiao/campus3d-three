// Unlock audio inside the user gesture, but start the loop only after landing.
export function laughAudio(create=()=>new AudioContext()) {
  let context,decoded,source,startedAt,requested=false;
  function prepare() {
    try {
      context ??= create();
      if(context.state==='suspended')context.resume().catch(()=>{});
      decoded ??= fetch('./audio/laugh.mp3').then(r=>r.arrayBuffer())
        .then(bytes=>context.decodeAudioData(bytes)).catch(()=>{decoded=null});
    } catch { /* The animation also works without audio support. */ }
  }
  async function start() {
    if(requested)return;
    requested=true;
    const buffer=await decoded;
    if(!requested || source || !buffer)return;
    source=context.createBufferSource();
    source.buffer=buffer;
    source.loop=true;
    source.connect(context.destination);
    startedAt=context.currentTime;
    source.start();
  }
  function stop() {
    requested=false;
    source?.stop();
    source?.disconnect();
    source=null;
  }
  function elapsed() {
    return source && context.state==='running' ? context.currentTime-startedAt : null;
  }
  return {prepare,start,stop,elapsed};
}

// Stream the longer call instead of decoding a minute of stereo PCM on mobile.
export function dragonCall(create=url=>new Audio(url)) {
  let clip;
  return {
    start(){
      clip??=create('./audio/dragon-call.mp3');
      clip.loop=true;
      clip.currentTime=0;
      clip.play().catch(()=>{});
    },
    stop(){clip?.pause()}
  };
}
