// Production maps logical URLs to immutable, content-addressed files.
// Keep data: URLs, dev server and offline exports working without a manifest.
const files=typeof __CAMPUS_FILES__==='undefined'?{}:__CAMPUS_FILES__;
export const resource=url=>files[url]??url;

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function request(url,read,{timeout=20000,retries=3,delay=450}={}){
  for(let attempt=0;;attempt++){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),timeout);
    try{
      const response=await fetch(resource(url),{signal:controller.signal,cache:attempt?'reload':'default'});
      if(!response.ok)throw Error('HTTP '+response.status);
      if(response.headers.get('content-type')?.includes('text/html'))throw Error('资源被重定向到网页');
      return await read(response);
    }catch(error){
      if(attempt>=retries)throw Error(url.slice(0,100)+' '+(controller.signal.aborted?'下载超时':error.message));
    }finally{clearTimeout(timer)}
    await sleep(delay*2**attempt);
  }
}

export function glb(url,progress){
  return request(url,async response=>{
    let data;
    if(progress&&response.body){
      const reader=response.body.getReader(),chunks=[];
      let length=0;
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        chunks.push(value);
        length+=value.length;
        progress(length);
      }
      const bytes=new Uint8Array(length);
      let offset=0;
      for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
      data=bytes.buffer;
    }else data=await response.arrayBuffer();
    const header=new DataView(data);
    if(data.byteLength<20||header.getUint32(0,true)!==0x46546c67||
       header.getUint32(4,true)!==2||header.getUint32(8,true)!==data.byteLength)
      throw Error('GLB 文件不完整');
    return data;
  },{timeout:90000});
}

// Recompute priority at dispatch, including after a teleport. Keep result
// indices stable for callers that own the per-building disposal callbacks.
export async function scheduled(jobs,limit,score,run){
  const waiting=jobs.map((job,index)=>({job,index}));
  const results=new Array(jobs.length);
  async function worker(){
    while(waiting.length){
      let best=0,lowest=Infinity;
      for(const [i,{job}] of waiting.entries()){
        const value=score(job);
        if(value<lowest){lowest=value;best=i}
      }
      const [{job,index}]=waiting.splice(best,1);
      results[index]=await run(job,index);
    }
  }
  await Promise.all(Array.from({length:limit},worker));
  return results;
}
