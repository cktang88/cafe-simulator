import {createCanvas,Path2D} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createGame} from '../sim'
import {collections} from '../sim/design'
import {surfaces} from './interior'
import {staticMeshes} from './backAO'
import {counterKit} from './counterKit'
import {dispose} from './build'
import {registerPosition} from './places'

test('cashier props stay inside the service edge, clear of the pass, baking and pastry display',t=>{
  Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
  const original=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  t.after(()=>{
    T.TextureLoader.prototype.load=original
    Reflect.deleteProperty(globalThis,'document')
    Reflect.deleteProperty(globalThis,'Path2D')
  })
  const {brand}=createGame()
  for(const theme of Object.keys(collections)){
    const m=surfaces(theme)
    const kit=counterKit(m,brand)
    assert.equal(staticMeshes(kit).length,0)
    const occupied=new T.Box3()
    let calls=0,faces=0
    kit.updateMatrixWorld()
    kit.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      calls++
      faces+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
      if(o.material.transparent)return
      occupied.expandByObject(o,true)
    })
    assert.ok(calls<=9&&faces<=8500,`${theme} adds ${calls} batches and ${faces} triangles`)
    assert.ok(occupied.min.x>.54&&occupied.max.x<1.17,'keep the center handoff and neighboring case open')
    assert.ok(occupied.min.z>-.22&&occupied.max.z<.48-m.design.edge/1000,'stay inside the bullnose')
    assert.ok(occupied.min.y>=registerPosition[1]-.00001&&occupied.max.y<1.36)
    dispose(kit)
  }
})
