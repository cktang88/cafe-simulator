import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import * as T from 'three'
import {dispose,mat} from './build'
import {Fixture} from './barGeometry'
import {glassJar} from './barTools'
import {barCupSet,barY} from './shop'

test('saucer feet nest on the well below and share one contact draw with the loose mug',t=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'document')})
  const root=new T.Group()
  barCupSet(root,mat(0xfffcf3))
  t.after(()=>dispose(root))
  const stack=root.children.slice(0,7)
  let y=barY as number
  for(const item of stack){
    const bounds=new T.Box3().setFromObject(item,true)
    assert(Math.abs(y-bounds.min.y)<1e-6)
    const seat=(item.children[0] as T.Mesh).geometry.attributes.position
    y=item.position.y+seat.getY(seat.count-1)
  }
  const loose=new T.Box3().setFromObject(root.children[7],true)
  assert(Math.abs(loose.min.y-barY)<1e-6)
  const patches:T.Mesh[]=[]
  root.traverse(o=>{if(o instanceof T.Mesh&&o.userData.contact)patches.push(o)})
  assert.equal(patches.length,1)
  assert.equal(patches[0].geometry.attributes.position.count,3*4)
})

test('the glass touches the counter and sits inside the soft patch',()=>{
  const k=new Fixture()
  glassJar(k,[0,0,0],3,'cocoa')
  const parts=k.batches()
  const bounds=(name:'glass'|'contact')=>new T.Box3().setFromBufferAttribute(parts.get(name)!.attributes.position as T.BufferAttribute)
  const jar=bounds('glass'),patch=bounds('contact')
  assert(Math.abs(jar.min.y)<1e-6)
  assert(patch.min.y>0&&patch.max.y<.0006)
  assert(patch.max.x-jar.max.x>.02&&patch.max.x-jar.max.x<.04)
  for(const geometry of parts.values())geometry.dispose()
})
