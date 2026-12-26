// Each merchandising treatment is baked separately so switching arrangements
// cannot leave stale contact shadows or darken the serving bar.
import * as T from 'three'
import {Path2D} from '@napi-rs/canvas'
import {bakeAO,type BakeLight} from './bakeAO'
import {choices,oak} from '../src/sim/design'
import {surfaces} from '../src/world/interior'
import {larder} from '../src/world/larder'
import {createGame} from '../src/sim'

export default function(){
  if(!globalThis.Path2D)Object.assign(globalThis,{Path2D})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const brand=createGame().brand
  const lights:BakeLight[]=[
    {at:[-.8,2.9,-1.6],u:[5,0,0],v:[0,1.8,0],power:5.57,color:0xfff2dc},
    {at:[3.2,2.12,.14],u:[0,2.2,0],v:[0,0,4.5],power:3.82,color:0xfff8ee},
  ]
  for(const x of [-2.94,2.94])for(const h of [1.577,2.067,2.557])
    lights.push({at:[x,h-.051,3.955],u:[1.91,0,0],v:[0,0,.075],power:.113,color:0xffe2bc})
  for(const h of [1.272,1.808,2.344,2.88])lights.push({
    at:[-4.497,h-.048,.19],u:[0,.051,0],v:[0,0,3.09],power:.124,color:0xffe2bc,
  })
  // SHELVING=bakery,bagels updates just the affected geometry.
  const names=process.env.SHELVING?.split(',')??choices.shelving
  if(names.some(s=>!choices.shelving.some(id=>s===id)))throw Error('Unknown shelf arrangement')
  for(const shelving of choices.shelving){
    if(!names.some(s=>s===shelving))continue
    const root=larder(surfaces('oak',{...oak,shelving}),brand)
    bakeAO(root,'public/mat/shelves-'+shelving+'.ao',{samples:98,radius:.41,strength:.80,
      indirect:{base:.62,direct:.47,bounce:.72,lights,bounces:2}})
  }
  return {scene,camera}
}
