// Use the same assembly code as the browser, in bare-three's headless runtime.
// The display cases, drinks and furniture can change during service. Keep
// those out of the bake so moving a chair cannot leave a permanent shadow.
import * as T from 'three'
import {Path2D} from '@napi-rs/canvas'
import {scannedAlbedo} from './bakeReflectance'
import {bakeAO,type BakeLight} from './bakeAO'
import {architecture,surfaces,pendants} from '../src/world/interior'
import {fixtures} from '../src/world/shop'
import {createGame} from '../src/sim'
export const lights:BakeLight[]=[
 ...[-2.9,0,2.9].map((x):BakeLight=>({
   at:[x,2.07,-8.11],u:[2.01,0,0],v:[0,2.75,0],power:3.6,color:0xfffafa
 })),
 ...[0,1,2,3].map((i):BakeLight=>({
   at:[5.1,2.095,-6.49+i*3.08],u:[0,2.65,0],v:[0,0,2.3],power:3.75,color:0xfff5eb
 })),
 ...pendants.map(([x,y,z,radius]):BakeLight=>({
   at:[x,y,z],radius,power:radius*7.9,color:0xffdda8
 })),
]
export async function roomShell(){
 if(!globalThis.Path2D)Object.assign(globalThis,{Path2D})
 const g=createGame(),m=surfaces('oak')
 const group=new T.Group()
 group.add(architecture(m),fixtures(m,g))
 // Mean diffuse reflectances model substrate colour before the material tint.
 // Glossy reflection and directional shadows remain dynamic in the renderer.
 const reflect:Record<string,number>={
  'wall-d':.24,'oak-d':.45,'walnut-d':.23,'floor-d':.306,
  'timber-d':.212,'marble-d':.74,'board-d':.10,
 }
 const albedo=await scannedAlbedo(group,material=>{
   const strength=material.map?(reflect[material.map.name]??.55):1
   return material.color.clone().multiplyScalar(strength*(1-.72*material.metalness))
 })
 return {group,albedo}
}

export default async function(){
 const {group,albedo}=await roomShell()
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 bakeAO(group,'public/mat/house.ao',{samples:144,radius:.69,strength:.89,indirect:{
   lights,bounces:2,base:.53,direct:.60,bounce:.874,
   albedo,
 }})
 return {scene,camera}
}
