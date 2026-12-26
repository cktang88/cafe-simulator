import * as T from 'three'
import type {InteriorDesign} from '../sim/design'
import {reflectedLamps,lampProbe} from './reflectedLamps'

// Reflected openings in the floor live in wall coordinates. Gloss and
// distance widen the penumbra independently, so lamps and the high arch
// can slide across the parquet even outside the camera's field of view.
const apertures=/* glsl */`
uniform vec4 uFloorWindow;
uniform float uFloorGlaze;
float floorBand(float x,float halfSize,float width){
  // Smooth integral of a rectangular light. Oversized lobes pick up
  // only a fraction of the radiance, instead of growing a bright patch.
  return smoothstep(-width,width,x+halfSize)-smoothstep(-width,width,x-halfSize);
}
float floorWindow(float along,float y,float width,float span){
  float radius=span-.095;
  float rise=span*uFloorWindow.x;
  float t=along/max(.01,span);
  float top=3.591-rise*(1.-sqrt(max(0.,1.-t*t)));
  float sill=.78;
  float aperture=floorBand(along,radius,width)*floorBand(y-.5*(sill+top),.5*(top-sill),width);
  float divisions=uFloorWindow.y;
  float pitch=span*2./divisions;
  float rail=(fract((along+span)/pitch+.5)-.5)*pitch;
  float sash=mix(floorBand(rail,.019,width),.038/pitch,smoothstep(.21,.56,width/pitch));
  float glazing=1.-uFloorWindow.z*floorBand(y-sill-.5*uFloorWindow.w,.5*uFloorWindow.w,width);
  float transom=floorBand(y-(3.599-rise),.068,width);
  return aperture*glazing*(1.-.85*sash)*(1.-.86*transom);
}
float floorDaylight(vec3 p,vec3 ray,float cone){
  float front=(8.+p.z)/max(.001,-ray.z);
  float side=(5.-p.x)/max(.001,ray.x);
  float d=min(front,side);
  vec3 hit=p+d*ray;
  float spread=min(3.75,.023+d*cone);
  float mask;
  if(front<side){
    float x=abs(hit.x);
    float door=floorBand(x-.482,.368,spread)*floorBand(hit.y-1.48,1.168,spread);
    door*=1.-.86*floorBand(hit.y-1.87,.034,spread);
    mask=.81*door+floorWindow(x-2.9,hit.y,spread,1.16);
  }else{
    float bay=clamp(floor((hit.z+6.49)/3.08+.5),0.,3.);
    mask=floorWindow(hit.z-3.08*bay+6.49,hit.y,spread,1.23);
  }
  return mask*(1.-smoothstep(10.2,15.5,d))*smoothstep(-.035,.12,ray.y);
}
`

const reflection=/* glsl */`
  vec3 floorAt=cameraPosition-vViewPosition*mat3(viewMatrix);
  vec3 toEye=normalize(vViewPosition)*mat3(viewMatrix);
  // Wax follows the larger undulations. Only diffuse light and small
  // highlights respond to all of the height variation in a board scan.
  vec3 waxNormal=normalize(mix(vec3(0.,1.,0.),normal*mat3(viewMatrix),.425));
  vec3 floorRay=reflect(-toEye,waxNormal);
  float cone=.018+.87*roughnessFactor*roughnessFactor;
  float face=saturate(dot(waxNormal,toEye));
  float fresnel=pow(1.-face,5.);
  float glaze=uFloorGlaze*smoothstep(.52,.935,(normal*mat3(viewMatrix)).y)
    *(1.-smoothstep(.27,.994,roughnessFactor)*.84);
  float windowMask=floorDaylight(floorAt,floorRay,cone);
  vec3 floorTint=vec3(.045,.067,.104);
  #if NUM_DIR_LIGHTS > 0 || defined(CAFE_SUN)
    vec3 sunKey=directionalLights[0].color;
    float skyOpen=smoothstep(.02,.66,sunKey.g);
    floorTint+=vec3(.27,.35,.48)*skyOpen+.061*sunKey;
  #endif
  float opalLight=counterLight(floorAt,floorRay,cone);
  outgoingLight+=glaze*(floorTint*windowMask*(.094+.75*fresnel)+uBulb*opalLight*(.60+.82*fresnel));
`

export function floorGlaze(m:T.MeshStandardMaterial,d:InteriorDesign,table?:InteriorDesign){
  const lights=reflectedLamps(d)
  const windows=new T.Vector4(Math.max(.06,d.windowArc/100),
    d.mullions==='single'?2:d.mullions==='classic'?5:7,
    {open:0,linen:.57,shutters:.89,etched:.29}[d.dressing],.001*d.privacy)
  const top=table?.tabletop
  const luster=top==='wood'?.354:top==='concrete'?.3:(top==='marble'||top==='nero')?.725:.48
  const finish={polished:1.19,satin:1,matte:.44}[(table??d).sheen]*(table?luster:d.floor==='concrete'?.62:1)
  m.name=table?'Table wax':'Dining floor'
  m.userData.wax=[...windows.toArray(),finish]
  m.customProgramCacheKey=()=> 'cafe-wax'
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,lights,{uFloorWindow:{value:windows},uFloorGlaze:{value:finish}})
    shader.fragmentShader=lampProbe+apertures+shader.fragmentShader.replace('#include <opaque_fragment>',reflection+'\n#include <opaque_fragment>')
  }
  return m
}

