// One headless construction pass, no WebGL startup. Run with bare-three.
// Separate geometry complexity from cached presentation and shader costs.
import {writeFileSync,mkdirSync} from 'node:fs'
import * as T from 'three'
import {Path2D} from '@napi-rs/canvas'
import {createGame} from '../src/sim/index.ts'
import {architecture,surfaces,street} from '../src/world/interior'
import {storefront} from '../src/world/storefront'
import {makeBar,makeTea} from '../src/world/bar'
import {fixtures,props} from '../src/world/shop'
import {furnish} from '../src/world/furnish'
import {retail} from '../src/world/retail'
import {makeStock,makeKitchen} from '../src/world/back'

export default async function(){
 if(!globalThis.Path2D)Object.assign(globalThis,{Path2D})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const g=createGame(),m=surfaces('oak')
 const groups={
  architecture:architecture(m),street:street(),storefront:storefront(m,g),
  furniture:(await furnish(g.decor.layout,m,g.decor.pieces)).root,fixtures:fixtures(m,g),bar:makeBar(),tea:makeTea(),
  plants:await props(m),retail:(await retail(m,g)).root,kitchen:makeKitchen(g),pantry:makeStock(g)
 }
 const counts=Object.entries(groups).map(([name,root])=>{
   const meshes:{id:string;tris:number;shadow:boolean}[]=[]
   root.traverseVisible(obj=>{
     if(!(obj instanceof T.Mesh))return
     const geo=obj.geometry
     const tris=(geo.index?.count??geo.attributes.position.count)/3*(obj instanceof T.InstancedMesh?obj.count:1)
     meshes.push({id:obj.name||obj.material.name||obj.material.map?.name||obj.material.color?.getHexString(),tris,shadow:obj.castShadow})
   })
   const count=meshes.reduce((n,q)=>n+q.tris,0)
   const depth=meshes.reduce((n,q)=>n+(q.shadow?q.tris:0),0)
   return {name,count,depth,calls:meshes.length,top:meshes.sort((a,b)=>b.tris-a.tris).slice(0,8)}
 })
 mkdirSync('frames',{recursive:true})
 writeFileSync('frames/geometry.json',JSON.stringify(counts,null,2))
 return {scene,camera}
}
