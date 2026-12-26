import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Brand, ProductDesign } from '../sim/types'
import { shapePastry } from './pastryBases'
import { finish } from './pastryFinish'
import { Dough, SurfaceMap } from './pastryKit'

type Design=Pick<ProductDesign,'base'|'flavor'|'topping'>

// Oven sheets keep the stained crust and the extras in separate batches so
// blueberries or chips do not turn lighter as the dough caramelizes.
export function trayPastry(design:Design,hot:boolean,scan?:T.Mesh,brand?:Brand) {
  const recipe={name:design.base,price:0,color:'#ffffff',temp:null,...design}
  const dough=new Dough(recipe,false,true,brand)
  let top:SurfaceMap
  let source:T.Mesh|undefined
  if(recipe.base==='croissant' && scan) {
    source=scan
    const g=scan.geometry.clone().applyMatrix4(scan.matrixWorld).scale(810,810,810)
    top=new SurfaceMap([g],47)
  } else {
    shapePastry(dough)
    top=dough.survey()
  }

  const {x,z}=top.center
  const y=top.bounds.min.y
  const batch=(k:Dough)=>{
    const pieces=k.piecesForTray()
    if(!pieces.length)return
    return mergeGeometries(pieces).translate(-x,-y,-z).scale(.001,.001,.001)
  }
  const extra=new Dough(recipe,false,true)
  finish(extra,top,hot)
  const transform=source && new T.Matrix4().makeScale(.81,.81,.81)
    .setPosition(-.001*x,-.001*y,-.001*z).multiply(source.matrixWorld)
  return {
    geometry:source?.geometry??batch(dough)!,
    garnish:batch(extra),
    source,transform,
  }
}
