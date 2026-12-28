// Six short voiced "ha" pulses per second, with a breath between groups.
// Generate a loop locally. No microphone, network access or prerecorded samples.
export function laughSamples(rate) {
  const samples=new Float32Array(rate*2);
  const pitches=[385,425,371,330,303,0,326,412,396,356,284,0];
  let seed=2753;
  for(const [i,pitch] of pitches.entries()){
    if(!pitch)continue;
    let phase=0;
    const n=Math.floor(rate*(i%6===4?.202:.152));
    const start=Math.floor(i*rate/6);
    for(let j=0;j<n;j++){
      const u=j/n;
      const f=pitch*(.96+.18*Math.sin(Math.PI*Math.sqrt(u))-.27*u);
      phase+=2*Math.PI*f/rate;
      // Concentrate the harmonics around the open vowel's resonances.
      let voiced=0;
      for(let k=1;k<=10;k++){
        const freq=k*f;
        const a=.8*Math.exp(-(((freq-935)/243)**2))+.44*Math.exp(-(((freq-1510)/343)**2))
              +.19*Math.exp(-(((freq-3090)/410)**2))+.46/k;
        voiced+=Math.sin(phase*k)*a;
      }
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const breath=(seed/2147483648-1)*.19*Math.exp(-u*10);
      const gain=.23*(1-.052*(i%6))*Math.sin(Math.PI*Math.pow(u,.71))**1.6;
      samples[start+j]=gain*(Math.tanh(voiced*.72)+breath);
    }
  }
  return samples;
}

export function laughAudio(){
  let context,buffer,source,volume;
  function stop(){
    if(!source)return;
    const t=context.currentTime;
    volume.gain.setTargetAtTime(0,t,.009);
    source.stop(t+.05);
    source=null;
  }
  function start(){
    if(source || !window.AudioContext)return;
    try {
      context ??= new window.AudioContext();
      if(context.state==='suspended')context.resume().catch(()=>{});
      if(!buffer) {
        buffer=context.createBuffer(1,2*context.sampleRate,context.sampleRate);
        buffer.copyToChannel(laughSamples(context.sampleRate),0);
      }
      source=context.createBufferSource();
      source.buffer=buffer;
      source.loop=true;
      volume=context.createGain();
      source.connect(volume).connect(context.destination);
      source.start();
    } catch { source=null; } // Keep the gesture available without audio.
  }
  return {start,stop};
}
