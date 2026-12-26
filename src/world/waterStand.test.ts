import {createCanvas,Path2D} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createGame,setHouse} from '../sim'
import {collections} from '../sim/design'
import {surfaces} from './interior'
import {staticMeshes} from './backAO'
import {waterStand} from './waterStand'
import {dispose} from './build'
import {liveSigns} from './liveSigns'
import {makePicker} from './places'

test('water service fits beside the case, follows finishes and reprints when the policy changes',t=>{
  Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
  const original=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  t.after(()=>{
    T.TextureLoader.prototype.load=original
    Reflect.deleteProperty(globalThis,'document')
    Reflect.deleteProperty(globalThis,'Path2D')
  })
  for(const {design} of Object.values(collections)){
    const g=createGame()
    const m=surfaces('oak',design)
    const {watch,sync}=liveSigns(g)
    const stand=waterStand(m,g,watch)
    assert.equal(staticMeshes(stand).length,0)
    const bounds=new T.Box3()
    const labels:HTMLCanvasElement[]=[]
    let calls=0,faces=0
    stand.updateMatrixWorld()
    stand.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      calls++
      faces+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
      if(o.material.transparent)return
      const image=o.material.map?.image
      if(image?.width===768&&image.height===342)labels.push(image)
      bounds.expandByObject(o,true)
    })
    assert.equal(labels.length,1)
    const art=labels[0].toDataURL()
    assert.equal(sync(),false)
    setHouse(g,{clearing:'return'})
    assert.equal(sync(),true)
    assert.notEqual(labels[0].toDataURL(),art)
    assert.equal(sync(),false)
    assert.ok(calls<=20&&faces<=9200,`${calls} batches and ${faces} triangles`)
    assert.ok(bounds.min.x>2.46&&bounds.max.x<3.42,'separate from case and passage')
    assert.ok(bounds.min.z>-.33&&bounds.max.z<.34)
    assert.ok(bounds.min.y>-.001&&bounds.max.y<=1.42)
    const point=makePicker('floor',g)({x:2.89,y:1.59,z:-1.24},{x:0,y:-.436,z:.9})
    assert.equal(point,'water')
    dispose(stand)
  }
})
