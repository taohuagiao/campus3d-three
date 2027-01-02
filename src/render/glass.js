import {resource} from '../resources.js';
import * as T from 'three';

// One mipmapped probe for the whole campus. Keep standard materials as a
// usable fallback for model export, offline tools and non-WebGL consumers.
let probe;
function reflection(){
  if(!probe){
    probe=new T.CubeTextureLoader().load(Array.from({length:6},(_,i)=>
      resource('./glass/academic-'+i+'.webp')));
    probe.colorSpace=T.SRGBColorSpace;
  }
  return probe;
}

const vertexShader=`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  #include <fog_pars_vertex>
  varying vec3 world,face;
  varying vec2 st;
  void main(){
    mat4 placement=modelMatrix;
    #ifdef USE_INSTANCING
      placement*=instanceMatrix;
    #endif
    world=(placement*vec4(position,1.)).xyz;
    face=normalize(mat3(placement)*normal);
    st=uv;
    vec4 mvPosition=viewMatrix*vec4(world,1.);
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
    #include <logdepthbuf_vertex>
  }`;

const reflectionCode=`
  uniform samplerCube campusMap;
  vec3 reflectedCampus(vec3 world,vec3 n,vec3 eye,vec2 st){
    vec3 ray=reflect(-eye,normalize(n+vec3(n.z,0.,-n.x)*sin(st.x*6.28)*.006));
    vec3 local=world-vec3(376.,6.,74.7);
    // Only apply the local parallax correction near the capture point.
    float nearProbe=1.-smoothstep(15.,38.,length(local.xz));
    ray+=vec3(local.x*nearProbe,clamp(local.y,-6.,18.),local.z*nearProbe)*.031;
    vec3 light=textureCube(campusMap,ray).rgb;
    float rim=smoothstep(0.,.045,min(min(st.x,1.-st.x),min(st.y,1.-st.y)));
    return light*vec3(.73,.88,.95)*(.74+.26*rim)+vec3(.014,.031,.036);
  }`;

function compileGlass(shader){
  shader.uniforms.campusMap={value:reflection()};
  shader.vertexShader=vertexShader;
  shader.fragmentShader=`
    #include <common>
    #include <logdepthbuf_pars_fragment>
    #include <fog_pars_fragment>
    varying vec3 world,face;
    varying vec2 st;
    ${reflectionCode}
    void main(){
      #include <logdepthbuf_fragment>
      vec3 eye=normalize(cameraPosition-world);
      vec3 n=normalize(face);
      float f=pow(1.-min(1.,abs(dot(eye,n))),4.);
      float opacity=gl_FrontFacing?.68+.30*f:.12+.38*f;
      #ifdef CLEAR_ENTRY
        opacity=.19+.48*f;
      #endif
      gl_FragColor=vec4(reflectedCampus(world,n,eye,st),opacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`;
}

// Preserve original GLB material identity, reference counting and LOD batches.
export function coatGlass(mat,clear=false){
  mat.transparent=true;
  mat.depthWrite=false;
  mat.forceSinglePass=true;
  if(clear)mat.defines={...mat.defines,CLEAR_ENTRY:1};
  mat.onBeforeCompile=compileGlass;
  return mat;
}
const base=()=>new T.MeshBasicMaterial({color:0x95bfca,opacity:.42});
export const glazing=coatGlass(base());
export const entryGlass=coatGlass(base(),true);
export const sheetGlass=coatGlass(new T.MeshBasicMaterial({color:0x95bfca,opacity:.42,side:T.DoubleSide}));

// On integral wall textures, shade only the window rectangles. Keep the
// original masonry, gaskets, mullions, doors and facade draw calls.
export function coatFacade(shader){
  shader.uniforms.campusMap={value:reflection()};
  shader.vertexShader='varying vec3 panePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n panePoint=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader='varying vec3 panePoint;\n'+reflectionCode+'\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 tile=fract(vMapUv)*256.;
    float col=mod(tile.x-26.,51.);
    if(tile.x>32.&&tile.x<224.&&tile.y>64.&&tile.y<215.&&
       abs(tile.y-169.5)>2.5&&col>3.&&col<48.){
      vec3 view=normalize(cameraPosition-panePoint);
      vec3 wn=inverseTransformDirection(normal,viewMatrix);
      outgoingLight=reflectedCampus(panePoint,wn,view,vec2(col/51.,(tile.y-64.)/151.));
    }
    #include <opaque_fragment>
  `);
}
