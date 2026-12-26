import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {createCanvas} from '@napi-rs/canvas'
import * as T from 'three'
import {oak} from '../sim/design'
import {batch,dispose} from './build'
import {staticMeshes} from './backAO'
import {surfaces} from './interior'
import {chairs} from './furnish'
import {decodeSeats,seatShading,seats} from './seatShade'

const bytes=Uint8Array.from(readFileSync('public/mat/chairs.ao')).buffer
const lookup=decodeSeats(bytes)
test('incomplete chair banks fail before a profile is applied',()=>{
  assert.throws(()=>decodeSeats(bytes.slice(0,-1)))
  assert.throws(()=>decodeSeats(new ArrayBuffer(16)))
  assert.equal(lookup('stool',80),lookup('stool',0))
  const a=new Uint8Array(lookup('hoop',50)),b=new Uint8Array(lookup('hoop',100))
  const mid=new Uint8Array(lookup('hoop',75))
  assert.ok(mid.every((v,i)=>v===Math.round((a[i]+b[i])/2)))
  assert.ok(a.some((v,i)=>Math.abs(v-b[i])>6))
})

test('bentwood, stools and panel backs keep their joint shading and batch together at any angle',()=>{
  const old=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(8,8)}})
  try{
    for(const kind of seats){
      const root=new T.Group()
      const light=seatShading(lookup)
      const d={...oak,chair:kind==='stool'?'hoop' as const:kind}
      const m=surfaces('oak',d)
      for(let i=0;i<5;i++){
        const f=chairs(root,m,.35,.77*i,i*.7,kind==='stool')
        assert.ok(light(f,{...d,bend:i*25},kind==='stool'))
      }
      assert.equal(m.trim.vertexColors,false)
      assert.equal(m.seat.vertexColors,false)
      const before=staticMeshes(root)
      const count=(mesh:typeof before)=>mesh.reduce((sum,o)=>sum+o.geometry.attributes.position.count,0)
      const after=staticMeshes(batch(root,true))
      assert.ok(after.length<=8&&after.length<before.length/2)
      assert.equal(count(before),count(after))
      let low=1,high=0
      for(const {material,geometry} of after){
        assert.ok(material.vertexColors)
        const {color,position}=geometry.attributes
        assert.equal(color.count,position.count)
        for(const v of color.array){
          low=Math.min(low,v)
          high=Math.max(high,v)
        }
      }
      assert.ok(low<.48&&high>.96)
      dispose(root)
    }
  }finally{
    T.TextureLoader.prototype.load=old
    Reflect.deleteProperty(globalThis,'document')
  }
})
