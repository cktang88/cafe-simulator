import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from 'three'
import {collections,choices,dimensions} from '../sim/design'
import {createGame} from '../sim'
import {surfaces} from './interior'
import {larder} from './larder'
import {barY} from './shop'
import {applyAOBytes,staticMeshes} from './backAO'

// Measure the batched vertices in the front part of the room above the
// counter. The existing wall fittings stop before this volume.
function cornerDisplay(root:T.Group){
 const bounds=new T.Box3(),point=new T.Vector3()
 root.updateWorldMatrix(true,true)
 for(const mesh of staticMeshes(root)){
   const {position}=mesh.geometry.attributes
   for(let i=0;i<position.count;i++){
     point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
     if(point.z<1&&point.x> -4.455&&point.y>1.03)bounds.expandByPoint(point)
   }
 }
 return bounds
}

test('repainted shelves retain their lighting and leave the barista’s side clear',()=>{
 const load=T.TextureLoader.prototype.load
 T.TextureLoader.prototype.load=()=>new T.Texture() as any
 Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(8,8)}})
 try{
  for(const [i,shelving] of choices.shelving.entries()){
    const design={...Object.values(collections)[(i+2)%7].design,shelving,taskLight:83}
    const root=larder(surfaces('oak',design),createGame().brand)
    const bytes=Uint8Array.from(readFileSync('public/mat/shelves-'+shelving+'.ao'))
    assert.equal(staticMeshes(root).length<32,true)
    assert.ok(bytes.byteLength<195000)
    assert.ok(applyAOBytes(root,bytes.buffer),shelving+' needs rebaking')
    const lights=root.getObjectByName('Menu lights')!
    const glow=new T.Box3().setFromObject(lights,true)
    assert.ok(lights.children.filter(o=>o instanceof T.Mesh).length===2)
    assert.ok(glow.min.y>2.985&&glow.max.y<3.28)
    assert.ok(glow.min.x> -1.33&&glow.max.x<1.33)
    assert.ok(glow.min.z<4.12&&glow.max.z>=4.3)
    assert.equal(staticMeshes(lights).length,0)
    const display=cornerDisplay(root)
    if(shelving==='bagels'||shelving==='bakery'){
      const {min,max}=display
      assert.ok(min.x>=-4.44&&max.x<=-3.04,'keep clear of cupboard doors and espresso station')
      assert.ok(Math.abs(min.y-barY)<.00001&&max.y<1.44,'rest on worktop below eye level')
      const widestRoundover=dimensions.edge[1]*.001
      assert.ok(min.z>-.48+widestRoundover&&max.z<0,'flat surface on guest side only')
    }else assert.ok(display.isEmpty(),shelving+' should leave the serving corner clear')
  }
 } finally{
  T.TextureLoader.prototype.load=load
  Reflect.deleteProperty(globalThis,'document')
  Reflect.deleteProperty(globalThis,'Path2D')
 }
})
