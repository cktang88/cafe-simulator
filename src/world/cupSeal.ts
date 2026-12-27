import {canPaint} from '../paint'
import * as T from 'three'
import {readable} from '../design/contrast'
import {stamp} from './brand'
import {canvasTex,mat} from './build'
import {panel} from './merchSurface'
import type {Vessel} from './drinkware'
import type {Brand} from '../sim'

// Wrap the café's actual seal around a tapered cup. Mapping arc length at
// each height avoids stretching the lower half of the print on small cups.
export function labelCup(cup:T.Group,v:Vessel,brand:Brand,reuse?:T.MeshStandardMaterial){
  const size=Math.min(47,(v.rim-v.floor)*.68)
  const label=reuse??mat(0xfffbea,.78)
  if(!reuse&&canPaint()){
    label.map=canvasTex(384,384,c=>{
      c.fillStyle=readable(brand.color,'#fff7e6')
      c.beginPath();c.arc(192,192,127.5,0,2*Math.PI);c.fill()
      stamp(c,brand,192,192,120)
    })
    label.alphaTest=.48
  }
  // A straight paper taper only needs two strips along its height.
  // Keep the clear cup's curved graphics at their original resolution.
  const spot=panel(cup,label,v.clear?26:18,v.clear?5:2,(u,w)=>{
    const y=v.floor+(v.rim-v.floor)*.52+size*(w-.5)
    const r=v.radius((y-v.floor)/(v.rim-v.floor))+(v.clear?1.1:.83)
    const a=(u-.5)*size/r
    return [r*Math.sin(a),y,r*Math.cos(a)]
  },{print:(u,v)=>[u,v]})
  spot.scale.setScalar(.001)
  spot.name='cup-seal'
  spot.renderOrder=8
  return label
}
