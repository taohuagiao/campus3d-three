import {request} from './resources.js';
import { BoxGeometry, Group, ImageLoader, InstancedMesh, Matrix4, Texture, Vector3 } from 'three';

// One image request and decode per finish within a campus load. The GLTF
// parser can still assign texture metadata independently in each document.
export function dormImages() {
  const images=new Map();
  const loader=new ImageLoader();
  return manager=>manager.addHandler(/^dorm-textures\//,{
    load(url,done,progress,fail){
      if(!images.has(url))images.set(url,request(url,async response=>{
        const objectURL=URL.createObjectURL(await response.blob());
        try{return await loader.loadAsync(objectURL)}
        finally{URL.revokeObjectURL(objectURL)}
      }).catch(error=>{images.delete(url);throw error}));
      images.get(url).then(image=>{
        const texture=new Texture(image);
        texture.needsUpdate=true;
        done(texture);
      },error=>{
        manager.itemError(url);
        fail(error);
      });
    }
  });
}

// All exterior solids in this template are boxes, except small pipework
// omitted at distance. At campus scale batch the boxes by finish, dropping
// bevels and preserving the surveyed openings, transforms and roof silhouette.
export function dormRange(item,model,meshes){
  const small=/^(Laundry|Drying|Drain|Services|Grille|BalconyBaluster|RailPost|RoomsMullion)/;
  const far=new Group(),cube=new BoxGeometry(),groups=new Map();
  const transform=new Matrix4(),size=new Vector3();
  for(const mesh of meshes){
    if(small.test(mesh.name))continue;
    mesh.updateMatrix();
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    mesh.geometry.boundingBox.getSize(size);
    const material=mesh.material;
    if(!groups.has(material))groups.set(material,[]);
    const matrices=groups.get(material);
    for(let j=0;j<(mesh.isInstancedMesh?mesh.count:1);j++){
      transform.identity();
      if(mesh.isInstancedMesh)mesh.getMatrixAt(j,transform);
      matrices.push(transform.premultiply(mesh.matrix).scale(size).clone());
    }
  }
  for(const [material,matrices] of groups){
    const batch=new InstancedMesh(cube,material,matrices.length);
    matrices.forEach((matrix,i)=>batch.setMatrixAt(i,matrix));
    batch.receiveShadow=true;
    batch.castShadow=!material.transparent;
    far.add(batch);
  }
  far.visible=false;
  model.add(far);
  model.userData.updateRange=position=>{
    const distant=item.box.distanceToPoint(position)>110;
    if(far.visible===distant)return;
    far.visible=distant;
    for(const mesh of meshes)mesh.visible=!distant;
  };
  // The original meshes own the shared materials and remain pick targets.
  return ()=>{
    far.removeFromParent();
    for(const batch of far.children)batch.dispose();
    cube.dispose();
    delete model.userData.updateRange;
  };
}
