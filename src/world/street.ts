import * as T from 'three'
import {paving} from './streetPaving'
import {streetProps} from './streetProps'
import {shops} from './streetShops'
import {trees} from './streetTrees'

// The town is independent of the current menu and décor. Keep its immutable
// buffers and finishes like any other shared model. Each caller owns its own
// scene nodes, so closing the design studio cannot detach the live street.
let town:T.Group|undefined
export function street(){
  if(!town){
    const g=new T.Group()
    paving(g)
    shops(g)
    trees(g)
    streetProps(g)
    g.traverse(o=>{if(o instanceof T.Mesh)o.userData.shared=true})
    town=g
  }
  return town.clone()
}
