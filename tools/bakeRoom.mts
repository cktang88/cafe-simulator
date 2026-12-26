import * as T from 'three'
import {Path2D} from '@napi-rs/canvas'
import {bakeAO} from './bakeAO'
import {architecture,surfaces} from '../src/world/interior'
import {fixtures} from '../src/world/shop'
import {createGame} from '../src/sim'
export default async function(){
 if(!globalThis.Path2D)Object.assign(globalThis,{Path2D})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const g=createGame(),m=surfaces('oak')
 const group=new T.Group()
 group.add(architecture(m),fixtures(m,g))
 bakeAO(group,'public/mat/house.ao',{samples:80,radius:.66,strength:.92})
 return {scene,camera}
}
