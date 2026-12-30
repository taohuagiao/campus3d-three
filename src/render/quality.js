const profiles={
  fast:{ratio:1,shadow:1024,filter:2,detail:.67},
  balanced:{ratio:1.65,shadow:2048,filter:4,detail:1},
  high:{ratio:2,shadow:3072,filter:8,detail:1.32}
};

export function qualityControl(renderer,light,campus,select){
  const key='campus-quality',lods=[],maps=new Set();
  let level='balanced';
  try{
    const saved=localStorage.getItem(key);
    if(Object.hasOwn(profiles,saved))level=saved;
  }catch{/* Storage can be disabled in a local preview. */}
  const collect=node=>{
    if(node.isLOD&&node.name==='绿化分区'&&node.levels.length===3)
      lods.push([node.levels[1],node.levels[1].distance]);
    if(!node.isMesh)return;
    for(const mat of [node.material].flat()){
      if(mat.map?.generateMipmaps && (mat.map.anisotropy>1 || mat.bumpMap))maps.add(mat.map);
    }
  };
  campus.group.traverse(collect);
  function filter(){
    const limit=Math.min(profiles[level].filter,renderer.capabilities.getMaxAnisotropy());
    for(const map of maps)if(map.anisotropy!==limit){
      map.anisotropy=limit;
      map.needsUpdate=true;
    }
  }
  function resize(){
    renderer.setPixelRatio(Math.min(devicePixelRatio,profiles[level].ratio));
    renderer.setSize(innerWidth,innerHeight);
  }
  function apply(){
    const profile=profiles[level],shadow=light.shadow;
    const size=Math.min(profile.shadow,renderer.capabilities.maxTextureSize);
    if(shadow.mapSize.x!==size){
      shadow.map?.dispose();
      shadow.map=null;
      shadow.mapSize.set(size,size);
    }
    for(const [entry,distance] of lods)entry.distance=distance*profile.detail;
    renderer.shadowMap.needsUpdate=true;
    filter();
  }
  select.value=level;
  select.onchange=()=>{
    level=select.value;
    try{localStorage.setItem(key,level)}catch{/* Apply for this session. */}
    resize();
    apply();
  };
  apply();
  campus.buildingsReady.then(()=>{
    for(const item of campus.items)item.asset?.traverse(collect);
    filter();
    renderer.shadowMap.needsUpdate=true;
  });
  return resize;
}
