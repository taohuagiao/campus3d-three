// Unlock audio inside the user gesture, but start the loop only after landing.
export function laughAudio(create=()=>new AudioContext()) {
  let context,decoded,source,meter,samples,requested=false;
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
    if(!meter) {
      meter=context.createAnalyser();
      meter.fftSize=1024;
      samples=new Float32Array(meter.fftSize);
      meter.connect(context.destination);
    }
    source=context.createBufferSource();
    source.buffer=buffer;
    source.loop=true;
    source.connect(meter);
    source.start();
  }
  function stop() {
    requested=false;
    source?.stop();
    source?.disconnect();
    source=null;
  }
  function level() {
    if(!source || context.state!=='running')return null;
    meter.getFloatTimeDomainData(samples);
    let energy=0;
    for(const x of samples)energy+=x*x;
    return Math.min(1,Math.sqrt(energy/samples.length)*7);
  }
  return {prepare,start,stop,level};
}
