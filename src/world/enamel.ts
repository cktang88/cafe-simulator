import * as T from 'three'
import type {InteriorDesign} from '../sim/design'
import {copper,bakelite} from './barGeometry'

// These two shells are batched and already carry RGB occlusion and the
// original pigment in vertex colors. Remove only that pigment, leaving the
// shadow detail intact. The geometry and all maps remain shared by stations.
export function enamel(machine:T.Group,d:InteriorDesign) {
  for(const mesh of machine.children){
    if(!(mesh instanceof T.Mesh))continue
    const panel=mesh.name.endsWith(' / copper')
    const controls=mesh.name.endsWith(' / enamel')
    if(!panel&&!controls)continue
    const source=mesh.material as T.MeshStandardMaterial
    if(!mesh.userData.localPaint){
      mesh.material=source.clone()
      mesh.material.onBeforeCompile=source.onBeforeCompile
      mesh.material.customProgramCacheKey=source.customProgramCacheKey
      mesh.userData.localPaint=true
    }
    const paint=mesh.material as T.MeshStandardMaterial
    const c=new T.Color(d.enamel)
    const base=new T.Color(panel?copper:bakelite)
    paint.color.setRGB(c.r/base.r,c.g/base.g,c.b/base.b)
    paint.metalness=panel?.36:.285
    paint.roughness=({matte:.6,satin:.284,polished:.14})[d.sheen]
  }
  return machine
}
