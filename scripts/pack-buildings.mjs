// Lossless EXT_meshopt_compression for self-contained geometry buffers.
// Preserve node names, instance accessors, materials, indices and texture bytes.
import {MeshoptEncoder} from 'meshoptimizer/encoder';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';

const ext='EXT_meshopt_compression';
const padding=n=>(4-n%4)%4;
function chunk(data,type){
  const head=Buffer.alloc(8);
  head.writeUInt32LE(data.length+padding(data.length));
  head.write(type,4);
  return Buffer.concat([head,data,Buffer.alloc(padding(data.length),type==='JSON'?32:0)]);
}
function pack(source,shared){
  const end=20+source.readUInt32LE(12);
  const doc=JSON.parse(source.subarray(20,end));
  if(doc.buffers.length!==1||doc.buffers[0].uri||doc.extensionsUsed?.includes(ext))return source;
  // Share existing content-addressed dorm finishes across all wings.
  // Only remove views in dense meshes with no other bufferView references.
  if(!doc.accessors.some(a=>a.sparse)&&!doc.extensionsUsed?.some(e=>e!=='EXT_mesh_gpu_instancing')){
    const removed=new Set();
    for(const image of doc.images??[]){
      if(image.mimeType!=='image/png'||image.bufferView==null)continue;
      const view=doc.bufferViews[image.bufferView],start=end+8+(view.byteOffset??0);
      const name=createHash('sha256').update(source.subarray(start,start+view.byteLength)).digest('hex').slice(0,16);
      const uri='dorm-textures/'+name+'.png';
      if(!shared.has(uri))continue;
      removed.add(image.bufferView);
      image.uri=uri;
      delete image.bufferView;
    }
    const indices=new Map();
    doc.bufferViews=doc.bufferViews.filter((_,i)=>{
      if(removed.has(i))return false;
      indices.set(i,indices.size);
      return true;
    });
    for(const entry of [...doc.accessors,...doc.images??[]]){
      if(entry.bufferView!=null)entry.bufferView=indices.get(entry.bufferView);
    }
  }
  const accessors=new Map(doc.accessors.map(a=>[a.bufferView,a]));
  let size=0,compressed=false;
  const blocks=[];
  for(const [index,view] of doc.bufferViews.entries()){
    const start=end+8+(view.byteOffset??0);
    const raw=source.subarray(start,start+view.byteLength);
    let block=raw;
    const a=accessors.get(index);
    if(a&&raw.length>=1024&&!a.byteOffset&&!a.sparse){
      const stride=raw.length/a.count;
      const mode=view.target===34963?'INDICES':'ATTRIBUTES';
      const valid=mode==='INDICES'?[2,4].includes(stride):stride%4===0&&stride>=4&&stride<=256;
      if(valid){
        const encoded=MeshoptEncoder.encodeGltfBuffer(raw,a.count,stride,mode);
        if(encoded.length+180<raw.length){
          const decoded=Buffer.alloc(raw.length);
          MeshoptDecoder.decodeGltfBuffer(decoded,a.count,stride,encoded,mode);
          if(!raw.equals(decoded))throw Error('Meshopt 校验失败 '+index);
          block=encoded;
          view.extensions={...view.extensions,[ext]:{buffer:0,byteOffset:size,byteLength:block.length,
            byteStride:stride,count:a.count,mode}};
          view.buffer=1;
          compressed=true;
        }
      }
    }
    if(view.buffer===0)view.byteOffset=size;
    blocks.push(block,Buffer.alloc(padding(block.length)));
    size+=block.length+padding(block.length);
  }
  if(!compressed)return source;
  doc.extensionsUsed=[...doc.extensionsUsed??[],ext];
  doc.extensionsRequired=[...doc.extensionsRequired??[],ext];
  doc.buffers=[{byteLength:size},{byteLength:doc.buffers[0].byteLength,extensions:{[ext]:{fallback:true}}}];
  const output=Buffer.concat([source.subarray(0,12),chunk(Buffer.from(JSON.stringify(doc)),'JSON'),
    chunk(Buffer.concat(blocks),'BIN\0')]);
  output.writeUInt32LE(output.length,8);
  return output;
}

export async function campusAssets(){
  await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
  const files={},assets=[];
  const shared=new Set(readdirSync('public/models/buildings/dorm-textures').map(name=>'dorm-textures/'+name));
  let before=0,after=0;
  for(const path of readdirSync('public',{recursive:true})){
    const file=join('public',path);
    if(!statSync(file).isFile())continue;
    let source=readFileSync(file),fileName=path.replaceAll('\\','/');
    if(/^models\/buildings\/.*\.glb$/.test(fileName)){
      before+=source.length;
      source=pack(source,shared);
      after+=source.length;
    }
    if(/^(data\/|glass\/|models\/.*\.glb$)/.test(fileName)){
      const hash=createHash('sha256').update(source).digest('hex').slice(0,16);
      const key='./'+fileName;
      fileName=fileName.replace(/(\.[^.]+)$/,'.'+hash+'$1');
      files[key]='./'+fileName;
    }
    assets.push({type:'asset',source,fileName});
  }
  console.log('建筑 GLB 字节数',before,'→',after);
  return {name:'campus-assets',config:()=>({define:{__CAMPUS_FILES__:JSON.stringify(files)},
    build:{copyPublicDir:false}}),
    transformIndexHtml(){
      return Object.entries(files).filter(([url])=>url.startsWith('./data/')).map(([,href])=>({
        tag:'link',attrs:{rel:'preload',as:'fetch',href,crossorigin:'anonymous'},injectTo:'head'
      }));
    },
    generateBundle(){for(const asset of assets)this.emitFile(asset)}
  };
}
