import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import {choices,dimensions,oak} from '../sim/design'
import {aisle} from './aisle'
import {staticMeshes} from './backAO'
import {dispose} from './build'

test('flush aisle finishes clear the sill mat and counter without replacing the baked floor',t=>{
  const oldLoad=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)}})
  t.after(()=>{
    T.TextureLoader.prototype.load=oldLoad
    Reflect.deleteProperty(globalThis,'document')
  })
  for(const kind of choices.aisle)for(const aisleWidth of dimensions.aisleWidth.slice(0,2)){
    const root=aisle({...oak,aisle:kind,aisleWidth})
    let calls=0,faces=0
    root.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      calls++
      faces+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
      assert.ok(!o.castShadow&&o.receiveShadow)
      const image=(o.material.map as T.CanvasTexture|undefined)?.image as HTMLCanvasElement|undefined
      if(image)assert.ok(image.width*image.height<1_120_000,'oversized aisle map')
    })
    assert.equal(staticMeshes(root).length,0)
    if(kind==='none')assert.equal(calls,0)
    else{
      const bounds=new T.Box3().setFromObject(root)
      assert.ok(Math.abs(bounds.max.x-bounds.min.x-aisleWidth*.001)<.0001)
      assert.ok(bounds.min.z> -6.543&&bounds.max.z< -1.4)
      assert.ok(bounds.min.y>-.0001&&bounds.max.y<.004)
    }
    if(aisleWidth===1440)t.diagnostic(kind+' · '+calls+' draws, '+faces+' triangles')
    assert.ok(calls<=2&&faces<50)
    dispose(root)
  }
})
