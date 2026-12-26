import * as T from 'three'
import type { Brand, ProductDesign } from '../sim/types.ts'
import { Dough } from './pastryKit.ts'
import { finish } from './pastryFinish.ts'
import { bake } from './pastryBases.ts'

export async function makePastry(p:ProductDesign,detail=true,brand?:Brand):Promise<T.Group> {
  const dough=new Dough(p,detail,false,brand)
  const {scan,top}=await bake(dough)
  finish(dough,top)
  const group=dough.finish()
  if(scan) group.add(scan)
  group.rotation.y=p.base==='croissant'?.63:p.base==='brownie'?-.67:p.base==='scone'?.4:p.base==='cake'?.22:p.base==='bread'?.29:0
  const bounds=new T.Box3().setFromObject(group,true)
  const center=bounds.getCenter(new T.Vector3())
  group.position.set(-center.x,-bounds.min.y,-center.z)
  const root=new T.Group()
  root.name=p.name
  root.add(group)
  return root
}
