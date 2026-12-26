import * as T from 'three'
import type {Brand} from '../sim'
import {box,group,mat,plane,shape} from './build'
import type {Palette} from './interior'
import {artAtlas} from './artPrints'

// Project the café's HDR probe onto the occupied room volume. The reflected
// ray hits a different wall as the player walks past the glass. This avoids
// rendering the entire café a second time for every visible mirror.
function silveredGlass(){
  const material=mat(0xc4d0cb,.095,.936)
  material.envMapIntensity=1.46
  material.onBeforeCompile=shader=>{
    const fast=shader.fragmentShader.includes('vec3 reflectionMap(')
    const sample=fast ? 'roomLight=reflectionMap(uOrientation*roomRay,.119)*uEnvPower;' : `
      #ifdef ENVMAP_TYPE_PMREM
        roomLight=textureLod(envMap,envMapRotation*roomRay,roughnessToMip(.092)).rgb*envMapIntensity;
      #endif
    `
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 viewRay=normalize(vViewPosition);
      vec3 beam=inverseTransformDirection(reflect(-viewRay,normal),viewMatrix);
      vec3 roomPos=cameraPosition-inverseTransformDirection(viewRay,viewMatrix)*length(vViewPosition);
      vec3 boundary=mix(vec3(-5.,0.,-8.),vec3(5.,3.92,4.30),step(vec3(0.),beam));
      vec3 span=abs(boundary-roomPos)/max(vec3(.00001),abs(beam));
      float travel=min(span.x,min(span.y,span.z));
      vec3 roomRay=normalize(roomPos+beam*travel-vec3(0.,1.58,-1.85));
      vec3 roomLight=outgoingLight;
      ${sample}
      outgoingLight=mix(outgoingLight,roomLight*vec3(.69,.8,.76),.91)+vec3(.013,.017,.013);
      #include <opaque_fragment>
    `)
  }
  return material
}

function mirror(frame:T.Group,m:Palette,mirror:T.Material,w:number,h:number) {
  function plate(width:number,height:number,z:number,finish:T.Material,depth=0) {
    const profile=new T.Shape(),r=width*.5,top=height*.5-r
    profile.moveTo(-r,-height*.5)
    profile.lineTo(r,-height*.5);profile.lineTo(r,top)
    profile.absarc(0,top,r,0,Math.PI,false)
    profile.closePath()
    const b=depth ? new T.ExtrudeGeometry(profile,{curveSegments:14,bevelEnabled:false,depth}) :
      new T.ShapeGeometry(profile,14)
    shape(frame,b,finish,0,0,z)
  }
  plate(w,h,-.017,m.trim,.039)
  plate(w-.027,h-.027,.024,m.brass)
  plate(w-.055,h-.055,.026,mirror)
}

function mount(frame:T.Group,m:Palette,w:number,h:number) {
  const trim=Math.min(.032,w*.048)
  box(frame,m.panels,0,0,-.009,w-.006,h-.006,.021)
  box(frame,m.white,0,0,.006,w-.023,h-.023,.011)
  for(const side of [-1,1]){
    const x=side*(w-trim)*.5,y=side*(h-trim)*.5
    box(frame,m.trim,x,0,.007,trim,h,.056)
    box(frame,m.trim,0,y,.007,w-2*trim,trim,.056)
    box(frame,m.brass,x-side*trim*.39,0,.035,.006,h,.005)
    box(frame,m.brass,0,y-side*trim*.39,.035,w-2*trim,.006,.005)
  }
}

const house:Brand={name:'Coffee House',logo:'sun',color:'#213c33'}
export function wallArt(parent:T.Group,m:Palette,brand=house) {
  if(m.design.art==='bare')return
  const count=m.design.retail==='none'?6:4
  const glass=m.design.art==='mirror'?silveredGlass():undefined
  const atlas=glass?undefined:artAtlas(m.design,brand,count)
  for(let i=0;i<count;i++){
    const front=i<2
    const frame=front?group(parent,i?4.552:-4.552,1.983,-7.973):
      group(parent,-4.973,2.113,-6.94+(i-2)*1.54,Math.PI/2)
    const w=front?.572:.938,h=w*1.328
    if(glass)mirror(frame,m,glass,w,h)
    else if(atlas){
      mount(frame,m,w,h)
      const print=plane(frame,atlas.material,0,0,.013,w*.805,h*.819)
      atlas.crop(print,i)
    }
  }
}
