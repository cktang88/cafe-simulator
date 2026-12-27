import {collections} from '../sim/design'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from 'three'
import {architecture,surfaces} from './interior'
import {fixtures} from './shop'
import {applyAOBytes,RGB_MAGIC,staticMeshes} from './backAO'
import {createGame} from '../sim'

test('Entrance leaf transforms and shop bounce light match every décor palette',()=>{
 const buffer=readFileSync('public/mat/house.ao')
 const bytes=buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.length)
 assert.equal(new Uint32Array(bytes,0,1)[0],RGB_MAGIC)
 const oldLoad=T.TextureLoader.prototype.load
 // Read the generated buffers directly, without needing GL or an HTTP host.
 T.TextureLoader.prototype.load=()=>new T.Texture() as any
 Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(8,8)}})
 try{
  for(const theme of Object.keys(collections)){
   const root=new T.Group(),dynamic=new T.Group(),m=surfaces(theme)
   const g=createGame()
   g.decor.theme=theme
   root.add(architecture(m,dynamic),fixtures(m,g))
   assert.equal(m.plaster.shadowSide,T.DoubleSide)
   assert.equal(m.panels.shadowSide,T.DoubleSide)
   root.updateMatrixWorld(true)
   for(const x of [-4.55,-1.38,1.38,4.55]){
     // An exterior sun ray just under the floor must still hit the masonry.
     const ray=new T.Raycaster(new T.Vector3(x,-.018,-7.8),new T.Vector3(0,0,-1),0,.45)
     assert(ray.intersectObject(root,true).some(hit=>(hit.object as T.Mesh).material===m.plaster),
       theme+' has unsealed masonry at x='+x)
   }
   assert.equal(dynamic.getObjectByName('entrance')?.children.length,2)
   assert.equal(staticMeshes(dynamic).length,0,'hinged objects are not baked')
   assert(applyAOBytes(root,bytes),theme+' bake is stale')
   for(const material of [m.wood,m.trim,m.brass,m.iron,m.ceramic]){
     assert.equal(material.vertexColors,false,theme+' should not darken unbaked fixtures')
   }
   dynamic.traverse(o=>{
     if(o instanceof T.Mesh && !o.geometry.hasAttribute('color'))assert.equal(o.material.vertexColors,false)
   })
   const meshes=staticMeshes(root)
   const vertices=meshes.reduce((n,m)=>n+m.geometry.attributes.position.count,0)
   assert.ok(vertices<350000,'architectural vertex budget')
   const energy=meshes.flatMap(m=>Array.from(m.geometry.attributes.color.array).slice(0,512))
   assert.ok(energy.some(i=>i<.75)&&energy.some(i=>i>.94),'expected lit and shaded surfaces')
  }
 } finally {
  T.TextureLoader.prototype.load=oldLoad
  Reflect.deleteProperty(globalThis,'document')
  Reflect.deleteProperty(globalThis,'Path2D')
 }
})
