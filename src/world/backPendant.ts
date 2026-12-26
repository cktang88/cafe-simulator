import * as T from 'three'
import { oak, type InteriorDesign } from '../sim/design'
import { batch, lit, mat } from './build'
import { lampColor } from './finishes'
import { luminaire } from './lamps'

// Workroom pendants sit above standing work areas. Scale the drop to the
// lower ceiling, keeping the lowest edge above 2.06 m at maximum size.
export function backLamp(room:string,d:InteriorDesign){
  const custom=d.shade!==oak.shade||d.diameter!==oak.diameter
  const drop=.00045*(oak.drop-d.drop)
  const centre=(room==='kitchen'?2.647:2.535)+drop
  const radius=d.diameter*.00048
  const emission=lampColor(d.bulb)
  const intensity=d.brightness*.01
  const tint=d.bulb===oak.bulb?new T.Color(0xffd097):emission
  return {custom,centre,radius,emission,tint,intensity}
}

/** Reuse the customer-facing shade profiles, fittings and trim in a separate
 * material batch. The point lights remain at the height of each diffuser. */
export function dressPendants(root:T.Group,room:string,d:InteriorDesign){
  const {custom,centre,radius,emission,intensity}=backLamp(room,d)
  if(!custom)return
  const profiles=new T.Group()
  profiles.name=room+' · '+d.shade+' shades'
  const brass=mat(d.metal,d.fittings==='polished'?.18:.31,d.fittings==='painted'?.19:.86)
  const trim=mat(d.trim,.47),iron=mat(d.iron,.337,.66),ceramic=mat(d.ceramic,.22)
  const lamp=lit(emission,intensity*1.87)
  lamp.color.multiplyScalar(.46)
  lamp.roughness=.245
  const palette={brass,trim,iron,ceramic,lamp,design:d}
  if(room==='kitchen'){
    for(const x of [-1.108,1.108])luminaire(profiles,palette,x,centre,-1.007,radius)
  }else luminaire(profiles,palette,0,centre,-.775,radius)
  batch(profiles)
  profiles.traverse(o=>{if(o instanceof T.Mesh)o.userData.noBake=true})
  root.add(profiles)
}

