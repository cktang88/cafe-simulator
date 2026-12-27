import {canPaint} from '../paint'
import * as T from 'three'
import { canvasTex } from './build'
import { surfaceGrid, type Shop, type V } from './backKit'
import {cell,keys,supplier} from './supplierInk'

const columns=4,rows=Math.ceil(keys.length/columns)

export function supplierSheet(){
  const map=!canPaint()?new T.Texture():
    canvasTex(columns*cell,rows*cell,c=>keys.forEach((id,i)=>{
      c.save()
      c.translate(i%columns*cell,Math.floor(i/columns)*cell)
      supplier(c,id)
      c.restore()
    }))
  const material=new T.MeshStandardMaterial({name:'supplier',map,roughness:.82,vertexColors:true})
  return material
}

/** Put the paper directly onto its package, inside the same counter that
 * hides empty facings. A missing bottle cannot leave its label floating. */
export function wrap(b:Shop,id:string,p:V,r:number,h:number,angle=0){
  const index=keys.indexOf(id)
  if(index<0)return
  const flat=id==='beans'
  const half=flat?0:1.16
  const shape=surfaceGrid(flat?6:12,flat?4:1,(u,v)=>{
    if(flat){
      const t=.211+.471*v
      const a=(u-.5)*1.245
      // Follow the creased gusset on a paper sack, including its pinch
      // below the folded top. The ink remains outside the front face.
      return [(u-.5)*.149+.008*t,(v-.5)*h,.066+.0035*t*Math.sin(7*a+33*t)-.0025*a*a]
    }
    const a=(u*2-1)*half
    return [r*Math.sin(a),(v-.5)*h,r*Math.cos(a)]
  },(u,v)=>{
    const shade=flat?.95+.04*Math.sin(21*u+5*v):.97
    return [shade,shade,shade]
  })
  const uv=shape.attributes.uv
  for(let i=0;i<uv.count;i++){
    const u=(index%columns+.007+.986*uv.getX(i))/columns
    const v=(rows-1-Math.floor(index/columns)+.007+.986*uv.getY(i))/rows
    uv.setXY(i,u,v)
  }
  b.add(shape,'supplier',p,angle)
}
