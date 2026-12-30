// The campus instantiates the same parts directly. Export standalone GLBs for editing.
import {writeFile} from 'node:fs/promises';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {builder} from '../../src/indoor-kit.js';
import {hoop} from '../../src/sports.js';

globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob){
    this.result=await blob.arrayBuffer();
    this.onloadend?.();
  }
};
for(const indoor of [false,true]){
  const kit=builder();
  hoop(kit.box,0,0,0,1,indoor);
  const model=kit.finish();
  model.name=indoor?'indoor-hoop':'outdoor-hoop';
  const data=await new GLTFExporter().parseAsync(model,{binary:true});
  await writeFile(new URL(model.name+'.glb',import.meta.url),new Uint8Array(data));
}
