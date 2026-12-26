import * as T from 'three'
import {paving} from './streetPaving'
import {streetProps} from './streetProps'
import {shops} from './streetShops'
import {trees} from './streetTrees'

export function street(){
  const g=new T.Group()
  paving(g)
  shops(g)
  trees(g)
  streetProps(g)
  return g
}
