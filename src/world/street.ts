import * as T from 'three'
import {box,mat} from './build'
import {shops} from './streetShops'
import {trees} from './streetTrees'

export function street(){
  const g=new T.Group()
  const pavement=mat(0xb6aa99),asphalt=mat(0x5b5c60)
  box(g,asphalt,0,-.3,0,65,.3,72)
  box(g,pavement,-5,-.086,-1.8,25.9,.138,18.6)
  box(g,pavement,0,-.086,-18.05,55,.138,3.9)
  box(g,pavement,16.18,-.086,1,4,.138,24.2)
  g.traverse(o=>{o.userData.noBake=true;o.castShadow=false})
  shops(g)
  trees(g)
  return g
}
