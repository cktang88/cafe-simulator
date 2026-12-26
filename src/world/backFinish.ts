import type { Brand } from '../sim/types'
import { weave } from './weave'
import { oak,type InteriorDesign } from '../sim/design'
import { houseMaterial, housePigment } from './backDesign'
import { supplierSheet } from './backSuppliers'
import {scan} from './readiness'
import * as T from 'three'
import { nearby } from './backLight'

export type Finish =
  'satin'|'matte'|'rubber'|'steel'|'chrome'|'iron'|'brass'|'copper'|
  'wood'|'beech'|'plaster'|'tile'|'concrete'|'marble'|'pottery'|
  'glass'|'smoke'|'milk'|'crumb'|'glaze'|'towel'|'rug'|'flour'|'leaf'|
  'sky'|'fall'|'glow'|'heat'|'cool'|'paper'|'powder'|'dial'|'supplier'

function texture(name: string, color=false) {
  const map=typeof document==='undefined' ? new T.Texture() :
    scan(new T.TextureLoader(),(import.meta.env?.BASE_URL ?? 'public/')+'back/'+name+'.webp')
  map.name=name
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  if (color) map.colorSpace = T.SRGBColorSpace
  return map
}

const linear = (r:number,g:number,b:number) => new T.Color().setRGB(r,g,b)

export function finish(kind: Finish,room:string,d:InteriorDesign=oak,brand?:Brand): T.Material {
  const custom=houseMaterial(kind,d)
  if(custom){
    custom.name=kind
    custom.vertexColors=true
    if(kind==='marble')return nearby(custom,room,d.worktop==='steel'?'metal':'ceramic',d)
    return custom
  }
  function standard(props: T.MeshStandardMaterialParameters) {
    const mat=new T.MeshStandardMaterial({name:kind,vertexColors:true,...props})
    housePigment(mat,kind,d)
    switch (kind) {
      case 'steel': case 'brass': case 'chrome': case 'copper': return nearby(mat,room,'metal',d)
      case 'smoke': case 'glass': return nearby(mat,room,'glass',d)
      case 'glaze': case 'marble': case 'pottery': return nearby(mat,room,'ceramic',d)
      case 'glow': return nearby(mat,room,'globe',d)
      default: return mat
    }
  }
  function mapped(name:string, scale:number, roughness:number, color=linear(1,1,1)) {
    return standard({
      color, map:texture(name+'-d',true), roughnessMap:texture(name+'-r'), roughness,
      normalMap:texture(name+'-n'), normalScale:new T.Vector2(scale,scale),
    })
  }
  switch (kind) {
    case 'supplier': return supplierSheet()
    case 'wood': return mapped('wood',.7, .94, linear(1.58,2.17,2.32))
    case 'beech': return mapped('wood',.45,.64,linear(3.66,8.9,9.25))
    case 'plaster': return mapped('plaster',.76, .9, linear(2.27,2.05,1.88))
    case 'tile': return mapped('tile',.86,.94,linear(.78,.64,.53))
    case 'concrete': return mapped('concrete',.76,.79,linear(1.8,1.56,1.37))
    case 'marble': return standard({map:texture('marble-d',true),color:0xfff0db,
      roughnessMap:texture('marble-r'), roughness:.69, metalness:.09})
    case 'steel': return standard({color:0xf4f2ed, metalness:.933, roughness:.598,
      roughnessMap:texture('steel-r'),normalMap:texture('steel-n'),normalScale:new T.Vector2(.68,.68)})
    case 'iron': return standard({color:0x4c4238, roughness:.38, metalness:.78})
    case 'chrome': return standard({color:0xf3f4ef, metalness:.98, roughness:.145})
    case 'copper': return standard({color:0xf39866, metalness:.96, roughness:.21})
    case 'brass': return standard({color:0xf7ba64, metalness:.94, roughness:.205})
    case 'pottery': return standard({color:0xfffbf1, roughness:.21, metalness:.025})
    case 'glass':
    case 'smoke': return standard({
      color:kind==='glass'?0x968d78:0x423529, transparent:true, roughness:.068,
      metalness:.15, envMapIntensity:1.75, opacity:kind==='glass'?.064:.148, depthWrite:false,
    })
    case 'milk': return standard({roughness:.31,color:0xfff1cc})
    case 'crumb': return standard({map:texture('crumb-d',true), roughness:.82, side:T.DoubleSide})
    case 'glaze': return standard({map:texture('crumb-d',true), roughness:.28, metalness:.066})
    case 'leaf': return standard({map:texture('leaf-d',true),color:linear(1.18,1.16,1.35), emissive:linear(.005,.008,.001),roughness:.341, side:T.DoubleSide})
    case 'towel': case 'rug': return standard({
      map:kind==='rug' && brand && typeof document!=='undefined' && d.rug!=='none' &&
        (d.rug!==oak.rug || d.accent!==oak.accent || d.ink!==oak.ink)?
        weave(d,brand,true):texture(kind+'-d',true),
      normalMap:texture('linen-n'), normalScale:new T.Vector2(.72,.72),
      side:T.DoubleSide, roughness:.91,
    })
    case 'paper': return standard({roughness:.81, map:texture('crumb-d',true), side:T.DoubleSide})
    case 'flour': return standard({
      map:texture('flour',true), roughness:.87, opacity:.43, transparent:true, depthWrite:false,
    })
    case 'glow': return standard({color:0xd39146, roughness:.15, emissive:linear(2.36,1.09,.34),metalness:.13})
    case 'sky': case 'fall': case 'heat': case 'cool': {
      const color = {
        sky:linear(4.7,3.95,2.45), fall:linear(2.65,2.17,1.56),
        heat:linear(5.2,2.4,.68), cool:linear(2.85,3.15,3.1),
      }[kind]
      return new T.MeshBasicMaterial({vertexColors:true,color,side:T.DoubleSide})
    }
    case 'powder': return standard({roughness:.955,emissive:linear(.235,.173,.096)})
    case 'dial': return standard({roughness:.526,color:0xf3dfb4,emissive:linear(.12,.088,.053)})
    case 'matte': return standard({roughness:.74})
    case 'rubber': return standard({color:0x231f1a, roughness:.6})
    default: return standard({roughness:.38})
  }
}
